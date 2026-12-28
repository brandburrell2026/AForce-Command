/**
 * In-app account deletion (SS-04 stage 4): the app side of
 * `GET` / `POST /api/account/delete`.
 *
 * Every server answer becomes exactly one outcome, and each outcome says only
 * what the server reported. The app never shows "deleted" for a step the
 * server did not confirm.
 *
 *   deleted                           data, sign-in (and any Stripe subscription) gone;
 *                                     `recordsHeldForReview` when the server says some
 *                                     records were left for a person to review or could
 *                                     not be checked (it never reads as "nothing deleted")
 *   nothing_deleted                   no step ran, or every step that ran was rolled back
 *   subscription_cancelled_data_kept  Stripe cancelled, the data step failed
 *   data_deleted_signin_kept          data gone, the Clerk step failed; retry finishes it
 *   unavailable                       the server switch is off
 */

import { getAuthHeaders } from './authToken';
import { API_BASE } from '@/lib/apiBase';

export const ACCOUNT_DELETION_PATH = '/account/delete';
/** The exact word the member types, and the server requires. */
export const DELETE_CONFIRMATION_WORD = 'DELETE';
export const ACCOUNT_DELETION_TIMEOUT_MS = 30_000;
/** The server's `status` when the account is gone but records wait for review. */
export const DELETED_PENDING_REVIEW_STATUS = 'deleted_pending_review';

export interface AccountDeletionPreview {
  readonly available: boolean;
  readonly stripeSubscriptionActive: boolean;
  readonly shopifySubscriptionActive: boolean;
}

export type AccountDeletionOutcome =
  | {
      readonly kind: 'deleted';
      readonly subscriptionCancelled: boolean;
      readonly shopifySubscriptionActive: boolean;
      /** Present only when the server did not report the deletion as complete. */
      readonly recordsHeldForReview?: true;
    }
  | { readonly kind: 'nothing_deleted' }
  | { readonly kind: 'subscription_cancelled_data_kept' }
  | { readonly kind: 'data_deleted_signin_kept'; readonly shopifySubscriptionActive: boolean }
  | { readonly kind: 'unavailable' };

interface Transport {
  fetchImpl?: typeof fetch;
  headers?: () => Promise<Record<string, string>>;
  base?: string;
  timeoutMs?: number;
}

async function send(
  method: 'GET' | 'POST',
  body: unknown,
  t: Transport,
): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const fetchImpl = t.fetchImpl ?? fetch;
  const headers = await (t.headers ?? getAuthHeaders)();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), t.timeoutMs ?? ACCOUNT_DELETION_TIMEOUT_MS);
  try {
    const res = await fetchImpl(`${t.base ?? API_BASE}${ACCOUNT_DELETION_PATH}`, {
      method,
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    let json: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = await res.json();
      json = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      json = null;
    }
    return { status: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Whether deletion is available for this member, and what it will do to
 * billing. Any failure reads as unavailable, so the Profile row stays hidden
 * rather than offering something that cannot run.
 */
export async function fetchAccountDeletionPreview(t: Transport = {}): Promise<AccountDeletionPreview> {
  const off: AccountDeletionPreview = {
    available: false,
    stripeSubscriptionActive: false,
    shopifySubscriptionActive: false,
  };
  try {
    const { status, json } = await send('GET', undefined, t);
    if (status !== 200 || !json || json['available'] !== true) return off;
    return {
      available: true,
      stripeSubscriptionActive: json['stripeSubscriptionActive'] === true,
      shopifySubscriptionActive: json['shopifySubscriptionActive'] === true,
    };
  } catch {
    return off;
  }
}

/** Pure: one server answer to one outcome. Exported for tests. */
export function outcomeFromResponse(
  status: number,
  json: Record<string, unknown> | null,
): AccountDeletionOutcome {
  const b = json ?? {};
  const shopify = b['shopifySubscriptionActive'] === true;
  const pendingReview = b['status'] === DELETED_PENDING_REVIEW_STATUS;
  if (
    status === 200 &&
    (b['status'] === 'deleted' || pendingReview) &&
    b['dataDeleted'] === true &&
    b['signInAccountDeleted'] === true
  ) {
    // The account and sign-in are gone either way. What differs is whether
    // the server also said nothing was left behind.
    const held = pendingReview || b['complete'] === false || b['recordsHeldForReview'] === true;
    return {
      kind: 'deleted',
      subscriptionCancelled: b['subscriptionCancelled'] === true,
      shopifySubscriptionActive: shopify,
      ...(held ? { recordsHeldForReview: true as const } : {}),
    };
  }
  if (status === 503 && b['error'] === 'account_deletion_unavailable') return { kind: 'unavailable' };
  if (b['dataDeleted'] === true && b['signInAccountDeleted'] === false) {
    return { kind: 'data_deleted_signin_kept', shopifySubscriptionActive: shopify };
  }
  if (b['dataDeleted'] === false && b['subscriptionCancelled'] === true) {
    return { kind: 'subscription_cancelled_data_kept' };
  }
  // Anything else, including a network failure, an unparseable body or a
  // 200 that does not confirm every step, claims nothing.
  return { kind: 'nothing_deleted' };
}

/** Runs the deletion. Never throws. */
export async function requestAccountDeletion(t: Transport = {}): Promise<AccountDeletionOutcome> {
  try {
    const { status, json } = await send('POST', { confirm: DELETE_CONFIRMATION_WORD }, t);
    return outcomeFromResponse(status, json);
  } catch {
    return { kind: 'nothing_deleted' };
  }
}
