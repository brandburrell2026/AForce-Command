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

});

/**
 * Beta Sprint 002. Sprint 001 stopped a request from being SENT under a
 * session it did not start in. A request that has already left with the
 * getter's token is bound to that session too: if the getter is cleared or
 * replaced before its answer has been fully read, the answer is discarded.
 */
describe('the getter changed after the request was sent with its token', () => {
  const A_BODY = { secret: 'SENTINEL-member-A-data' };
  const ok = (body: unknown = A_BODY) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const flush = async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); };
  const getterA = async () => SENTINEL_TOKEN;

  /** Send a request as session A and hold its answer back. */
  const sentAsA = async () => {
    const gate = deferred<Response>();
    fetchStub.mockImplementationOnce(() => gate.promise);
    setAuthTokenGetter(getterA);
    const pending = customFetch(SENTINEL_URL);
    pending.catch(() => {});
    await flush();
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(sentAuthorization()).toBe(`Bearer ${SENTINEL_TOKEN}`);
    return { gate, pending };
  };
  const expectDiscarded = async (pending: Promise<unknown>) => {
    const err = await caught(pending);
    expect(err).toBeInstanceOf(AuthChangedError);
    expect(Object.keys(err as object)).toEqual(['name']);
    expect(everythingAbout(err).includes('SENTINEL')).toBe(false);
    expect(everythingAbout(err).includes('api.invalid')).toBe(false);
  };

  it('cleared (sign-out): the answer is discarded', async () => {
    const { gate, pending } = await sentAsA();
    setAuthTokenGetter(null);
    gate.resolve(ok());
    await expectDiscarded(pending);
  });

  it('replaced (A → B): the answer is discarded, and B then gets their own', async () => {
    const { gate, pending } = await sentAsA();
    setAuthTokenGetter(async () => 'SENTINEL-second-session');
    gate.resolve(ok());
    await expectDiscarded(pending);

    expect(await customFetch(SENTINEL_URL)).toEqual({ ok: true });
    expect(sentAuthorization(1)).toBe('Bearer SENTINEL-second-session');
  });

  it('A, cleared, the same A again: the answer from before the clear is still discarded', async () => {
    const { gate, pending } = await sentAsA();
    setAuthTokenGetter(null);
    setAuthTokenGetter(getterA);
    gate.resolve(ok());
    await expectDiscarded(pending);
  });

  it('the change lands while the body is still being read: discarded', async () => {
    const { gate, pending } = await sentAsA();
    const body = deferred<string>();
    const response = ok();
    response.text = () => body.promise;
    gate.resolve(response);
    await flush();
    setAuthTokenGetter(null);
    body.resolve(JSON.stringify(A_BODY));
    await expectDiscarded(pending);
  });

  it('an error status is discarded too: no ApiError carrying the old response', async () => {
    const { gate, pending } = await sentAsA();
    setAuthTokenGetter(null);
    gate.resolve(new Response(JSON.stringify({ message: 'SENTINEL-member-A-error' }), { status: 403, headers: { 'content-type': 'application/json' } }));
    await expectDiscarded(pending);
  });

  it('an error body still being read when the change lands: discarded', async () => {
    const { gate, pending } = await sentAsA();
    const body = deferred<string>();
    const response = new Response('x', { status: 500, headers: { 'content-type': 'application/json' } });
    response.text = () => body.promise;
    gate.resolve(response);
    await flush();
    setAuthTokenGetter(async () => 'SENTINEL-second-session');
    body.resolve(JSON.stringify({ message: 'SENTINEL-member-A-error' }));
    await expectDiscarded(pending);
  });

  it('a body that cannot be parsed: no ResponseParseError carrying the old raw body', async () => {
    const { gate, pending } = await sentAsA();
    setAuthTokenGetter(null);
    gate.resolve(new Response('SENTINEL-not-json {', { status: 200, headers: { 'content-type': 'application/json' } }));
    await expectDiscarded(pending);
  });

  it('a network failure is reported as the same cancellation, not as its own error', async () => {
    const { gate, pending } = await sentAsA();
    setAuthTokenGetter(null);
    gate.reject(new TypeError(`Network request failed SENTINEL ${SENTINEL_URL}`));
    await expectDiscarded(pending);
  });
});

describe('what is unchanged once a request has been sent', () => {
  const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
  const flush = async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); };
  const held = () => { const gate = deferred<Response>(); fetchStub.mockImplementationOnce(() => gate.promise); return gate; };

  it('the getter stays registered: the answer is delivered', async () => {
    const gate = held();
    setAuthTokenGetter(async () => SENTINEL_TOKEN);
    const pending = customFetch(SENTINEL_URL);
    await flush();
    gate.resolve(ok());
    expect(await pending).toEqual({ ok: true });
  });

  it('registering the same getter again without clearing does not discard the answer', async () => {
    const gate = held();
    const getterA = async () => SENTINEL_TOKEN;
    setAuthTokenGetter(getterA);
    const pending = customFetch(SENTINEL_URL);
    await flush();
    setAuthTokenGetter(getterA);
    gate.resolve(ok());
    expect(await pending).toEqual({ ok: true });
  });

  it('errors with the session unchanged are the usual ones', async () => {
    setAuthTokenGetter(async () => SENTINEL_TOKEN);
    fetchStub.mockImplementationOnce(async () => new Response(JSON.stringify({ message: 'nope' }), { status: 404, headers: { 'content-type': 'application/json' } }));
    expect(((await caught(customFetch(SENTINEL_URL))) as Error).name).toBe('ApiError');
    const failure = new TypeError('Network request failed');
    fetchStub.mockImplementationOnce(async () => { throw failure; });
    expect(await caught(customFetch(SENTINEL_URL))).toBe(failure);
  });

  it('no getter: a request sent with no token is delivered even if someone signs in meanwhile', async () => {
    const gate = held();
    const pending = customFetch(SENTINEL_URL);
    await flush();
    expect(sentAuthorization()).toBeNull();
    setAuthTokenGetter(async () => SENTINEL_TOKEN);
    gate.resolve(ok());
    expect(await pending).toEqual({ ok: true });
  });

  it('a getter that answered null: the request went out with no token and is delivered after a change', async () => {
    const gate = held();
    setAuthTokenGetter(() => null);
    const pending = customFetch(SENTINEL_URL);
    await flush();
    expect(sentAuthorization()).toBeNull();
    setAuthTokenGetter(null);
    gate.resolve(ok());
    expect(await pending).toEqual({ ok: true });
  });

  it('a request sent with no token still reports its own error after a change', async () => {
    const gate = held();
    const pending = customFetch(SENTINEL_URL);
    pending.catch(() => {});
    await flush();
    setAuthTokenGetter(async () => SENTINEL_TOKEN);
    gate.resolve(new Response('', { status: 401 }));
    expect(((await caught(pending)) as Error).name).toBe('ApiError');
  });
});
