/**
 * WHOOP OAuth2 token manager.
 *
 * Hidden infrastructure (Phase 1, no visible surface). Provides:
 *   - typed token-store abstraction (so reducer / SecureStore /
 *     in-memory test impls all conform to one shape)
 *   - createSecureWhoopTokenStore() — lazy-loaded expo-secure-store
 *     impl with a graceful in-memory fallback on web / SSR / when
 *     the native module isn't linked yet
 *   - createWhoopTokenManager() — pure orchestration around store
 *     + refresh endpoint. Exposes getValidAccessToken() that
 *     auto-refreshes when the cached token is expired (or within a
 *     small skew window) and persists the new tokens back to the
 *     store
 *
 * Lock alignment: no UI, no reducer wiring, no autoplay. The
 * existing fetchWhoopSnapshot() in `whoop.ts` already accepts a
 * token string; once a sign-in surface lands in a later phase it
 * will call `manager.getValidAccessToken()` and pass it in. Until
 * then, nothing in the app invokes this module.
 */

import type { ProviderSnapshot } from '../types/biometrics';
import { fetchWhoopSnapshot, toProviderSnapshot } from './whoop';

export const WHOOP_TOKEN_ENDPOINT = 'https://api.prod.whoop.com/oauth/oauth2/token';
export const WHOOP_AUTHORIZE_ENDPOINT = 'https://api.prod.whoop.com/oauth/oauth2/auth';

/** Default scopes AForce requests. `offline` is required to get a refresh_token. */
export const WHOOP_DEFAULT_SCOPES = [
  'offline',
  'read:recovery',
  'read:cycles',
  'read:sleep',
  'read:profile',
] as const;

/** Wire shape returned by the WHOOP token endpoint. */
export interface WhoopTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type?: string;
  scope?: string;
}

/** Persisted record. `expiresAt` is epoch ms for easy comparison. */
export interface WhoopTokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms when the access token expires. */
  expiresAt: number;
}

/** Storage adapter. Implementations: SecureStore on native, memory on web/tests. */
export interface WhoopTokenStore {
  read(): Promise<WhoopTokens | null>;
  write(t: WhoopTokens): Promise<void>;
  clear(): Promise<void>;
}

/** In-memory store. Use for tests and as web fallback. */
export function createInMemoryWhoopTokenStore(seed: WhoopTokens | null = null): WhoopTokenStore {
  let current: WhoopTokens | null = seed;
  return {
    async read() {
      return current;
    },
    async write(t) {
      current = t;
    },
    async clear() {
      current = null;
    },
  };
}

const SECURE_KEY = 'aforce.whoop.tokens.v1';

/**
 * Returns an expo-secure-store backed store on native, falls back
 * to in-memory on web / SSR / when the native module isn't linked.
 * Lazy-loaded so the module is safe to import from pure tests and
 * SSR contexts (mirrors the samsungHealth.ts loader pattern).
 */
export async function createSecureWhoopTokenStore(): Promise<WhoopTokenStore> {
  try {
    const mod: unknown = await Function('s', 'return import(s)')('expo-secure-store');
    const SecureStore = (mod as { default?: unknown }).default ?? mod;
    const api = SecureStore as {
      getItemAsync(key: string): Promise<string | null>;
      setItemAsync(key: string, value: string): Promise<void>;
      deleteItemAsync(key: string): Promise<void>;
    };
    if (typeof api.getItemAsync !== 'function') return createInMemoryWhoopTokenStore();
    return {
      async read() {
        const raw = await api.getItemAsync(SECURE_KEY);
        if (!raw) return null;
        try {
          const parsed = JSON.parse(raw) as WhoopTokens;
          if (
            typeof parsed.accessToken === 'string' &&
            typeof parsed.refreshToken === 'string' &&
            typeof parsed.expiresAt === 'number'
          ) {
            return parsed;
          }
          return null;
        } catch {
          return null;
        }
      },
      async write(t) {
        await api.setItemAsync(SECURE_KEY, JSON.stringify(t));
      },
      async clear() {
        await api.deleteItemAsync(SECURE_KEY);
      },
    };
  } catch {
    return createInMemoryWhoopTokenStore();
  }
}

export interface WhoopOAuthConfig {
  clientId: string;
  clientSecret: string;
}

export interface WhoopTokenManagerOptions {
  store: WhoopTokenStore;
  config: WhoopOAuthConfig;
  /** Override for tests. */
  fetchImpl?: typeof fetch;
  /** Override for tests; defaults to Date.now. */
  nowMs?: () => number;
  /** Refresh proactively when this many ms remain on the access token. Defaults to 60s. */
  refreshSkewMs?: number;
}

export interface WhoopTokenManager {
  /**
   * Returns the current valid access token, refreshing if needed. Null when no
   * tokens are stored, when the refresh fails, or when the stored session was
   * signed out / replaced while this call was in flight (the caller belongs to
   * the superseded session and must not receive a token for it).
   */
  getValidAccessToken(): Promise<string | null>;
  /**
   * Force a refresh now. Throws on network / OAuth error, and throws
   * `WhoopStaleRefreshError` (persisting nothing) when signOut() / setTokens()
   * superseded the session while the refresh was in flight.
   */
  refresh(): Promise<WhoopTokens>;
  /** Persist a fresh token bundle (e.g. after the initial OAuth code exchange). */
  setTokens(tokens: WhoopTokens): Promise<void>;
  /** Clear all stored tokens (sign-out). */
  signOut(): Promise<void>;
  /** Inspect — never used on the hot path, useful for dev/debug. */
  peek(): Promise<WhoopTokens | null>;
}

/**
 * Thrown by `refresh()` when the session it started under was signed out or
 * replaced before the refresh response could be applied. The response is
 * discarded: it is neither persisted nor returned.
 */
export class WhoopStaleRefreshError extends Error {
  constructor() {
    super('WHOOP refresh discarded: session was signed out or replaced during refresh');
    this.name = 'WhoopStaleRefreshError';
  }
}

/**
 * Build a token manager. Pure orchestration — all I/O is delegated
 * to the injected store + fetchImpl.
 *
 * Stale-refresh guard (Sprint 006): every signOut() / setTokens() starts a new
 * session generation, synchronously. A refresh remembers the generation it
 * started under and its response is dropped if the generation moved on. All
 * store access runs through one in-order queue, and the generation is
 * re-checked inside the queue immediately before the refreshed tokens are
 * written, so a sign-out can never be overtaken by a late refresh write.
 *
 * Limits — the guard is per manager instance, in memory only:
 *   - Two managers over the same store, anything writing the store directly,
 *     or another process are not coordinated with each other.
 *   - A discarded refresh has still reached WHOOP: the superseded refresh token
 *     may have been rotated server-side. signOut() only clears local storage;
 *     it does not revoke the grant at WHOOP.
 *   - Concurrent refreshes within one session are not single-flighted; each
 *     posts the same refresh token and the last response to land is persisted.
 *   - A caller already handed a token keeps it; this manager cannot recall it.
 */
export function createWhoopTokenManager(opts: WhoopTokenManagerOptions): WhoopTokenManager {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const now = opts.nowMs ?? (() => Date.now());
  const skew = opts.refreshSkewMs ?? 60_000;

  /** Bumped synchronously by signOut() / setTokens(). */
  let generation = 0;
  /** Tail of the store-operation queue; never rejects. */
  let storeQueue: Promise<unknown> = Promise.resolve();

  /** Run a store operation after every previously queued one has settled. */
  function withStore<T>(op: () => Promise<T>): Promise<T> {
    const run = storeQueue.then(op);
    storeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async function refreshFor(startedIn: number): Promise<WhoopTokens> {
    const current = await withStore(() => opts.store.read());
    if (generation !== startedIn) throw new WhoopStaleRefreshError();
    if (!current?.refreshToken) {
      throw new Error('WHOOP refresh failed: no refresh token stored');
    }
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: current.refreshToken,
      client_id: opts.config.clientId,
      client_secret: opts.config.clientSecret,
      scope: 'offline',
    });
    const res = await fetchImpl(WHOOP_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (generation !== startedIn) throw new WhoopStaleRefreshError();
    if (!res.ok) {
      throw new Error(`WHOOP refresh failed: HTTP ${res.status}`);
    }
    const json = (await res.json()) as WhoopTokenResponse;
    const next: WhoopTokens = {
      accessToken: json.access_token,
      refreshToken: json.refresh_token ?? current.refreshToken,
      expiresAt: now() + json.expires_in * 1000,
    };
    await withStore(async () => {
      // Checked inside the queue: a signOut()/setTokens() issued at any point
      // before this write runs has already bumped the generation.
      if (generation !== startedIn) throw new WhoopStaleRefreshError();
      await opts.store.write(next);
    });
    // Superseded while the write itself was in flight: the queued clear /
    // replacement runs after it and wins in storage; do not hand `next` out.
    if (generation !== startedIn) throw new WhoopStaleRefreshError();
    return next;
  }

  return {
    async getValidAccessToken() {
      const startedIn = generation;
      const current = await withStore(() => opts.store.read());
      if (generation !== startedIn) return null;
      if (!current) return null;
      if (current.expiresAt - now() > skew) return current.accessToken;
      try {
        const next = await refreshFor(startedIn);
        return next.accessToken;
      } catch {
        return null;
      }
    },
    refresh() {
      return refreshFor(generation);
    },
    setTokens(tokens) {
      generation += 1;
      return withStore(() => opts.store.write(tokens));
    },
    signOut() {
      generation += 1;
      return withStore(() => opts.store.clear());
    },
    peek() {
      return withStore(() => opts.store.read());
    },
  };
}

// ─── PKCE + authorization-code exchange ─────────────────────────────────────

/** RFC 4648 §5 base64url, no padding. Operates on raw bytes. */
export function base64UrlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Cryptographically random PKCE verifier (RFC 7636 §4.1, 43-char min). */
export function generatePkceVerifier(byteLength = 32): string {
  const buf = new Uint8Array(byteLength);
  // globalThis.crypto is available in modern RN, Node 18+, and browsers.
  globalThis.crypto.getRandomValues(buf);
  return base64UrlEncode(buf);
}

/** SHA-256(verifier), base64url-encoded. */
export async function deriveCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

export interface BuildAuthorizationUrlInput {
  clientId: string;
  redirectUri: string;
  /** PKCE S256 challenge (from deriveCodeChallenge). */
  codeChallenge: string;
  /** CSRF token — caller must verify it on callback. */
  state: string;
  /** Defaults to WHOOP_DEFAULT_SCOPES. */
  scopes?: readonly string[];
}

/**
 * Build the WHOOP OAuth2 authorization URL. PKCE S256 is mandatory
 * for native + web clients.
 */
export function buildWhoopAuthorizationUrl(input: BuildAuthorizationUrlInput): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    scope: (input.scopes ?? WHOOP_DEFAULT_SCOPES).join(' '),
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: 'S256',
  });
  return `${WHOOP_AUTHORIZE_ENDPOINT}?${params.toString()}`;
}

export interface ExchangeAuthorizationCodeInput {
  code: string;
  redirectUri: string;
  codeVerifier: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
}

/**
 * Pure code → tokens exchange. Does NOT persist; caller decides
 * whether to feed the result into a WhoopTokenManager via
 * `manager.setTokens(...)`. Throws on HTTP error so the caller can
 * surface a clear failure to the (future) sign-in UI.
 */
export async function exchangeWhoopAuthorizationCode(
  input: ExchangeAuthorizationCodeInput,
): Promise<WhoopTokens> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const now = input.nowMs ?? (() => Date.now());
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: input.code,
    redirect_uri: input.redirectUri,
    client_id: input.clientId,
    client_secret: input.clientSecret,
    code_verifier: input.codeVerifier,
  });
  const res = await fetchImpl(WHOOP_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!res.ok) {
    throw new Error(`WHOOP authorization-code exchange failed: HTTP ${res.status}`);
  }
  const json = (await res.json()) as WhoopTokenResponse;
  if (!json.access_token || !json.refresh_token || typeof json.expires_in !== 'number') {
    throw new Error('WHOOP authorization-code exchange returned malformed payload');
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: now() + json.expires_in * 1000,
  };
}

/**
 * Convenience: pull a snapshot using a managed token. Handles the
 * refresh-on-expiry path so callers don't have to. Returns null
 * when no tokens are stored (user hasn't connected WHOOP).
 */
export async function fetchManagedWhoopSnapshot(
  manager: WhoopTokenManager,
  fetchedAt: number,
  fetchImpl?: typeof fetch,
): Promise<ProviderSnapshot | null> {
  const token = await manager.getValidAccessToken();
  if (!token) return null;
  const snap = await fetchWhoopSnapshot({ accessToken: token, fetchImpl });
  return toProviderSnapshot(snap, fetchedAt);
}
