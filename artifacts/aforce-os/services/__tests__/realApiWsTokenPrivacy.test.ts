/**
 * THE LIVE-UPDATES SOCKET DOES NOT LOG ITS OWN URL.
 *
 * The socket URL carries the session token as a query parameter. That is
 * unchanged. What changed: when the socket cannot be constructed, the
 * exception is no longer logged, because a constructor error can quote the
 * URL it was given.
 *
 * `WebSocket` is a stub: nothing here touches the network. Every value is a
 * synthetic sentinel.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspect } from 'node:util';

const fixture = vi.hoisted(() => ({ token: null as string | null }));
vi.mock('../userScope', () => ({ getScopeState: () => ({ status: 'AUTHENTICATED', userId: 'A' }) }));
vi.mock('../authToken', () => ({ getAuthHeaders: async () => ({}), getAuthToken: async () => fixture.token }));
vi.mock('../travel/storage', () => ({ travelStorage: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));
vi.mock('../intakeOutbox', () => ({ hydrateIntakeOutbox: async () => {}, getIntakeOutboxState: () => ({ items: [] }) }));
vi.mock('../../utils/scoringEngine', () => ({ calculateScore: () => ({ score: 0 }) }));

// Loaded once up front so its one-time start-up notices are not counted below.
await import('../realApi');

// Characters that must be percent-encoded, so both forms are checked.
const SENTINEL_TOKEN = 'SENTINELtok+AAAA/BBBB==.sentinelPAYLOAD';
const urls: string[] = [];
let logged: unknown[][] = [];
const loggedText = () => logged.map((args) => args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 6 }))).join(' ')).join('\n');
const settle = async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); };

class ThrowingSocket {
  constructor(url: string) {
    urls.push(url);
    throw new SyntaxError(`Failed to construct 'WebSocket': The URL '${url}' is invalid.`);
  }
}
class QuietSocket {
  onopen: unknown = null; onmessage: unknown = null; onerror: unknown = null; onclose: unknown = null;
  constructor(url: string) { urls.push(url); }
  close() {}
}

beforeEach(() => {
  urls.length = 0;
  logged = [];
  fixture.token = null;
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, m).mockImplementation((...args: unknown[]) => { logged.push(args); });
  }
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const subscribe = async () => {
  const api = await import('../realApi');
  return api.subscribeToStateUpdates(() => {}, () => ({ appleHealth: undefined, biometrics: undefined }) as never);
};

describe('subscribeToStateUpdates', () => {
  it('still sends the token as the encoded `token` query parameter', async () => {
    vi.stubGlobal('WebSocket', QuietSocket);
    fixture.token = SENTINEL_TOKEN;
    const stop = await subscribe();
    await settle();
    stop();
    expect(urls.length).toBe(1);
    expect(urls[0].endsWith(`/ws?token=${encodeURIComponent(SENTINEL_TOKEN)}`)).toBe(true);
    expect(loggedText().includes('SENTINEL')).toBe(false);
  });

  it('still falls back to the default-user query when there is no token', async () => {
    vi.stubGlobal('WebSocket', QuietSocket);
    const stop = await subscribe();
    await settle();
    stop();
    expect(urls.length).toBe(1);
    expect(urls[0].endsWith('/ws?user=default')).toBe(true);
  });

  it('a socket that cannot be constructed is reported without the URL or the token', async () => {
    vi.stubGlobal('WebSocket', ThrowingSocket);
    fixture.token = SENTINEL_TOKEN;
    const stop = await subscribe();
    await settle();
    stop();
    expect(urls.length).toBe(1);
    const text = loggedText();
    expect(text.includes('SENTINEL')).toBe(false);
    expect(text.includes(encodeURIComponent(SENTINEL_TOKEN))).toBe(false);
    expect(text.includes('token=')).toBe(false);
    // The failure itself is still reported, as a fixed line.
    expect(logged.length).toBe(1);
    expect(logged[0].length).toBe(1);
  });

  it('and still schedules a reconnect after that failure', async () => {
    vi.stubGlobal('WebSocket', ThrowingSocket);
    fixture.token = SENTINEL_TOKEN;
    const stop = await subscribe();
    await settle();
    expect(urls.length).toBe(1);
    await new Promise((r) => setTimeout(r, 650));
    stop();
    expect(urls.length).toBe(2);
  });
});
