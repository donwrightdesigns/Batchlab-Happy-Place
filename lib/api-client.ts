import { auth } from '@/firebase';

// Intentionally NOT marked 'use client'. lib/gemini.ts is in both the client and
// the server graph, and it reaches this module through a lazy import guarded by a
// `typeof window` check. A 'use client' directive here would make that dynamic
// import resolve to a client-reference proxy instead of the real module.

/**
 * fetch() for this app's own /api routes.
 *
 * Every billable route is gated by lib/api-guard, so each call must carry the
 * signed-in user's Firebase ID token. getIdToken() serves a cached token and
 * refreshes it automatically when it is close to expiry.
 */
export async function authorizedFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  } catch (err) {
    // Fall through unauthenticated; the route answers 401 and the caller
    // surfaces it, which is clearer than failing here with a different shape.
    console.warn('Could not attach auth token to request:', err);
  }

  return fetch(input, { ...init, headers });
}

/** True when the API refused the call for want of a valid session. */
export function isAuthError(status: number): boolean {
  return status === 401;
}
