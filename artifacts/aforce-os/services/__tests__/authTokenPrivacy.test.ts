/**
 * THE SESSION TOKEN STAYS OUT OF THE DEVICE LOG, AND OUT OF THE WRONG SESSION.
 *
 * `getAuthToken()` used to print the first twelve characters of the token and
 * the text of whatever the getter threw. Both are gone. What a request sends
 * (the Authorization header, or none when there is no token) is unchanged.
 *
 * It also used to hand back a token whose lookup started before a sign-out
 * and finished after it. A lookup now answers only for the registration it
 * started under.
 *
 * Every value here is a synthetic sentinel. These run the real functions.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspect } from 'node:util';

vi.mock('../clientIdentity', () => ({
  CLIENT_HEADER_NAME: 'x-aforce-client',
  buildClientIdentityHeader: () => 'ios/1.0.0+71',
}));

const { getAuthHeaders, getAuthToken, setTokenGetter } = await import('../authToken');

const SENTINEL_TOKEN = 'SENTINELtokenAAAA.BBBBsentinelPAYLOAD.CCCCsentinelSIG';
const SENTINEL_ERROR = 'SENTINEL-auth-exception-detail';
const METHODS = ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const;

let logged: unknown[][] = [];
/** Everything written to the console, rendered the way a log line would be. */
const loggedText = () => logged.map((args) => args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 6 }))).join(' ')).join('\n');
/** True when any run of `size` characters from `secret` appears in the log. */
const leaksAnyFragment = (secret: string, size = 6) => {
  const text = loggedText();
  for (let i = 0; i + size <= secret.length; i += 1) if (text.includes(secret.slice(i, i + size))) return true;
  return false;
};
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

beforeEach(() => {
  logged = [];
  for (const m of METHODS) vi.spyOn(console, m).mockImplementation((...args: unknown[]) => { logged.push(args); });
  setTokenGetter(null);
});
afterEach(() => { vi.restoreAllMocks(); setTokenGetter(null); });

describe('nothing about the token reaches the console', () => {
  it('a successful lookup returns the token and logs no part of it', async () => {
    setTokenGetter(async () => SENTINEL_TOKEN);
    expect(await getAuthToken()).toBe(SENTINEL_TOKEN);
    expect(leaksAnyFragment(SENTINEL_TOKEN)).toBe(false);
    expect(logged).toEqual([]);
  });

  it('building request headers logs no part of it either', async () => {
    setTokenGetter(async () => SENTINEL_TOKEN);
    await getAuthHeaders();
    expect(leaksAnyFragment(SENTINEL_TOKEN)).toBe(false);
    expect(logged).toEqual([]);
  });

  it('a thrown Error is not logged', async () => {
    setTokenGetter(async () => { throw new Error(`${SENTINEL_ERROR} for ${SENTINEL_TOKEN}`); });
    expect(await getAuthToken()).toBeNull();
    expect(leaksAnyFragment(SENTINEL_ERROR)).toBe(false);
    expect(leaksAnyFragment(SENTINEL_TOKEN)).toBe(false);
    expect(logged).toEqual([]);
  });

  it('a thrown object is never turned into text', async () => {
    const touched = vi.fn();
    const thrown = {
      toString() { touched('toString'); return SENTINEL_ERROR; },
      toJSON() { touched('toJSON'); return SENTINEL_ERROR; },
      [Symbol.toPrimitive]() { touched('toPrimitive'); return SENTINEL_ERROR; },
      get message() { touched('message'); return SENTINEL_ERROR; },
    };
    setTokenGetter(async () => { throw thrown; });
    expect(await getAuthToken()).toBeNull();
    expect(touched).not.toHaveBeenCalled();
    expect(logged).toEqual([]);
  });

  it('no getter and an empty answer are both silent', async () => {
    expect(await getAuthToken()).toBeNull();
    setTokenGetter(async () => null);
    expect(await getAuthToken()).toBeNull();
    setTokenGetter(async () => '');
    expect(await getAuthToken()).toBeNull();
    expect(logged).toEqual([]);
  });
});

describe('what a request sends is unchanged', () => {
  it('the whole token rides in the Authorization header', async () => {
    setTokenGetter(async () => SENTINEL_TOKEN);
    const h = await getAuthHeaders();
    expect(h.Authorization).toBe(`Bearer ${SENTINEL_TOKEN}`);
    expect(h['x-aforce-client']).toBe('ios/1.0.0+71');
  });

  it.each([
    ['no getter registered', null],
    ['the getter answers null', async (): Promise<null> => null],
    ['the getter answers an empty string', async (): Promise<string> => ''],
    ['the getter throws', async (): Promise<never> => { throw new Error(SENTINEL_ERROR); }],
  ] as const)('%s: no Authorization header, the other headers still go', async (_name, getter) => {
    setTokenGetter(getter as never);
    const h = await getAuthHeaders();
    expect('Authorization' in h).toBe(false);
    expect(h['x-aforce-client']).toBe('ios/1.0.0+71');
  });
});

describe('a lookup answers only for the registration it started under', () => {
  it('cleared while pending: null, not the late token', async () => {
    const d = deferred<string | null>();
    setTokenGetter(() => d.promise);
    const pending = getAuthToken();
    setTokenGetter(null);
    d.resolve(SENTINEL_TOKEN);
    expect(await pending).toBeNull();
  });

  it('replaced while pending: null for the old lookup, the new getter works', async () => {
    const d = deferred<string | null>();
    setTokenGetter(() => d.promise);
    const pending = getAuthToken();
    setTokenGetter(async () => 'SENTINEL-second-session');
    d.resolve(SENTINEL_TOKEN);
    expect(await pending).toBeNull();
    expect(await getAuthToken()).toBe('SENTINEL-second-session');
  });

  it('A, cleared, the same A again: the lookup from before the clear is still null', async () => {
    const first = deferred<string | null>();
    let answer: Promise<string | null> = first.promise;
    const getterA = () => answer;
    setTokenGetter(getterA);
    const pending = getAuthToken();
    setTokenGetter(null);
    setTokenGetter(getterA);
    first.resolve(SENTINEL_TOKEN);
    expect(await pending).toBeNull();
    // The same function, registered now, answers for the current session.
    answer = Promise.resolve('SENTINEL-current-session');
    expect(await getAuthToken()).toBe('SENTINEL-current-session');
  });

  it('a late header build sends no Authorization header', async () => {
    const d = deferred<string | null>();
    setTokenGetter(() => d.promise);
    const pending = getAuthHeaders();
    setTokenGetter(null);
    d.resolve(SENTINEL_TOKEN);
    const h = await pending;
    expect('Authorization' in h).toBe(false);
    expect(h['x-aforce-client']).toBe('ios/1.0.0+71');
  });

  it('a late rejection after a clear is null and silent', async () => {
    const d = deferred<string | null>();
    setTokenGetter(() => d.promise);
    const pending = getAuthToken();
    setTokenGetter(null);
    d.reject(new Error(SENTINEL_ERROR));
    expect(await pending).toBeNull();
    expect(logged).toEqual([]);
  });

  it('registering the same getter again without clearing does not strand a pending lookup', async () => {
    const d = deferred<string | null>();
    const getterA = () => d.promise;
    setTokenGetter(getterA);
    const pending = getAuthToken();
    setTokenGetter(getterA);
    d.resolve(SENTINEL_TOKEN);
    expect(await pending).toBe(SENTINEL_TOKEN);
  });

  it('clearing twice is one clear: a getter registered after still works', async () => {
    setTokenGetter(null);
    setTokenGetter(null);
    setTokenGetter(async () => SENTINEL_TOKEN);
    expect(await getAuthToken()).toBe(SENTINEL_TOKEN);
  });

  it('two lookups under one registration both resolve', async () => {
    const d = deferred<string | null>();
    setTokenGetter(() => d.promise);
    const a = getAuthToken();
    const b = getAuthToken();
    d.resolve(SENTINEL_TOKEN);
    expect(await a).toBe(SENTINEL_TOKEN);
    expect(await b).toBe(SENTINEL_TOKEN);
  });
});
