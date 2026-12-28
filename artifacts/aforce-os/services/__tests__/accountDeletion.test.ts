/**
 * App side of account deletion: every server answer maps to one outcome that
 * claims only what the server confirmed; the preview fails closed.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../authToken', () => ({ getAuthHeaders: async () => ({ Authorization: 'Bearer test' }) }));
vi.mock('@/lib/apiBase', () => ({ API_BASE: 'http://api.test/api' }));

import {
  fetchAccountDeletionPreview,
  outcomeFromResponse,
  requestAccountDeletion,
} from '../accountDeletion';

const reply = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

describe('outcomeFromResponse', () => {
  it('deleted only when the server confirms data AND sign-in are gone', () => {
    expect(
      outcomeFromResponse(200, {
        ok: true, status: 'deleted', dataDeleted: true, signInAccountDeleted: true,
        subscriptionCancelled: true, shopifySubscriptionActive: false,
      }),
    ).toEqual({ kind: 'deleted', subscriptionCancelled: true, shopifySubscriptionActive: false });
    // A 200 that does not confirm the sign-in step claims nothing.
    expect(outcomeFromResponse(200, { status: 'deleted', dataDeleted: true, signInAccountDeleted: false }).kind)
      .toBe('data_deleted_signin_kept');
    expect(outcomeFromResponse(200, { status: 'deleted' }).kind).toBe('nothing_deleted');
  });

  // Beta Sprint 005: the server no longer says "deleted" when records were
  // left for review. The account and sign-in are gone, so this must never
  // read as "nothing deleted"; it is "deleted", flagged.
  it('a deletion that left records for review is deleted, and flagged', () => {
    const base = { ok: true, dataDeleted: true, signInAccountDeleted: true, subscriptionCancelled: false, shopifySubscriptionActive: true };
    const flagged = { kind: 'deleted', subscriptionCancelled: false, shopifySubscriptionActive: true, recordsHeldForReview: true };
    expect(outcomeFromResponse(200, { ...base, status: 'deleted_pending_review', complete: false, recordsHeldForReview: true }))
      .toEqual(flagged);
    // Any one of the three signals is enough.
    expect(outcomeFromResponse(200, { ...base, status: 'deleted_pending_review' })).toEqual(flagged);
    expect(outcomeFromResponse(200, { ...base, status: 'deleted', complete: false })).toEqual(flagged);
    expect(outcomeFromResponse(200, { ...base, status: 'deleted', recordsHeldForReview: true })).toEqual(flagged);
    // A complete deletion carries no flag at all.
    expect(outcomeFromResponse(200, { ...base, status: 'deleted', complete: true, recordsHeldForReview: false }))
      .toEqual({ kind: 'deleted', subscriptionCancelled: false, shopifySubscriptionActive: true });
  });

  it('a pending-review status still needs both steps confirmed', () => {
    expect(outcomeFromResponse(200, { status: 'deleted_pending_review' }).kind).toBe('nothing_deleted');
    expect(outcomeFromResponse(200, { status: 'deleted_pending_review', dataDeleted: true, signInAccountDeleted: false }).kind)
      .toBe('data_deleted_signin_kept');
    expect(outcomeFromResponse(500, { status: 'deleted_pending_review', dataDeleted: true, signInAccountDeleted: true }).kind)
      .toBe('nothing_deleted');
  });

  it('maps every partial failure honestly', () => {
    expect(outcomeFromResponse(502, {
      error: 'subscription_cancel_failed', subscriptionCancelled: false, dataDeleted: false, signInAccountDeleted: false,
    })).toEqual({ kind: 'nothing_deleted' });
    expect(outcomeFromResponse(500, {
      error: 'account_delete_failed', subscriptionCancelled: true, dataDeleted: false, signInAccountDeleted: false,
    })).toEqual({ kind: 'subscription_cancelled_data_kept' });
    expect(outcomeFromResponse(502, {
      error: 'sign_in_delete_failed', subscriptionCancelled: false, dataDeleted: true, signInAccountDeleted: false,
      shopifySubscriptionActive: true,
    })).toEqual({ kind: 'data_deleted_signin_kept', shopifySubscriptionActive: true });
    expect(outcomeFromResponse(503, { error: 'account_deletion_unavailable' })).toEqual({ kind: 'unavailable' });
  });

  it('anything unrecognised claims nothing', () => {
    for (const [status, body] of [[500, null], [429, { error: 'rate_limited' }], [401, {}], [403, { error: 'origin' }]] as const) {
      expect(outcomeFromResponse(status, body as Record<string, unknown> | null).kind).toBe('nothing_deleted');
    }
  });
});

describe('requestAccountDeletion', () => {
  it('posts the exact confirmation with the member token, once', async () => {
    const fetchImpl = reply(200, { status: 'deleted', dataDeleted: true, signInAccountDeleted: true });
    const out = await requestAccountDeletion({ fetchImpl });
    expect(out.kind).toBe('deleted');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://api.test/api/account/delete');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ confirm: 'DELETE' }));
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer test');
  });

  it('a network failure or an unreadable body is "nothing deleted", never a throw', async () => {
    const down = vi.fn(async () => {
      throw new TypeError('Network request failed');
    });
    expect(await requestAccountDeletion({ fetchImpl: down as never })).toEqual({ kind: 'nothing_deleted' });
    const garbage = vi.fn(async () => new Response('<html>', { status: 200 }));
    expect(await requestAccountDeletion({ fetchImpl: garbage as never })).toEqual({ kind: 'nothing_deleted' });
  });
});

describe('fetchAccountDeletionPreview', () => {
  it('reads what deletion will do', async () => {
    const fetchImpl = reply(200, { available: true, stripeSubscriptionActive: true, shopifySubscriptionActive: false });
    expect(await fetchAccountDeletionPreview({ fetchImpl })).toEqual({
      available: true, stripeSubscriptionActive: true, shopifySubscriptionActive: false,
    });
    expect((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe('GET');
  });

  it('fails closed: switch off, an error, or no network all hide the row', async () => {
    for (const fetchImpl of [
      reply(200, { available: false }),
      reply(502, { error: 'account_deletion_preview_failed' }),
      reply(404, {}),
      vi.fn(async () => {
        throw new Error('offline');
      }),
    ]) {
      expect((await fetchAccountDeletionPreview({ fetchImpl: fetchImpl as never })).available).toBe(false);
    }
  });
});
