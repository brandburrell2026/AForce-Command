/**
 * Sprint 006 — WHOOP stale-refresh regression tests.
 *
 * Offline and synthetic only: every token is a made-up string, the store is
 * in-memory, and the refresh endpoint is an injected fake whose response is
 * held until the test releases it. Nothing here touches the network.
 *
 * Reproduces the reported race: getValidAccessToken() starts a refresh on an
 * expired store, the session is signed out (or replaced) while the refresh
 * response is still pending, then the response is released. The stale refresh
 * must neither repopulate storage nor hand a token to the caller.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  createInMemoryWhoopTokenStore,
  createWhoopTokenManager,
  fetchManagedWhoopSnapshot,
  WhoopStaleRefreshError,
  type WhoopTokens,
  type WhoopTokenResponse,
  type WhoopTokenStore,
} from '../whoopAuth';

const CONFIG = { clientId: 'synthetic-cid', clientSecret: 'synthetic-csecret' };
const NOW = 1_000_000;

type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const EXPIRED: WhoopTokens = { accessToken: 'OLD-ACCESS', refreshToken: 'OLD-REFRESH', expiresAt: 0 };
const REPLACEMENT: WhoopTokens = {
  accessToken: 'REPLACEMENT-ACCESS',
  refreshToken: 'REPLACEMENT-REFRESH',
  expiresAt: NOW + 3_600_000,
};
const REFRESHED: WhoopTokenResponse = {
  access_token: 'STALE-ACCESS',
  refresh_token: 'STALE-REFRESH',
  expires_in: 3600,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Refresh endpoint whose response is held until `release()` is called. */
function heldTokenFetch(response: WhoopTokenResponse = REFRESHED, status = 200) {
  const gate = deferred<void>();
  const fetchImpl = vi.fn<FetchFn>(async () => {
    await gate.promise;
    return new Response(JSON.stringify(response), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  return { fetchImpl, release: () => gate.resolve() };
}

function spiedStore(seed: WhoopTokens | null) {
  const inner = createInMemoryWhoopTokenStore(seed);
  const store: WhoopTokenStore = {
    read: vi.fn(() => inner.read()),
    write: vi.fn((t: WhoopTokens) => inner.write(t)),
    clear: vi.fn(() => inner.clear()),
  };
  return { store, inner, write: store.write as ReturnType<typeof vi.fn> };
}

function setup(seed: WhoopTokens | null = EXPIRED, held = heldTokenFetch()) {
  const s = spiedStore(seed);
  const manager = createWhoopTokenManager({
    store: s.store,
    config: CONFIG,
    fetchImpl: held.fetchImpl,
    nowMs: () => NOW,
  });
  const refreshInFlight = () => vi.waitFor(() => expect(held.fetchImpl).toHaveBeenCalledTimes(1));
  return { ...s, ...held, manager, refreshInFlight };
}

describe('WHOOP token manager — sign-out during refresh', () => {
  it('getValidAccessToken returns null and storage stays empty', async () => {
    const t = setup();
    const pending = t.manager.getValidAccessToken();
    await t.refreshInFlight();

    await t.manager.signOut();
    expect(await t.inner.read()).toBeNull();

    t.release();
    expect(await pending).toBeNull();
    expect(await t.inner.read()).toBeNull();
    expect(await t.manager.peek()).toBeNull();
    expect(t.write).not.toHaveBeenCalled();
  });

  it('refresh() rejects with WhoopStaleRefreshError and persists nothing', async () => {
    const t = setup();
    const pending = t.manager.refresh();
    await t.refreshInFlight();

    await t.manager.signOut();
    t.release();

    await expect(pending).rejects.toBeInstanceOf(WhoopStaleRefreshError);
    expect(await t.inner.read()).toBeNull();
    expect(t.write).not.toHaveBeenCalled();
  });

  it('stays signed out when the held refresh then fails with an HTTP error', async () => {
    const t = setup(EXPIRED, heldTokenFetch(REFRESHED, 500));
    const pending = t.manager.getValidAccessToken();
    await t.refreshInFlight();

    await t.manager.signOut();
    t.release();

    expect(await pending).toBeNull();
    expect(await t.inner.read()).toBeNull();
  });

  it('sign-out issued while the refreshed tokens are being written still wins', async () => {
    const inner = createInMemoryWhoopTokenStore(EXPIRED);
    const writeStarted = deferred<void>();
    const writeGate = deferred<void>();
    const store: WhoopTokenStore = {
      read: () => inner.read(),
      async write(tokens) {
        writeStarted.resolve();
        await writeGate.promise;
        await inner.write(tokens);
      },
      clear: () => inner.clear(),
    };
    const held = heldTokenFetch();
    const manager = createWhoopTokenManager({
      store,
      config: CONFIG,
      fetchImpl: held.fetchImpl,
      nowMs: () => NOW,
    });

    const pending = manager.getValidAccessToken();
    held.release();
    await writeStarted.promise;

    const signedOut = manager.signOut();
    writeGate.resolve();
    await signedOut;

    expect(await pending).toBeNull();
    expect(await inner.read()).toBeNull();
  });

  it('a call made while sign-out is still clearing storage gets null and never refreshes', async () => {
    const inner = createInMemoryWhoopTokenStore(EXPIRED);
    const clearGate = deferred<void>();
    const store: WhoopTokenStore = {
      read: () => inner.read(),
      write: (tokens) => inner.write(tokens),
      async clear() {
        await clearGate.promise;
        await inner.clear();
      },
    };
    const fetchImpl = vi.fn<FetchFn>();
    const manager = createWhoopTokenManager({ store, config: CONFIG, fetchImpl, nowMs: () => NOW });

    const signedOut = manager.signOut();
    const pending = manager.getValidAccessToken();
    clearGate.resolve();
    await signedOut;

    expect(await pending).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await inner.read()).toBeNull();
  });

  it('fetchManagedWhoopSnapshot makes no WHOOP API call with a stale token', async () => {
    const t = setup();
    const apiFetch = vi.fn<FetchFn>();
    const pending = fetchManagedWhoopSnapshot(t.manager, 42, apiFetch as unknown as typeof fetch);
    await t.refreshInFlight();

    await t.manager.signOut();
    t.release();

    expect(await pending).toBeNull();
    expect(apiFetch).not.toHaveBeenCalled();
    expect(await t.inner.read()).toBeNull();
  });
});

describe('WHOOP token manager — replacement during refresh', () => {
  it('getValidAccessToken returns null and the replacement tokens are kept', async () => {
    const t = setup();
    const pending = t.manager.getValidAccessToken();
    await t.refreshInFlight();

    await t.manager.setTokens(REPLACEMENT);
    t.release();

    expect(await pending).toBeNull();
    expect(await t.inner.read()).toEqual(REPLACEMENT);
    expect(t.write).toHaveBeenCalledTimes(1);
    expect(t.write).toHaveBeenCalledWith(REPLACEMENT);
  });

  it('refresh() rejects with WhoopStaleRefreshError and the replacement tokens are kept', async () => {
    const t = setup();
    const pending = t.manager.refresh();
    await t.refreshInFlight();

    await t.manager.setTokens(REPLACEMENT);
    t.release();

    await expect(pending).rejects.toBeInstanceOf(WhoopStaleRefreshError);
    expect(await t.inner.read()).toEqual(REPLACEMENT);
  });

  it('the next call after the stale refresh serves the replacement token without refreshing', async () => {
    const t = setup();
    const pending = t.manager.getValidAccessToken();
    await t.refreshInFlight();
    await t.manager.setTokens(REPLACEMENT);
    t.release();
    await pending;

    expect(await t.manager.getValidAccessToken()).toBe('REPLACEMENT-ACCESS');
    expect(t.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('sign-out then reconnect during refresh keeps only the reconnected tokens', async () => {
    const t = setup();
    const pending = t.manager.getValidAccessToken();
    await t.refreshInFlight();

    await t.manager.signOut();
    await t.manager.setTokens(REPLACEMENT);
    t.release();

    expect(await pending).toBeNull();
    expect(await t.inner.read()).toEqual(REPLACEMENT);
  });
});

describe('WHOOP token manager — valid refresh flow is preserved', () => {
  it('a held refresh with no sign-out or replacement returns and persists the new tokens', async () => {
    const t = setup();
    const pending = t.manager.getValidAccessToken();
    await t.refreshInFlight();
    t.release();

    expect(await pending).toBe('STALE-ACCESS');
    expect(await t.inner.read()).toEqual({
      accessToken: 'STALE-ACCESS',
      refreshToken: 'STALE-REFRESH',
      expiresAt: NOW + 3600 * 1000,
    });
  });

  it('refresh works normally in a session started after an earlier sign-out', async () => {
    const t = setup();
    await t.manager.signOut();
    await t.manager.setTokens({ ...EXPIRED, refreshToken: 'SECOND-REFRESH' });

    const pending = t.manager.getValidAccessToken();
    await t.refreshInFlight();
    t.release();

    expect(await pending).toBe('STALE-ACCESS');
    expect(String(t.fetchImpl.mock.calls[0]![1]!.body)).toContain('refresh_token=SECOND-REFRESH');
    expect((await t.inner.read())?.accessToken).toBe('STALE-ACCESS');
  });

  it('a failed store operation does not block later ones', async () => {
    const inner = createInMemoryWhoopTokenStore(null);
    let failNextWrite = true;
    const store: WhoopTokenStore = {
      read: () => inner.read(),
      async write(tokens) {
        if (failNextWrite) {
          failNextWrite = false;
          throw new Error('synthetic storage failure');
        }
        await inner.write(tokens);
      },
      clear: () => inner.clear(),
    };
    const manager = createWhoopTokenManager({ store, config: CONFIG, fetchImpl: vi.fn<FetchFn>() });

    await expect(manager.setTokens(REPLACEMENT)).rejects.toThrow(/synthetic storage failure/);
    await manager.setTokens(REPLACEMENT);
    expect(await manager.peek()).toEqual(REPLACEMENT);
  });
});
