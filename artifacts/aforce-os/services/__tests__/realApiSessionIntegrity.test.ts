/**
 * AN ANSWER IS DELIVERED TO THE SESSION THAT ASKED, OR TO NOBODY.
 *
 * Beta Sprint 002. A request that left with one member's token can still be
 * in the air when that member signs out, when another member signs in, or
 * when the same member signs out and back in. Its answer (a body, an error
 * status, a network failure, a live-update push) is refused, never returned.
 *
 * `authToken` and `authSessionEpoch` are the real modules. `fetch` and
 * `WebSocket` are stubs: nothing here touches the network. Every value is a
 * synthetic sentinel.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Scope = { status: 'AUTHENTICATED'; userId: string } | { status: 'ANONYMOUS' } | { status: 'UNVERIFIABLE'; reason: string };
const fixture = vi.hoisted(() => ({ scope: { status: 'ANONYMOUS' } as Scope }));
vi.mock('../userScope', () => ({ getScopeState: () => fixture.scope }));
vi.mock('../clientIdentity', () => ({ buildClientIdentityHeader: () => null, CLIENT_HEADER_NAME: 'x-aforce-client' }));
vi.mock('../travel/storage', () => ({ travelStorage: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));
vi.mock('../intakeOutbox', () => ({ hydrateIntakeOutbox: async () => {}, getIntakeOutboxState: () => ({ items: [] }) }));
vi.mock('../../utils/scoringEngine', () => ({ calculateScore: () => ({ score: 0 }) }));

import { setTokenGetter } from '../authToken';
import {
  fetchAchievements, fetchHome, getLastKnownState, getRecordedDrinks, postSensorImport,
  removeRecordedDrink, subscribeToStateUpdates, unlockAchievement,
} from '../realApi';
import type { UserState } from '../../types';

const TOKEN_A = 'SENTINEL-token-member-A';
const TOKEN_B = 'SENTINEL-token-member-B';
const A_BODY = { unlocks: [{ code: 'SENTINEL-member-A-data' }] };

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};
const caught = async (p: Promise<unknown>) => p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e as Error);
const flush = async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const getterA = async () => TOKEN_A;
const getterB = async () => TOKEN_B;
const signIn = (userId: string, getter: () => Promise<string | null>) => { fixture.scope = { status: 'AUTHENTICATED', userId }; setTokenGetter(getter); };
const signOut = () => { fixture.scope = { status: 'ANONYMOUS' }; setTokenGetter(null); };

let fetchStub: ReturnType<typeof vi.fn>;
let gate: ReturnType<typeof deferred<Response>>;
const sentAuthorization = (call = 0) => (fetchStub.mock.calls[call][1] as { headers: Record<string, string> }).headers.Authorization;

/** Start a request as member A and wait until it has been handed to fetch. */
async function dispatchedAsA<T>(start: () => Promise<T>): Promise<{ pending: Promise<T> }> {
  signIn('member-A', getterA);
  const pending = start();
  pending.catch(() => {});
  await flush();
  expect(fetchStub).toHaveBeenCalledTimes(1);
  expect(sentAuthorization()).toBe(`Bearer ${TOKEN_A}`);
  // Wrapped: returning the promise itself would make `await` wait for the answer.
  return { pending };
}

beforeEach(() => {
  gate = deferred<Response>();
  fetchStub = vi.fn(() => gate.promise);
  vi.stubGlobal('fetch', fetchStub);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  signOut();
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); signOut(); });

describe('a request already sent as member A', () => {
  it('sign-out: the answer is refused', async () => {
    const { pending } = await dispatchedAsA(() => fetchAchievements());
    signOut();
    gate.resolve(json(A_BODY));
    const err = await caught(pending);
    expect(err.message).toBe('GET /achievements → 409 account changed');
    expect(JSON.stringify(err) + String(err.stack)).not.toContain('SENTINEL');
  });

  it('A → B: the answer is refused, and B then gets their own', async () => {
    const { pending } = await dispatchedAsA(() => fetchAchievements());
    signIn('member-B', getterB);
    gate.resolve(json(A_BODY));
    expect((await caught(pending)).message).toContain('409 account changed');

    fetchStub.mockImplementationOnce(async () => json({ unlocks: [] }));
    expect(await fetchAchievements()).toEqual({ unlocks: [] });
    expect(sentAuthorization(1)).toBe(`Bearer ${TOKEN_B}`);
  });

  it('A → signed out → A again: the answer from before the sign-out is still refused', async () => {
    const { pending } = await dispatchedAsA(() => fetchAchievements());
    signOut();
    signIn('member-A', getterA);
    gate.resolve(json(A_BODY));
    expect((await caught(pending)).message).toContain('409 account changed');
  });

  it('the member changed but the token source did not: still refused', async () => {
    const { pending } = await dispatchedAsA(() => fetchAchievements());
    fixture.scope = { status: 'AUTHENTICATED', userId: 'member-B' };
    gate.resolve(json(A_BODY));
    expect((await caught(pending)).message).toContain('409 account changed');
  });

  it('the session changes while the body is still arriving: refused', async () => {
    const body = deferred<unknown>();
    const { pending } = await dispatchedAsA(() => fetchAchievements());
    gate.resolve({ ok: true, status: 200, json: () => body.promise } as unknown as Response);
    await flush();
    signOut();
    body.resolve(A_BODY);
    expect((await caught(pending)).message).toContain('409 account changed');
  });

  it('a body that fails to parse after the change is reported as the change, not as its own error', async () => {
    const body = deferred<unknown>();
    const { pending } = await dispatchedAsA(() => fetchAchievements());
    gate.resolve({ ok: true, status: 200, json: () => body.promise } as unknown as Response);
    await flush();
    signIn('member-B', getterB);
    body.reject(new SyntaxError('Unexpected token SENTINEL-member-A-data'));
    const err = await caught(pending);
    expect(err.message).toBe('GET /achievements → 409 account changed');
  });

  it('an error status after the change is reported as the change, not as that status', async () => {
    const { pending } = await dispatchedAsA(() => unlockAchievement('SENTINEL-code' as never));
    signOut();
    gate.resolve(json({ error: 'SENTINEL-member-A-error' }, 500));
    expect((await caught(pending)).message).toBe('POST /achievements/unlock → 409 account changed');
  });

  it('a network failure after the change is reported as the change', async () => {
    const { pending } = await dispatchedAsA(() => postSensorImport({ source: 'SENTINEL' as never, rows: [] }));
    signOut();
    gate.reject(new TypeError('Network request failed SENTINEL'));
    expect((await caught(pending)).message).toBe('POST /sensors/import → 409 account changed');
  });

  it('the drink undo (DELETE) is bound the same way', async () => {
    const { pending } = await dispatchedAsA(() => removeRecordedDrink(7));
    expect((fetchStub.mock.calls[0][1] as { method: string }).method).toBe('DELETE');
    signOut();
    gate.resolve(json({ removed: true }));
    expect((await caught(pending)).message).toBe('DELETE /drinks/7 → 409 account changed');
  });

  it('fetchHome: the refused state is neither returned nor kept as the last known state', async () => {
    const before = getLastKnownState();
    const mine = { ...before, ozConsumedToday: 3 } as UserState;
    const { pending } = await dispatchedAsA(() => fetchHome(mine));
    signIn('member-B', getterB);
    gate.resolve(json({ userState: { ozConsumedToday: 987654, weatherCity: 'SENTINEL-member-A-city' }, serverTime: 'SENTINEL-time' }));
    const home = await pending;
    expect(home.stale).toBe(true);
    expect(home.serverTime).toBeNull();
    expect(home.userState).toBe(mine);
    expect(getLastKnownState()).toBe(before);
    expect(JSON.stringify(home.userState)).not.toContain('SENTINEL');
  });
});

describe('the session changed before the request was sent', () => {
  it('while the token was being read: nothing is sent, not even without a token', async () => {
    const token = deferred<string | null>();
    signIn('member-A', () => token.promise);
    const pending = fetchAchievements();
    signOut();
    token.resolve(TOKEN_A);
    expect((await caught(pending)).message).toBe('GET /achievements → 409 account changed');
    expect(fetchStub).not.toHaveBeenCalled();
  });
});

describe('what is unchanged', () => {
  it('a session that stays put gets its answer', async () => {
    const { pending } = await dispatchedAsA(() => fetchAchievements());
    gate.resolve(json(A_BODY));
    expect(await pending).toEqual(A_BODY);
  });

  it('registering the same getter again is not a session change', async () => {
    const { pending } = await dispatchedAsA(() => fetchAchievements());
    setTokenGetter(getterA);
    gate.resolve(json(A_BODY));
    expect(await pending).toEqual(A_BODY);
  });

  it('identity that cannot be verified for a moment is not a sign-out', async () => {
    const { pending } = await dispatchedAsA(() => fetchAchievements());
    fixture.scope = { status: 'UNVERIFIABLE', reason: 'watchdog' };
    gate.resolve(json(A_BODY));
    expect(await pending).toEqual(A_BODY);
  });

  it('a request sent with no token is delivered even if someone signs in meanwhile', async () => {
    const pending = getRecordedDrinks();
    await flush();
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(sentAuthorization()).toBeUndefined();
    signIn('member-A', getterA);
    gate.resolve(json({ drinks: [] }));
    expect(await pending).toEqual([]);
  });

  it('a request sent with no token still reports its own error status', async () => {
    const pending = getRecordedDrinks();
    await flush();
    signIn('member-A', getterA);
    gate.resolve(json({}, 401));
    expect((await caught(pending)).message).toBe('GET /drinks?limit=10 → 401');
  });

  it('a signed-in request that fails with the session unchanged reports its own error', async () => {
    const { pending } = await dispatchedAsA(() => fetchAchievements());
    gate.resolve(json({}, 503));
    expect((await caught(pending)).message).toBe('GET /achievements → 503');
  });
});

describe('the live-updates socket', () => {
  class StubSocket {
    static all: StubSocket[] = [];
    onopen: (() => void) | null = null;
    onmessage: ((evt: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    closed = false;
    constructor(public url: string) { StubSocket.all.push(this); }
    close() { this.closed = true; }
  }
  const push = (s: StubSocket) => s.onmessage?.({ data: JSON.stringify({ type: 'state', userState: { ozConsumedToday: 987654 } }) });
  beforeEach(() => { StubSocket.all = []; vi.stubGlobal('WebSocket', StubSocket); });

  it('a push on a socket opened as A is dropped after A leaves, and the socket is closed', async () => {
    signIn('member-A', getterA);
    const onState = vi.fn();
    const before = getLastKnownState();
    const stop = subscribeToStateUpdates(onState, () => ({}));
    await flush();
    const socket = StubSocket.all[0];
    expect(socket.url).toContain(encodeURIComponent(TOKEN_A));

    push(socket);
    expect(onState).toHaveBeenCalledTimes(1);
    const afterFirst = getLastKnownState();
    expect(afterFirst).not.toBe(before);

    signIn('member-B', getterB);
    push(socket);
    expect(onState).toHaveBeenCalledTimes(1);
    expect(getLastKnownState()).toBe(afterFirst);
    expect(socket.closed).toBe(true);
    stop();
  });

  it('unsubscribing while the token is being read opens no socket', async () => {
    const token = deferred<string | null>();
    signIn('member-A', () => token.promise);
    const stop = subscribeToStateUpdates(vi.fn(), () => ({}));
    stop();
    token.resolve(TOKEN_A);
    await flush();
    expect(StubSocket.all).toHaveLength(0);
  });

  it('a session change while the token is being read opens no socket for the old session', async () => {
    const token = deferred<string | null>();
    signIn('member-A', () => token.promise);
    const stop = subscribeToStateUpdates(vi.fn(), () => ({}));
    signOut();
    token.resolve(TOKEN_A);
    await flush();
    expect(StubSocket.all).toHaveLength(0);
    stop();
  });
});
