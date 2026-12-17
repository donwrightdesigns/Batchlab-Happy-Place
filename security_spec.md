# Firestore Security Specification - BATCH LAB

## Data Invariants
1.  **User Isolation**: Users MUST only access their own data folder (`/users/{userId}`).
2.  **ID Integrity**: All document IDs MUST be alphanumeric and bounded in size.
3.  **Content Limits**: Prompts, instructions, and titles MUST have strict size limits to prevent database bloating.
4.  **No Public Read**: There is no public or cross-user data in this application.
5.  **Relational Integrity**: Enhancements and Batches must belong to the logged-in user who created them.

## The Dirty Dozen Payloads

| ID | Attack Vector | Target Path | Malicious Payload | Expected Result |
|---|---|---|---|---|
| 1 | Identity Spoofing | `/users/victim_id` | `{ "uid": "victim_id", "email": "attacker@evil.com" }` | PERMISSION_DENIED |
| 2 | Shadow Field (Ghost Key) | `/users/me/enhancements/1` | `{ "id": "1", "timestamp": 123, "prompt": "ok", "is_admin": true }` | PERMISSION_DENIED |
| 3 | Denial of Wallet (Large String) | `/users/me/settings/system` | `{ "instruction": "A" * 1000000 }` | PERMISSION_DENIED |
| 4 | ID Poisoning | `/users/me/batches/../../../system/keys` | `{ ... }` | PERMISSION_DENIED |
| 5 | Cross-User Batch Hijack | `/users/victim/batches/1` | `{ ... }` | PERMISSION_DENIED |
| 6 | Terminal State Bypass | `/users/me/enhancements/1` | (Update already completed status to error) | PERMISSION_DENIED |
| 7 | Resource Poisoning (ID) | `/users/me/enhancements/VERY_LONG_ID_JUNK...` | `{ ... }` | PERMISSION_DENIED |
| 8 | Enum Poisoning | `/users/me/enhancements/1` | `{ "status": "malicious_status" }` | PERMISSION_DENIED |
| 9 | PII Scraping | `/users/victim` | (List query on /users) | PERMISSION_DENIED |
| 10 | Sync Vulnerability | `/users/me/batches/1` | (Create batch with thumbnails too large) | PERMISSION_DENIED |
| 11 | Immutable Field Bypass | `/users/me/enhancements/1` | (Change createdAt/timestamp on update) | PERMISSION_DENIED |
| 12 | Query Scraping | `/users/victim/enhancements` | (List query as different user) | PERMISSION_DENIED |

## API Route Access Control

Firestore rules cover the database. They do not cover `/api/*`, where the
billable work happens: those routes spend `GEMINI_API_KEY`, `P_VIDEO_API_KEY`
and `SPICY_API_KEY` on behalf of whoever calls them. Three controls sit in
front of them, applied by `requireUser` in `lib/api-guard.ts`.

**1. Token verification** (`lib/auth-server.ts`). Every route requires a
Firebase ID token in an `Authorization: Bearer` header. The token is verified
as an RS256 JWT against Google's published signing certificates, with `aud`,
`iss`, `sub`, `exp` and `iat` all checked. A failure to reach Google's
certificate endpoint throws rather than returning a user, so an outage cannot
be mistaken for a valid token. Missing or invalid token → `401`.

**2. Account allowlist** (`BATCHLAB_ALLOWED_EMAILS`). Verification alone proves
only that Firebase issued the token. With the Google provider enabled that is
true of any Google account, because Firebase creates the user record on first
sign-in and there is no approval step; a verified token therefore does not mean
an authorized person. The allowlist is the control that restricts the
deployment to named accounts. The address must also be provider-verified: the
email/password provider lets anyone register an address they do not control, so
an unverified `email` claim is not evidence of identity. Not on the list →
`403`, with one message for every rejection so the response does not reveal
who is on it. Unset → every signed-in account is admitted.

**3. Cost-weighted rate limit** (`lib/rate-limit.ts`). Per-account sliding
window, weighted so an image generation costs more budget than a chat message.
Over budget → `429` with `Retry-After`.

### Known limits

- **Rate-limit state is per instance.** The counter is an in-process `Map`. On
  a platform that scales to multiple instances (Vercel, Cloud Run) each gets
  its own counter, so the effective ceiling multiplies by the instance count.
  Adequate for a deployment restricted to a handful of allowlisted accounts;
  a shared store (KV/Redis) is required before opening signup.
- **Storage rules cannot enforce a total quota.** `storage.rules` caps each
  individual upload, but rules cannot count or sum the objects already in a
  prefix. A per-user storage ceiling needs a scheduled function or a bucket
  lifecycle policy.
