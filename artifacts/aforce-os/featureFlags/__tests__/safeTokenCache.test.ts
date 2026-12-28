/**
 * THE KEYCHAIN CACHE DEGRADES QUIETLY.
 *
 * This cache holds Clerk's session token. When the keychain fails it still
 * degrades exactly as before (a read answers null and clears the item, a
 * write resolves), but the exception is no longer written to the device log.
 *
 * Every value here is a synthetic sentinel.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspect } from 'node:util';

const store = vi.hoisted(() => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-secure-store', () => ({
  getItemAsync: (...a: unknown[]) => store.getItemAsync(...a),
  setItemAsync: (...a: unknown[]) => store.setItemAsync(...a),
  deleteItemAsync: (...a: unknown[]) => store.deleteItemAsync(...a),
}));

const { safeTokenCache } = await import('../safeTokenCache');

const KEY = '__clerk_client_jwt';
const SENTINEL_TOKEN = 'SENTINELcachedAAAA.BBBBsentinelPAYLOAD.CCCCsentinelSIG';
const SENTINEL_ERROR = 'SENTINEL-keychain-exception';

let logged: unknown[][] = [];
const loggedText = () => logged.map((args) => args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 6 }))).join(' ')).join('\n');

beforeEach(() => {
  logged = [];
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, m).mockImplementation((...args: unknown[]) => { logged.push(args); });
  }
  store.getItemAsync.mockReset();
  store.setItemAsync.mockReset();
  store.deleteItemAsync.mockReset();
});
afterEach(() => { vi.restoreAllMocks(); });

describe('safeTokenCache', () => {
  it('reads and writes through to the keychain, silently', async () => {
    store.getItemAsync.mockResolvedValue(SENTINEL_TOKEN);
    store.setItemAsync.mockResolvedValue(undefined);
    expect(await safeTokenCache!.getToken(KEY)).toBe(SENTINEL_TOKEN);
    await safeTokenCache!.saveToken(KEY, SENTINEL_TOKEN);
    expect(store.setItemAsync).toHaveBeenCalledWith(KEY, SENTINEL_TOKEN);
    expect(logged).toEqual([]);
  });

  it('a failed read answers null, clears the item, and logs no exception', async () => {
    store.getItemAsync.mockRejectedValue(new Error(`${SENTINEL_ERROR} ${SENTINEL_TOKEN}`));
    store.deleteItemAsync.mockResolvedValue(undefined);
    expect(await safeTokenCache!.getToken(KEY)).toBeNull();
    expect(store.deleteItemAsync).toHaveBeenCalledWith(KEY);
    expect(loggedText().includes('SENTINEL')).toBe(false);
    // The fact of the failure is still reported, as a fixed line.
    expect(logged.length).toBe(1);
    expect(logged[0].length).toBe(1);
  });

  it('a failed read whose cleanup also fails still answers null', async () => {
    store.getItemAsync.mockRejectedValue(new Error(SENTINEL_ERROR));
    store.deleteItemAsync.mockRejectedValue(new Error(SENTINEL_ERROR));
    expect(await safeTokenCache!.getToken(KEY)).toBeNull();
    expect(loggedText().includes('SENTINEL')).toBe(false);
  });

  it('a failed write resolves and logs neither the exception nor the token', async () => {
    store.setItemAsync.mockRejectedValue(new Error(`${SENTINEL_ERROR} ${SENTINEL_TOKEN}`));
    expect(await safeTokenCache!.saveToken(KEY, SENTINEL_TOKEN)).toBeUndefined();
    expect(loggedText().includes('SENTINEL')).toBe(false);
    expect(logged.length).toBe(1);
    expect(logged[0].length).toBe(1);
  });
});
