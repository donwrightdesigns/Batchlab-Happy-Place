/**
 * Account allowlist matching, kept pure and separate from the request guard so
 * it can be exercised directly in tests.
 *
 * Verifying a Firebase ID token proves only that Firebase issued it. With the
 * Google provider enabled that is true of any Google account, because Firebase
 * creates the user record on first sign-in and there is no approval step, so a
 * valid token does not by itself identify an authorized person. This is the
 * check that restricts a deployment to named accounts.
 */

export interface AllowlistSubject {
  email?: string;
  emailVerified: boolean;
}

export type AllowlistVerdict =
  | { allowed: true; reason: 'no-allowlist-configured' | 'on-allowlist' }
  | { allowed: false; reason: 'no-email' | 'email-unverified' | 'not-on-allowlist' };

/** Splits the raw BATCHLAB_ALLOWED_EMAILS value into normalised addresses. */
export function parseAllowedEmails(raw: string | undefined | null): string[] {
  return (raw || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * An empty list admits everyone: that is the behaviour that predates this
 * check, kept so upgrading cannot lock a deployment's owner out of their own
 * instance. The caller is expected to warn when it sees that.
 */
export function checkAllowlist(
  subject: AllowlistSubject,
  allowedEmails: string[]
): AllowlistVerdict {
  if (allowedEmails.length === 0) {
    return { allowed: true, reason: 'no-allowlist-configured' };
  }

  if (!subject.email) {
    return { allowed: false, reason: 'no-email' };
  }

  // An unverified address proves nothing: the email/password provider lets
  // anyone register an address they do not control and receive a token
  // carrying it. Only a provider-confirmed address identifies a person.
  if (!subject.emailVerified) {
    return { allowed: false, reason: 'email-unverified' };
  }

  if (!allowedEmails.includes(subject.email.trim().toLowerCase())) {
    return { allowed: false, reason: 'not-on-allowlist' };
  }

  return { allowed: true, reason: 'on-allowlist' };
}
