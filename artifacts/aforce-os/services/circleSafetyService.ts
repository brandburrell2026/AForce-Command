/**
 * Block and report for Circles (SS-08), the app's side of
 * `/api/circle/safety/status`, `/blocks` (block, list, unblock) and `/reports`.
 *
 * The controls exist only where the server says they do: `available()` asks,
 * and any failure to ask counts as "no". A block or a report is said to have
 * happened only when the server answered that it did.
 */
import {
  createCircleAuthenticatedRequest,
  CircleMembershipError,
} from './circleMembershipService';
import type { ScopeState } from './userScope';

/** The server's four reasons, in the order the screen lists them. */
export const CIRCLE_REPORT_REASONS = [
  'unwanted_invites',
  'harassment',
  'impersonation',
  'other',
] as const;
export type CircleReportReason = (typeof CIRCLE_REPORT_REASONS)[number];

/** The server refuses longer words. */
export const CIRCLE_REPORT_DETAILS_MAX = 1000;

/** What the screen is told. `done` is the only one that means it happened. */
export type CircleSafetyOutcome =
  | { readonly kind: 'done' }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'not_in_circle' }
  | { readonly kind: 'limit' }
  | { readonly kind: 'slow_down' }
  | { readonly kind: 'signed_out' }
  | { readonly kind: 'failed' };

/** Turns a failed request into the one thing the screen says about it. */
export function circleSafetyOutcome(error: unknown): CircleSafetyOutcome {
  const code = error instanceof CircleMembershipError ? error.code : '';
  if (code === 'circle_safety_unavailable') return { kind: 'unavailable' };
  if (code === 'member_not_available') return { kind: 'not_in_circle' };
  if (code === 'report_limit_reached') return { kind: 'limit' };
  if (code === 'circle_rate_limited') return { kind: 'slow_down' };
  if (code === 'sign_in_required' || code === 'session_changed')
    return { kind: 'signed_out' };
  return { kind: 'failed' };
}

/**
 * One id per report the member writes. The same id is sent again on a retry,
 * so a report whose answer was lost is saved once. 32 characters from the
 * server's allowed set.
 */
export function newCircleReportRequestId(): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  if (g.crypto?.randomUUID) return g.crypto.randomUUID().replace(/-/g, '');
  const hex = () => Math.floor(Math.random() * 16).toString(16);
  return Array.from({ length: 32 }, hex).join('');
}

export interface CircleReportInput {
  readonly memberUserId: string;
  readonly reason: CircleReportReason;
  /** Blank is sent as no words at all. */
  readonly details: string;
  readonly requestId: string;
}

/** Someone this member blocked, by the name they knew them by. */
export interface CircleBlockedPerson {
  readonly userId: string;
  /** Blank if the server sent none; the screen then says "Someone you blocked". */
  readonly name: string;
  /** ISO time of the block, or null if the server sent none. */
  readonly blockedAt: string | null;
}

/**
 * The server's list, checked. Anything that is not a list of people with ids
 * is a failure, never "nobody": the screen must not say "You haven't blocked
 * anyone" when it does not know.
 */
function readBlockedPeople(answer: unknown): CircleBlockedPerson[] {
  const list = (answer as { blocks?: unknown } | null | undefined)?.blocks;
  if (!Array.isArray(list)) throw new CircleMembershipError('request_failed');
  return list.map((entry) => {
    const row = entry as { userId?: unknown; name?: unknown; blockedAt?: unknown } | null;
    if (typeof row?.userId !== 'string' || row.userId === '')
      throw new CircleMembershipError('request_failed');
    return {
      userId: row.userId,
      name: typeof row.name === 'string' ? row.name.trim() : '',
      blockedAt:
        typeof row.blockedAt === 'string' && !Number.isNaN(Date.parse(row.blockedAt))
          ? row.blockedAt
          : null,
    };
  });
}

export function createCircleSafetyClient(scope: ScopeState) {
  // Made when a request is, not before: nothing here can fail while the
  // Circle list is being put on screen.
  const request = <T>(method: string, path: string, body?: unknown) =>
    createCircleAuthenticatedRequest(scope)<T>(method, path, body);
  return {
    /** True only when the server says block and report are installed. */
    available: async (): Promise<boolean> => {
      try {
        const answer = await request<{ available?: unknown }>(
          'GET',
          '/safety/status',
        );
        return answer?.available === true;
      } catch {
        return false;
      }
    },
    block: (memberUserId: string) =>
      request<{ block: unknown }>('POST', '/blocks', { memberUserId }),
    /** The people this member blocked, newest first. Never who blocked them. */
    blocked: async (): Promise<CircleBlockedPerson[]> =>
      readBlockedPeople(await request<unknown>('GET', '/blocks')),
    /** Lifts this member's own block. Does not reconnect anyone. */
    unblock: (blockedUserId: string) =>
      request<void>('DELETE', `/blocks/${encodeURIComponent(blockedUserId)}`),
    report: (input: CircleReportInput) => {
      const details = input.details.trim().slice(0, CIRCLE_REPORT_DETAILS_MAX);
      return request<{ report: unknown }>('POST', '/reports', {
        memberUserId: input.memberUserId,
        reason: input.reason,
        ...(details ? { details } : {}),
        requestId: input.requestId,
      });
    },
  };
}
