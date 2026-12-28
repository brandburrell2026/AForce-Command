/**
 * Shared helper for surfacing Clerk's structured error payloads as a
 * single user-facing string. Clerk throws errors with an `errors[]`
 * array (each entry having `message` / `longMessage`), written to be shown
 * to the person signing in.
 *
 * Anything else returns null so the caller shows its own localized line. The
 * top-level `.message` of an exception is not written for a member and can
 * carry request detail (URLs, session identifiers), so it is never surfaced.
 */
export function extractClerkError(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;
  const e = err as { errors?: Array<{ message?: unknown; longMessage?: unknown }> };
  if (!Array.isArray(e.errors) || e.errors.length === 0) return null;
  const first = e.errors[0];
  if (typeof first?.longMessage === 'string') return first.longMessage;
  if (typeof first?.message === 'string') return first.message;
  return null;
}
