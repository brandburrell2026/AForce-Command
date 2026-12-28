/**
 * Auth token registry — bridges Clerk's React-only `useAuth().getToken`
 * into the imperative `realApi.ts` fetch helpers (and WebSocket URLs)
 * that don't run inside a component.
 *
 * ClerkAuthBridge (mounted under <ClerkProvider> in `app/_layout.tsx`)
 * calls `setTokenGetter(getToken)` once Clerk is loaded; everything else
 * reads via `getAuthHeaders()` / `getAuthQueryString()`.
 *
 * When Clerk isn't configured, the getter stays null and we send no
 * Authorization header — the api-server's requireAuth middleware falls
 * back to DEFAULT_USER_ID in that case (see ../../api-server/src/middlewares/requireAuth.ts).
 */

import { advanceAuthSessionEpoch } from './authSessionEpoch';
import { buildClientIdentityHeader, CLIENT_HEADER_NAME } from './clientIdentity';

type TokenGetter = () => Promise<string | null>;
let tokenGetter: TokenGetter | null = null;
/**
 * Counts registrations. A lookup that started under one registration must
 * not hand its token to a request made under another: between the two, the
 * member may have signed out, or a different member signed in.
 */
let registration = 0;
export function setTokenGetter(getter: TokenGetter | null): void {
  // Registering the getter that is already registered changes nothing, so it
  // does not strand the lookups already in flight. Clearing and registering
  // again does, even with the same function: the sign-out in between is real.
  if (getter === tokenGetter) return;
  tokenGetter = getter;
  registration += 1;
  // Requests already sent read this to tell that their answer is now stale.
  advanceAuthSessionEpoch();
}

/**
 * The current session token, or null when there is none to send.
 *
 * A lookup that outlives its registration (the getter was cleared or replaced
 * while it was pending) resolves null rather than a token from the earlier
 * session.
 *
 * Deliberately silent. The token, any part of it, and whatever the getter
 * throws stay out of the device log and are never turned into text: a session
 * token is a credential, and an auth exception can carry one.
 */
export async function getAuthToken(): Promise<string | null> {
  const getter = tokenGetter;
  if (!getter) return null;
  const startedUnder = registration;
  try {
    const token = await getter();
    if (registration !== startedUnder) return null;
    return token || null;
  } catch {
    return null;
  }
}

export const TIME_ZONE_HEADER_NAME = 'x-aforce-time-zone';

/** The device's IANA zone name, e.g. "America/New_York", or null when it cannot be read. */
export function deviceTimeZone(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof zone === 'string' && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){1,2}$|^UTC$/.test(zone) ? zone : null;
  } catch {
    return null;
  }
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await getAuthToken();
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  // THE ONE PLACE EVERY AForce REQUEST GETS ITS HEADERS. `realApi`'s
  // getJson/postJson, `aforceApiClient`, `lib/api` and `useEntitlement` all
  // route through here, so the version rides on every call without a second
  // networking layer to build, keep in sync, or forget.
  //
  // Never throws and never blocks: an identity that cannot be determined sends
  // no header, and the server reads a missing header as `unknown`, which is
  // not grounds to refuse anyone.
  const client = buildClientIdentityHeader();
  if (client) headers[CLIENT_HEADER_NAME] = client;
  // The phone's time zone, so the server ends "today" at the member's own
  // midnight (it used midnight UTC, which is 7 PM Eastern). The zone name
  // only; it is not stored. If it cannot be read, nothing is sent and the
  // server keeps using UTC.
  const zone = deviceTimeZone();
  if (zone) headers[TIME_ZONE_HEADER_NAME] = zone;
  return headers;
}
