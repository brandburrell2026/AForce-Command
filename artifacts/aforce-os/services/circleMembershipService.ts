import { API_BASE } from '@/lib/apiBase';
import { getAuthHeaders } from './authToken';
import { getScopeState, type ScopeState } from './userScope';
import type { CircleUser } from '@/types/circle';
import { circlePilotBuild } from '@/featureFlags/flags';

export interface CircleInvitation {
  id: string;
  group: string;
  createdAt: string;
  expiresAt: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
}
export class CircleMembershipError extends Error {
  constructor(
    public readonly code: string,
    public readonly status = 0,
  ) {
    super(code);
  }
}

/** Decode only for identity comparison, never authentication. No native globals
 * (atob, Buffer, TextDecoder) are assumed on Hermes. Invalid UTF-8/base64 fails
 * closed; signature verification remains exclusively the server's job. */
function readTokenSubject(authorization: string): unknown {
  const encoded = authorization.replace(/^Bearer /, '').split('.')[1];
  if (
    !encoded ||
    encoded.length > 16_384 ||
    !/^[A-Za-z0-9_-]+={0,2}$/.test(encoded)
  ) {
    throw new Error('invalid token payload');
  }
  const input = encoded.replace(/=+$/, '');
  if (input.length % 4 === 1) throw new Error('invalid base64url length');
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let buffer = 0;
  let bits = 0;
  let escaped = '';
  for (const character of input) {
    buffer = (buffer << 6) | alphabet.indexOf(character);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      const byte = (buffer >> bits) & 255;
      escaped += '%' + byte.toString(16).padStart(2, '0');
      buffer &= (1 << bits) - 1;
    }
  }
  if (buffer !== 0) throw new Error('invalid base64url padding');
  const claims: unknown = JSON.parse(decodeURIComponent(escaped));
  return claims !== null && typeof claims === 'object'
    ? (claims as { sub?: unknown }).sub
    : undefined;
}

/**
 * No shared cache: each client belongs to one exact identity transition.
 *
 * Sprint 006 containment: every Circle request the app sends (members,
 * invitations, sharing, Moment shares, block and report) goes through this
 * one function, so the build check lives here. An outside build refuses
 * before a token is read or a request leaves the device, whatever screen
 * asked. The server refuses separately; this is not the boundary.
 */
export function createCircleAuthenticatedRequest(scope: ScopeState) {
  function assertCurrent() {
    if (!circlePilotBuild())
      throw new CircleMembershipError('circle_membership_unavailable');
    if (getScopeState() !== scope)
      throw new CircleMembershipError('session_changed');
    if (scope.status !== 'AUTHENTICATED')
      throw new CircleMembershipError('sign_in_required');
  }
  async function request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    assertCurrent();
    const auth = await getAuthHeaders();
    assertCurrent();
    if (!auth.Authorization)
      throw new CircleMembershipError('sign_in_required');
    // Bridge effects may install the new scope before its token getter. This
    // is only a stale-token guard; the server still verifies the signature.
    try {
      const subject = readTokenSubject(auth.Authorization);
      if (scope.status !== 'AUTHENTICATED' || subject !== scope.userId)
        throw new Error('mismatch');
    } catch {
      throw new CircleMembershipError('sign_in_required');
    }
    const response = await fetch(`${API_BASE}/circle${path}`, {
      method,
      headers: {
        ...auth,
        accept: 'application/json',
        'content-type': 'application/json',
        // Circle membership changes are user-directed and must never reuse a
        // previously failed eligibility response after the server enables it.
        'cache-control': 'no-store',
        pragma: 'no-cache',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    assertCurrent();
    // 204 has no body to read (unblock answers this way); it is a success.
    const data = response.status === 204 ? undefined : await response.json();
    assertCurrent();
    if (!response.ok)
      throw new CircleMembershipError(
        typeof data?.error === 'string'
          ? data.error
          : typeof data?.code === 'string'
            ? data.code
            : 'request_failed',
        response.status,
      );
    return data as T;
  }
  return request;
}

export function createCircleMembershipClient(scope: ScopeState) {
  const request = createCircleAuthenticatedRequest(scope);
  return {
    list: () => request<{ users: CircleUser[] }>('GET', '/members'),
    invitations: () =>
      request<{ invitations: CircleInvitation[] }>('GET', '/invitations'),
    invite: (displayName: string) =>
      request<{ invitation: CircleInvitation; code: string }>(
        'POST',
        '/invitations',
        { displayName: displayName.trim(), group: 'friends' },
      ),
    accept: (code: string, displayName: string) =>
      request<{ user: CircleUser }>('POST', '/invitations/accept', {
        code: code.trim(),
        displayName: displayName.trim(),
        group: 'friends',
      }),
    revoke: (id: string) =>
      request<{ revoked: string }>(
        'DELETE',
        `/invitations/${encodeURIComponent(id)}`,
      ),
    remove: (id: string) =>
      request<{ removed: string }>(
        'DELETE',
        `/users/${encodeURIComponent(id)}`,
      ),
  };
}
