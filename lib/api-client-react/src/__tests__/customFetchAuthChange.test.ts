/**
 * A REQUEST IS NOT SENT UNDER A SESSION IT DID NOT START IN.
 *
 * `customFetch` asks the registered getter for a token before every request.
 * That can take a while. If the getter is cleared or replaced in the
 * meantime, the request is dropped before `fetch` is called, with an error
 * that says nothing about the token or the URL.
 *
 * `fetch` is a stub throughout: nothing here touches the network. Every
 * value is a synthetic sentinel.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthChangedError, customFetch, setAuthTokenGetter, setBaseUrl } from '../custom-fetch';

const SENTINEL_TOKEN = 'SENTINELtokenAAAA.BBBBsentinelPAYLOAD.CCCCsentinelSIG';
const SENTINEL_URL = 'https://api.invalid/api/SENTINEL-path?SENTINEL-query=1';

type FetchCall = [input: unknown, init: { headers: Headers; method: string }];
let fetchStub: ReturnType<typeof vi.fn>;
const sentAuthorization = (call = 0) => (fetchStub.mock.calls[call] as FetchCall)[1].headers.get('authorization');

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};
const caught = async (p: Promise<unknown>) => p.then(() => { throw new Error('expected a rejection'); }, (e: unknown) => e);
/**
 * Every piece of text the error can give up: its string form, message, name,
 * stack, JSON form, and each own field, enumerable or not, with its value.
 */
const everythingAbout = (e: unknown) => {
  const err = e as Error & { cause?: unknown };
  const own = Object.getOwnPropertyNames(err).map((key) => {
    const value: unknown = (err as unknown as Record<string, unknown>)[key];
    return `${key}=${typeof value === 'string' ? value : JSON.stringify(value)}`;
  });
  return [String(err), err.message, err.name, err.stack ?? '', JSON.stringify(err), String(err.cause), ...own].join('\n');
};

beforeEach(() => {
  fetchStub = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchStub);
  setBaseUrl(null);
  setAuthTokenGetter(null);
});
afterEach(() => { vi.unstubAllGlobals(); setAuthTokenGetter(null); });

describe('the getter changed while the request was waiting for its token', () => {
  it('cleared: the request is rejected and fetch is never called', async () => {
    const d = deferred<string | null>();
    setAuthTokenGetter(() => d.promise);
    const pending = customFetch(SENTINEL_URL);
    setAuthTokenGetter(null);
    d.resolve(SENTINEL_TOKEN);
    expect(await caught(pending)).toBeInstanceOf(AuthChangedError);
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('replaced: the old request is rejected, a new one goes out with the new token', async () => {
    const d = deferred<string | null>();
    setAuthTokenGetter(() => d.promise);
    const pending = customFetch(SENTINEL_URL);
    setAuthTokenGetter(async () => 'SENTINEL-second-session');
    d.resolve(SENTINEL_TOKEN);
    expect(await caught(pending)).toBeInstanceOf(AuthChangedError);
    expect(fetchStub).not.toHaveBeenCalled();

    await customFetch(SENTINEL_URL);
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(sentAuthorization()).toBe('Bearer SENTINEL-second-session');
  });

  it('A, cleared, the same A again: the request from before the clear is still rejected', async () => {
    const first = deferred<string | null>();
    let answer: Promise<string | null> = first.promise;
    const getterA = () => answer;
    setAuthTokenGetter(getterA);
    const pending = customFetch(SENTINEL_URL);
    setAuthTokenGetter(null);
    setAuthTokenGetter(getterA);
    first.resolve(SENTINEL_TOKEN);
    expect(await caught(pending)).toBeInstanceOf(AuthChangedError);
    expect(fetchStub).not.toHaveBeenCalled();

    answer = Promise.resolve('SENTINEL-current-session');
    await customFetch(SENTINEL_URL);
    expect(sentAuthorization()).toBe('Bearer SENTINEL-current-session');
  });

  it('a getter that answered null is cancelled too: the request must not go out unauthenticated', async () => {
    const d = deferred<string | null>();
    setAuthTokenGetter(() => d.promise);
    const pending = customFetch(SENTINEL_URL);
    setAuthTokenGetter(null);
    d.resolve(null);
    expect(await caught(pending)).toBeInstanceOf(AuthChangedError);
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('a getter that then throws is reported as the same cancellation, not as its own error', async () => {
    const d = deferred<string | null>();
    setAuthTokenGetter(() => d.promise);
    const pending = customFetch(SENTINEL_URL);
    setAuthTokenGetter(null);
    d.reject(new Error(`SENTINEL-getter-failure ${SENTINEL_TOKEN}`));
    const err = await caught(pending);
    expect(err).toBeInstanceOf(AuthChangedError);
    expect(everythingAbout(err).includes('SENTINEL')).toBe(false);
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('the cancellation carries no token, no URL and no cause', async () => {
    const d = deferred<string | null>();
    setAuthTokenGetter(() => d.promise);
    const pending = customFetch(SENTINEL_URL, { method: 'POST', body: JSON.stringify({ secret: 'SENTINEL-body' }) });
    setAuthTokenGetter(null);
    d.resolve(SENTINEL_TOKEN);
    const err = (await caught(pending)) as Error & { cause?: unknown };
    expect(err.name).toBe('AuthChangedError');
    expect(err).toBeInstanceOf(Error);
    expect(err.cause).toBeUndefined();
    expect(Object.keys(err)).toEqual(['name']);
    expect(everythingAbout(err).includes('SENTINEL')).toBe(false);
    expect(everythingAbout(err).includes('api.invalid')).toBe(false);
  });
});

describe('what is unchanged', () => {
  it('a getter that stays registered: the token is attached and the request is sent', async () => {
    setAuthTokenGetter(async () => SENTINEL_TOKEN);
    expect(await customFetch(SENTINEL_URL)).toEqual({ ok: true });
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(sentAuthorization()).toBe(`Bearer ${SENTINEL_TOKEN}`);
  });

  it('registering the same getter again without clearing does not cancel a pending request', async () => {
    const d = deferred<string | null>();
    const getterA = () => d.promise;
    setAuthTokenGetter(getterA);
    const pending = customFetch(SENTINEL_URL);
    setAuthTokenGetter(getterA);
    d.resolve(SENTINEL_TOKEN);
    expect(await pending).toEqual({ ok: true });
    expect(sentAuthorization()).toBe(`Bearer ${SENTINEL_TOKEN}`);
  });

  it('no getter: the request is sent with no Authorization header', async () => {
    await customFetch(SENTINEL_URL);
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(sentAuthorization()).toBeNull();
  });

  it('a getter that answers null: the request is sent with no Authorization header', async () => {
    setAuthTokenGetter(() => null);
    await customFetch(SENTINEL_URL);
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(sentAuthorization()).toBeNull();
  });

  it('an explicit Authorization header wins and the getter is not asked', async () => {
    const getter = vi.fn(async () => SENTINEL_TOKEN);
    setAuthTokenGetter(getter);
    await customFetch(SENTINEL_URL, { headers: { Authorization: 'Bearer SENTINEL-explicit' } });
    expect(getter).not.toHaveBeenCalled();
    expect(sentAuthorization()).toBe('Bearer SENTINEL-explicit');
  });

  it('an explicit Authorization header is sent even if the getter changes meanwhile', async () => {
    const gate = deferred<Response>();
    fetchStub.mockImplementationOnce(() => gate.promise);
    setAuthTokenGetter(async () => SENTINEL_TOKEN);
    const pending = customFetch(SENTINEL_URL, { headers: { authorization: 'Bearer SENTINEL-explicit' } });
    setAuthTokenGetter(null);
    gate.resolve(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
    expect(await pending).toEqual({ ok: true });
    expect(sentAuthorization()).toBe('Bearer SENTINEL-explicit');
  });

  it('a getter that throws while still registered surfaces its own error, and nothing is sent', async () => {
    const failure = new Error('SENTINEL-getter-failure');
    setAuthTokenGetter(async () => { throw failure; });
    expect(await caught(customFetch(SENTINEL_URL))).toBe(failure);
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('a request already handed to fetch is not cancelled by a later change', async () => {
    const gate = deferred<Response>();
    fetchStub.mockImplementationOnce(() => gate.promise);
    setAuthTokenGetter(async () => SENTINEL_TOKEN);
    const pending = customFetch(SENTINEL_URL);
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchStub).toHaveBeenCalledTimes(1);
    setAuthTokenGetter(null);
    gate.resolve(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
    expect(await pending).toEqual({ ok: true });
  });
});
