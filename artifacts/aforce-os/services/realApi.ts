/**
 * AForce OS — Real REST + WebSocket API client.
 *
 * Replaces the old in-memory mock service layer (deleted in Wave-2
 * PR4; protocol derivation lives on in `protocolDerivation.ts`). The api-server (see
 * `artifacts/api-server/src/routes/aforce.ts`) is the source of truth
 * for persisted user state, intake logs, confirmations, and the
 * server-side OpenWeather lookup. The scoring engine still lives on
 * the client — every response from the server gets re-fed to
 * `calculateScore` so we always render the same engineOutput shape the
 * UI was built against.
 *
 * Why keep the engine on the client:
 *   - Faster perceived response (no extra round trip for derived fields)
 *   - Lets us run the engine offline against the last known state
 *   - Avoids duplicating the engine logic on the server
 *
 * Same exported names as the old mock layer so `useAppStore` swaps in with
 * minimal churn.
 */

import { getScopeState } from './userScope';
import { projectOfflineHome } from './offlineHome';


import {
  createDrinkEventIdRegistry,
  drinkFingerprint,
  intakeFingerprint,
  isDefinitiveRejection,
} from './drinkLogIdempotency';
import type {
  UserState,
  ScoreEngineOutput,
  IntakeLog,
  IntakeEvent,
  FluidType,
  ProductFlavor,
  PulseConfig,
  JournalTimelineEntry,
  JournalRollup,
  PerformanceLevel,
  ProviderBiometrics,
} from '../types';
import type { PreparedIntake, IntakeEventWire } from '../utils/intakeOutbox';
import type { IntakeSource } from './intakeSource';
import { API_BASE } from '@/lib/apiBase';
import { normalizeProviderBiometrics } from '@workspace/health-core';
import { mergeBiometrics } from '../utils/biometricsMerge';
import { calculateScore } from '../utils/scoringEngine';
import { computeEventImpact } from './hydrationScoreService';
import { PRODUCTS } from '../data/products';
import { resolveInitialUserState } from '../data/initialUserState';
import { getAuthHeaders, getAuthToken } from './authToken';
import { getAuthSessionEpoch } from './authSessionEpoch';
import { recordClientPolicy } from './clientSupport';
import { assertDrinkCategoryLoggable, assertSocialDrinkLoggable } from '../utils/hydration/drinkAvailability';

// ─── Base URL resolution ─────────────────────────────────────────────────────
// Wave-3 PR1: the canonical resolver lives in lib/apiBase (one copy for the
// whole app — this module previously carried one of five duplicates).

const AFORCE_BASE = `${API_BASE}/aforce`;

const airplaneBeta = () => process.env.EXPO_PUBLIC_BETA_STAGING === '1';
const authenticatedOwner = () => {
  const scope = getScopeState();
  return scope.status === 'AUTHENTICATED' ? scope.userId : null;
};
const offlineOwner = () => airplaneBeta() ? authenticatedOwner() : null;
let offlineRepository: Promise<ReturnType<typeof import('./offlineHome')['createOfflineHomeRepository']>> | undefined;
const getOfflineRepository = () => offlineRepository ??= Promise.all([import('./offlineHome'), import('./travel/storage')])
  .then(([home, native]) => home.createOfflineHomeRepository(native.travelStorage));
async function rememberOfflineHome(owner: string | null, state: UserState) {
  if (!owner || offlineOwner() !== owner) return;
  try { await (await getOfflineRepository()).save(owner, state); }
  catch { /* A cache failure cannot turn an acknowledged server write into a retry. */ }
}
let homeLoadedOwner: string | null = null;

// ─── Server row → UserState normalization ────────────────────────────────────
// The Postgres row returns ISO date strings + nullable fields; the rest
// of the app expects `Date` instances. Centralize the conversion so the
// store never has to know the wire format.
/**
 * Coerce the server's `biometrics` jsonb blob into `ProviderBiometrics`.
 *
 * The backend fetch workers (WHOOP today) write one entry per provider under
 * `aforce_user_state.biometrics`, each already `ProviderSnapshot`-shaped
 * (`providerId` + numeric `fetchedAt` + metrics). We keep only well-formed
 * entries and re-stamp `providerId` from the key so a malformed blob can never
 * poison the score. Returns undefined when there's nothing usable.
 */
export function normalizeBiometrics(raw: unknown): ProviderBiometrics | undefined {
  // THE normalization boundary (health-core): preserves the original
  // semantics (well-formed entries only, providerId re-stamped from the key)
  // and additionally resolves shipped provider shape drift — Garmin `hrvMs` →
  // `hrvRmssdMs`, `stress` → `stressScore` — and populates the honest HRV
  // fields (`hrvRmssdMs`/`hrvSdnnMs`) via explicit per-provider translation.
  // Legacy `hrvSdnn` passes through byte-identical for compatibility.
  return normalizeProviderBiometrics(raw);
}

export function normalizeUserState(row: Record<string, unknown>): UserState {
  const get = <T>(k: string): T => row[k] as T;
  const dateOrNull = (k: string): Date | null => {
    const v = row[k];
    if (v == null) return null;
    return new Date(v as string);
  };
  const dateOrUndef = (k: string): Date | undefined => {
    const v = row[k];
    if (v == null) return undefined;
    return new Date(v as string);
  };
  const numOrNull = (k: string): number | null => {
    const v = row[k];
    return v == null ? null : Number(v);
  };

  return {
    unitsConsumedToday: Number(get('unitsConsumedToday') ?? 0),
    ozConsumedToday: Number(get('ozConsumedToday') ?? 0),
    aforceUnitsToday: Number(get('aforceUnitsToday') ?? 0),
    lastIntakeTime: dateOrNull('lastIntakeTime') ?? new Date() /* W3-PR10 residual: a null here
      requires nullable lastIntakeTime through the SCORING ENGINE (decay math)
      — founder decision; see the Wave-3 report */,
    lastIntakeType: (get<FluidType>('lastIntakeType') ?? 'water') as FluidType,
    symptomState: (get<UserState['symptomState']>('symptomState') ?? 'none'),
    symptoms: (get<string[]>('symptoms') ?? []),
    urineSignal: Number(get('urineSignal') ?? 3),
    energyState: (get<UserState['energyState']>('energyState') ?? 'steady'),
    heatLoad: Number(get('heatLoad') ?? 4),
    sweatRate: Number(get('sweatRate') ?? 3),
    activityLevel: Number(get('activityLevel') ?? 5),
    complianceStreak: Number(get('complianceStreak') ?? 0),
    dailyTarget: Number(get('dailyTarget') ?? 8),
    ozTarget: Number(get('ozTarget') ?? 96),
    isSnoozed: Boolean(get('isSnoozed')),
    snoozeUntil: dateOrNull('snoozeUntil'),
    bodyWeightLbs: Number(get('bodyWeightLbs') ?? 180),
    isAwake: Boolean(get('isAwake') ?? true),
    wakeTime: dateOrNull('wakeTime'),
    overnightLossOz: Number(get('overnightLossOz') ?? 0),
    hasSeenMorningCommand: Boolean(get('hasSeenMorningCommand')),
    appleHealth: get<UserState['appleHealth']>('appleHealth') ?? undefined,
    confirmationDelta: numOrNull('confirmationDelta') ?? undefined,
    confirmationDeltaSetAt: dateOrUndef('confirmationDeltaSetAt'),
    clutchDecayBoostUntil: dateOrUndef('clutchDecayBoostUntil'),
    clutchActive: Boolean(get('clutchActive')),
    weatherTempC: numOrNull('weatherTempC'),
    weatherHumidity: numOrNull('weatherHumidity'),
    weatherCity: (get<string | null>('weatherCity') ?? null),
    weatherFetchedAt: row['weatherFetchedAt'] ? new Date(row['weatherFetchedAt'] as string).getTime() : null,
    language: ((get<string>('language') ?? 'en') as UserState['language']),
    intakeEvents: normalizeIntakeEvents(row['intakeEvents']),
    socialMode: normalizeSocialMode(row['socialMode']),
    // Server-fetched provider biometrics (e.g. WHOOP). Previously dropped as
    // "client-only"; the backend now persists them, so carry them through and
    // let the freshest-wins merge reconcile with any client-owned snapshots.
    biometrics: normalizeBiometrics(row['biometrics']),
  };
}

function normalizeIntakeEvents(raw: unknown): UserState['intakeEvents'] {
  if (!Array.isArray(raw)) return [];
  return raw.map((r) => {
    const e = r as Record<string, unknown>;
    return {
      id: String(e['id'] ?? `evt-${Math.random().toString(36).slice(2)}`),
      fluidType: (e['fluidType'] as FluidType) ?? 'water',
      ...(e['flavor'] != null ? { flavor: e['flavor'] as ProductFlavor } : {}),
      oz: Number(e['oz'] ?? 12),
      loggedAt: e['loggedAt'] ? new Date(e['loggedAt'] as string) : new Date(),
      baseImpact: Number(e['baseImpact'] ?? 0),
      capAdjusted: Number(e['capAdjusted'] ?? 0),
      immediate: Number(e['immediate'] ?? 0),
      delayed: Number(e['delayed'] ?? 0),
      delayedDurationMin: Number(e['delayedDurationMin'] ?? 25),
      heatGuardActiveAtLog: Boolean(e['heatGuardActiveAtLog']),
      scoreBeforeAtLog: Number(e['scoreBeforeAtLog'] ?? 0),
    };
  });
}

function normalizeSocialMode(raw: unknown): UserState['socialMode'] {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const drinks = Array.isArray(r['drinks']) ? r['drinks'] : [];
  return {
    active: Boolean(r['active']),
    startedAt: r['startedAt'] ? new Date(r['startedAt'] as string) : new Date(),
    drinks: drinks.map((d) => {
      const x = d as Record<string, unknown>;
      const abvRaw = x['abv'];
      const ozRaw = x['oz'];
      return {
        id: String(x['id'] ?? `drink-${Math.random().toString(36).slice(2)}`),
        type: (x['type'] as 'beer' | 'wine' | 'cocktail' | 'liquor' | 'hard_seltzer' | 'custom') ?? 'custom',
        loggedAt: x['loggedAt'] ? new Date(x['loggedAt'] as string) : new Date(),
        multiplier: Number(x['multiplier'] ?? 1.25),
        hydrated: x['hydrated'] == null ? null : Boolean(x['hydrated']),
        ...(abvRaw != null ? { abv: Number(abvRaw) } : {}),
        ...(ozRaw != null ? { oz: Number(ozRaw) } : {}),
      };
    }),
    lastHydrationPromptAt: r['lastHydrationPromptAt'] ? new Date(r['lastHydrationPromptAt'] as string) : undefined,
    endedAt: r['endedAt'] ? new Date(r['endedAt'] as string) : undefined,
    ...(r['sex'] === 'male' || r['sex'] === 'female' || r['sex'] === 'unspecified'
      ? { sex: r['sex'] as 'male' | 'female' | 'unspecified' }
      : {}),
    ...(typeof r['ateRecently'] === 'boolean' ? { ateRecently: r['ateRecently'] } : {}),
    // Chunk #4: Recovery preset round-trip. Strict allow-list — any
    // unknown value coming back from the server (or a stale persisted
    // row from an older client) collapses to null so we never inject
    // garbage into the environmental-stress floor calc downstream.
    ...(r['preset'] === 'travel' || r['preset'] === 'heat' || r['preset'] === 'hard_block'
      ? { preset: r['preset'] as 'travel' | 'heat' | 'hard_block' }
      : {}),
    // Chunk #5: Cruise Mode + Voyage Shield round-trip. ISO strings on
    // the wire → Date in client state. Invalid values are dropped so a
    // bad row never leaks into `isModifierActive`.
    ...(typeof r['cruiseUntil'] === 'string' && !Number.isNaN(Date.parse(r['cruiseUntil']))
      ? { cruiseUntil: new Date(r['cruiseUntil']) }
      : {}),
    ...(typeof r['voyageShieldUntil'] === 'string' && !Number.isNaN(Date.parse(r['voyageShieldUntil']))
      ? { voyageShieldUntil: new Date(r['voyageShieldUntil']) }
      : {}),
  };
}

// ─── Session integrity ───────────────────────────────────────────────────────
// A request that carried a member's token is answered for that member. If the
// session changes while the request is out (sign-out, another member signing
// in, or the same member signing out and back in), the answer is refused: it
// is not returned, not cached and not reported, whether it is a body, an error
// status or a network failure.
//
// A request sent with no token is not bound to a session and is delivered as
// before.
interface RequestSession { readonly epoch: number; readonly member: string | null }
const captureRequestSession = (): RequestSession => ({ epoch: getAuthSessionEpoch(), member: authenticatedOwner() });
function requestSessionChanged(session: RequestSession): boolean {
  if (getAuthSessionEpoch() !== session.epoch) return true;
  if (session.member === null) return false;
  // Only an affirmative answer counts. UNRESOLVED and UNVERIFIABLE do not say
  // the member left (a transport failure is not a sign-out).
  const now = getScopeState();
  return now.status === 'ANONYMOUS' || (now.status === 'AUTHENTICATED' && now.userId !== session.member);
}
const carriesToken = (headers: Record<string, string>) => Object.keys(headers).some((k) => k.toLowerCase() === 'authorization');

async function requestJson<T>(path: string, body?: unknown, expectedOwner?: string, verb?: 'DELETE'): Promise<T> {
  const owner = expectedOwner ?? offlineOwner();
  // Captured before the first await: this is the session the caller is in.
  const session = captureRequestSession();
  const controller = new AbortController();
  const timeout = airplaneBeta() ? setTimeout(() => controller.abort(), 10_000) : undefined;
  const method = verb ?? (body === undefined ? 'GET' : 'POST');
  const accountChanged = () => new Error(`${method} ${path} → 409 account changed`);
  try {
    const auth = await (airplaneBeta() ? Promise.race([
      getAuthHeaders(),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () => reject(new Error('Network request timed out')), { once: true });
      }),
    ]) : getAuthHeaders());
    // The session changed while the headers were being read. The token lookup
    // has already withheld the old token; without this the request would go
    // out with none, as nobody. It is not sent.
    if (getAuthSessionEpoch() !== session.epoch) throw accountChanged();
    if (owner && authenticatedOwner() !== owner) throw accountChanged();
    const bound = carriesToken(auth);
    const stale = () => bound && requestSessionChanged(session);
    let res: Response;
    try {
      res = await fetch(`${AFORCE_BASE}${path}`, {
        method,
        headers: body === undefined ? auth : { 'content-type': 'application/json', ...auth },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        ...(airplaneBeta() ? { signal: controller.signal } : {}),
      });
    } catch (err) {
      if (stale()) throw accountChanged();
      throw err;
    }
    if (stale()) throw accountChanged();
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status}`);
    let result: T;
    try {
      result = await res.json() as T;
    } catch (err) {
      if (stale()) throw accountChanged();
      throw err;
    }
    if (stale()) throw accountChanged();
    if (owner && authenticatedOwner() !== owner) throw accountChanged();
    return result;
  } finally { if (timeout) clearTimeout(timeout); }
}
async function postJson<T>(path: string, body: unknown, expectedOwner?: string): Promise<T> { return requestJson(path, body, expectedOwner); }
async function getJson<T>(path: string): Promise<T> { return requestJson(path); }

// ─── GET /home (compat shim over /state) ─────────────────────────────────────
export interface HomePayload {
  engineOutput: ScoreEngineOutput;
  userState: UserState;
  serverTime: string | null;
  /** Wave-3 PR10: true when the server was unreachable and this is the
   *  caller's own last state echoed back. serverTime is null in that case. */
  stale?: boolean;
  offlineRestored?: boolean;
}

// PR-2 production-seed honesty: the pre-first-fetch fallback state is the
// honest empty seed in production (demo builds keep the tuned demo day —
// their fetches 401 and echo this state back as their whole data story).
let lastKnownState: UserState = resolveInitialUserState();

/**
 * Read the server-side provider biometrics blob DIRECTLY (before the
 * client-owned merge). Used to pull a server-fetched provider snapshot (WHOOP,
 * written by the backend) into the client store right after connect/sync — so
 * the card reflects it immediately instead of waiting for the next full state
 * sync (and without the client-keys merge dropping a key the client hasn't
 * seeded yet). Returns undefined on any failure — never throws.
 */
export async function fetchServerBiometrics(): Promise<ProviderBiometrics | undefined> {
  try {
    const { userState: row } = await getJson<{ userState: Record<string, unknown> }>('/state');
    return normalizeBiometrics(row['biometrics']);
  } catch (err) {
    console.warn('[AForce] fetchServerBiometrics failed', err);
    return undefined;
  }
}

export async function fetchHome(userState: UserState): Promise<HomePayload> {
  const owner = offlineOwner();
  const restore = owner !== null && owner !== homeLoadedOwner;
  // Push any client-side mutations (clutchActive flag, appleHealth,
  // biometrics) forward by merging them onto whatever the server
  // returns. The server is the source of truth for everything else.
  try {
    const { userState: row, serverTime, clientPolicy } = await getJson<{
      userState: Record<string, unknown>;
      serverTime: string;
      /** Additive; absent when talking to a server that predates PR-1. */
      clientPolicy?: unknown;
    }>('/state');
    // Recorded from the response we already make. No new endpoint, no new
    // retry path, and an older server simply sends nothing — which stays
    // `unknown` and gates no one.
    recordClientPolicy(clientPolicy);
    const normalized = normalizeUserState(row);
    const merged: UserState = {
      ...normalized,
      // appleHealth is client-only (on-device HealthKit); preserve it so a
      // server round-trip never erases it.
      appleHealth: userState.appleHealth ?? normalized.appleHealth,
      // biometrics: the backend now persists server-fetched provider snapshots
      // (WHOOP) AND the client holds on-device / demo ones. Merge freshest-wins
      // so real server data flows in and can't freeze behind a stale local copy.
      biometrics: mergeBiometrics(normalized.biometrics, userState.biometrics),
    };
    await rememberOfflineHome(owner, merged);
    if (owner && offlineOwner() !== owner) throw new Error('GET /state → 409 account changed');
    homeLoadedOwner = owner;
    lastKnownState = merged;
    return { engineOutput: calculateScore(merged), userState: merged, serverTime };
  } catch (err) {
    // Wave-3 PR10: network down — keep the UI alive with the LAST state,
    // but say so. `stale: true` + a null serverTime replace the old
    // fabricated success envelope (which minted a fresh server clock for
    // a server that was never reached — no caller could tell truth from
    // fallback).
    console.warn('[AForce] fetchHome failed, falling back (stale)', err);
    const delivery = { serverTime: null, stale: true as const };
    if (restore && owner && offlineOwner() === owner && isOfflineError(err)) {
      try {
        const cached = await (await getOfflineRepository()).load(owner);
        const outbox = await import('./intakeOutbox');
        await outbox.hydrateIntakeOutbox();
        const items = outbox.getIntakeOutboxState().items;
        if ((cached || items.length) && offlineOwner() === owner) {
          const base = cached ? normalizeUserState(cached.state) : resolveInitialUserState();
          const restored = projectOfflineHome(base, cached?.savedAt ?? Date.now(), items);
          homeLoadedOwner = owner;
          return { userState: restored, engineOutput: calculateScore(restored), ...delivery, offlineRestored: true };
        }
      } catch { /* Keep the stale, empty state if local storage is unavailable. */ }
    }

    return {
      engineOutput: calculateScore(userState),
      userState,
      ...delivery,
    };
  }
}

// ─── POST /intake ────────────────────────────────────────────────────────────
export interface IntakeLogPayload {
  fluidType: FluidType;
  ozAmount?: number;
  /** Optional flavor — required for AForce flavored bonuses. */
  flavor?: ProductFlavor;
  /**
   * Which surface created this intake. Record-only provenance: it never affects
   * scoring, dedupe or persistence, and exists so a duplicate can be attributed
   * to a surface from data instead of a code audit.
   */
  entrySource?: IntakeSource;
}
export interface IntakeLogResponse {
  log: IntakeLog;
  newUserState: UserState;
  engineOutput: ScoreEngineOutput;
}

/** A stored drink with no approved HydroState rule. It cannot change state or score. */
export interface RecordedDrink {
  id: number;
  categoryId: string;
  displayName: string;
  ozAmount: number;
  recordedAt: string;
}

const drinkEventIds = createDrinkEventIdRegistry();

/**
 * Save a drink to the member's log. Safe to call again after a failure: the
 * same drink keeps the same event id until the server answers, and the server
 * stores an id once (RA-N5; see `drinkLogIdempotency.ts`).
 */
export async function postRecordedDrink(input: {
  categoryId: string;
  displayName: string;
  ozAmount: number;
  entrySource: 'home' | 'hydration' | 'scan' | 'manual';
}): Promise<RecordedDrink> {
  // SS-26: every caller passes through here, so an age-restricted drink
  // cannot be sent from a build that may not offer one, whatever screen asked.
  assertDrinkCategoryLoggable(input.categoryId);
  const fingerprint = drinkFingerprint(input);
  const clientEventId = drinkEventIds.idFor(fingerprint);
  try {
    const response = await postJson<{ drink: RecordedDrink }>('/drinks', { ...input, clientEventId });
    drinkEventIds.settle(fingerprint);
    return response.drink;
  } catch (err) {
    // Refused outright: the same bytes will never be accepted, so let go of
    // the id. Anything else leaves the outcome unknown and the id is kept, so
    // the member's "try again" cannot save the drink a second time.
    if (isDefinitiveRejection(err)) drinkEventIds.settle(fingerprint);
    throw err;
  }
}

/**
 * Take one saved drink back out of the member's log: the Undo for a drink
 * that is not water. True when the server confirms it is gone, including when
 * an earlier try already removed it. It changes no state and no score.
 */
export async function removeRecordedDrink(id: number): Promise<boolean> {
  if (!Number.isInteger(id) || id <= 0) return false;
  await requestJson<unknown>(`/drinks/${id}`, undefined, undefined, 'DELETE');
  return true;
}

/** Read only the private drink log. These records never become HydroState input. */
export async function getRecordedDrinks(limit = 10): Promise<RecordedDrink[]> {
  const response = await getJson<{ drinks: RecordedDrink[] }>(`/drinks?limit=${Math.max(1, Math.min(100, Math.floor(limit)))}`);
  return response.drinks;
}

/**
 * The frozen result of `prepareIntake` — everything needed to EITHER send the
 * intake now OR durably queue it for offline replay. Captured once so the same
 * bytes (and the same frozen `scoreBefore`/`scoreAfter`) are used on both paths.
 * `outbox` is the wire-replayable payload; `optimisticUserState` is the local
 * projection used to keep the UI coherent before the server confirms.
 */
export interface PreparedIntakeBundle {
  outbox: PreparedIntake;
  /** Client-shape event (Date `loggedAt`) for building the optimistic log/history. */
  event: IntakeEvent;
  fluidType: FluidType;
  ozAmount: number;
  scoreBefore: number;
  scoreAfter: number;
  optimisticUserState: UserState;
}

/**
 * Pure-ish, network-free preparation of one intake: computes the per-event
 * hydration impact, builds the event, the optimistic post-intake state, and the
 * frozen scoreBefore/scoreAfter — and mints an explicit `clientEventId`
 * idempotency key (distinct from `event.id`). No I/O, so it is safe to call and
 * then queue if the device is offline. Score-Protection: the frozen scores are
 * derived from the user's completed action right here; later replay carries them
 * verbatim and never recomputes.
 */
export function prepareIntake(
  userState: UserState,
  body: IntakeLogPayload,
  /** The idempotency key to send. Omitted: a new one is made for this call. */
  heldClientEventId?: string,
): PreparedIntakeBundle {
  const product = PRODUCTS[body.fluidType];
  const ozAmount = body.ozAmount ?? product.ozPerServing;
  const flavor = body.flavor ?? product.flavor;
  const now = new Date();
  // Pre-compute the per-event hydration impact so the score moves
  // immediately and the event is reproducible server-side.
  const beforeOutput = calculateScore(userState);
  const scoreBefore = beforeOutput.score;
  // Heat Guard active proxy: use the same heatLoad threshold that
  // already drives the engine's heat-context penalty (>= 6). This
  // avoids a second evaluateHeatRisk pass on every intake while still
  // matching the user-visible "Heat Guard ON" surface.
  const heatGuardActive = (userState.heatLoad ?? 0) >= 6;
  const impact = computeEventImpact(
    body.fluidType,
    flavor,
    ozAmount,
    userState.intakeEvents ?? [],
    now,
    { heatGuardActive, scoreBefore },
  );
  const event: IntakeEvent = {
    id: `evt-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    fluidType: body.fluidType,
    ...(flavor ? { flavor } : {}),
    oz: ozAmount,
    loggedAt: now,
    baseImpact: impact.baseImpact,
    capAdjusted: impact.capAdjusted,
    immediate: impact.immediate,
    delayed: impact.delayed,
    delayedDurationMin: impact.delayedDurationMin,
    heatGuardActiveAtLog: heatGuardActive,
    scoreBeforeAtLog: scoreBefore,
  };
  // Compute the optimistic post-intake state so we can report scoreAfter
  // truthfully without a second round trip.
  const optimistic: UserState = {
    ...userState,
    unitsConsumedToday: userState.unitsConsumedToday + 1,
    ozConsumedToday: userState.ozConsumedToday + ozAmount,
    aforceUnitsToday: userState.aforceUnitsToday + (body.fluidType.startsWith('aforce_') ? 1 : 0),
    lastIntakeTime: now,
    lastIntakeType: body.fluidType,
    intakeEvents: [...(userState.intakeEvents ?? []), event],
  };
  const scoreAfter = calculateScore(optimistic).score;
  // Serialize the event for the wire (Date -> ISO).
  const eventWire: IntakeEventWire = { ...event, loggedAt: event.loggedAt.toISOString() };
  // Explicit idempotency key for the server's NULLS-DISTINCT unique index,
  // distinct from event.id so the dedupe contract is independent of payload id.
  const clientEventId =
    heldClientEventId ?? `cid-${now.getTime()}-${Math.random().toString(36).slice(2, 10)}`;
  return {
    outbox: {
      clientEventId,
      fluidType: body.fluidType,
      ozAmount,
      scoreBefore,
      scoreAfter,
      event: eventWire,
      // Frozen with the payload so a replay reports the ORIGINATING surface.
      ...(body.entrySource ? { entrySource: body.entrySource } : {}),
    },
    event,
    fluidType: body.fluidType,
    ozAmount,
    scoreBefore,
    scoreAfter,
    optimisticUserState: optimistic,
  };
}

/**
 * Send a prepared intake to the server and normalize the response into the same
 * `IntakeLogResponse` shape `postIntakeLog` always returned.
 *
 * `withClientEventId` controls whether the idempotency key rides on the wire:
 * the legacy/online `postIntakeLog` path leaves it OFF so the request body is
 * byte-identical to before (the server's NULLS-DISTINCT index never dedupes a
 * keyless write); the offline-outbox replay path turns it ON so a retried send
 * is deduped server-side and can never double-apply.
 */
export async function sendPreparedIntake(
  prepared: PreparedIntakeBundle,
  preserve: Pick<UserState, 'appleHealth' | 'biometrics'>,
  opts: { withClientEventId?: boolean } = {},
): Promise<IntakeLogResponse> {
  const owner = offlineOwner();
  const { outbox } = prepared;
  const resp = await postJson<{ userState: Record<string, unknown>; log: { id: number; loggedAt: string } }>(
    '/intake',
    {
      fluidType: prepared.fluidType,
      ozAmount: prepared.ozAmount,
      scoreBefore: prepared.scoreBefore,
      scoreAfter: prepared.scoreAfter,
      event: outbox.event,
      ...(outbox.entrySource ? { entrySource: outbox.entrySource } : {}),
      ...(opts.withClientEventId ? { clientEventId: outbox.clientEventId } : {}),
    },
  );
  const normalized = normalizeUserState(resp.userState);
  const newUserState: UserState = {
    ...normalized,
    appleHealth: preserve.appleHealth ?? normalized.appleHealth,
    biometrics: mergeBiometrics(normalized.biometrics, preserve.biometrics),
  };
  await rememberOfflineHome(owner, newUserState);
  if (owner && offlineOwner() !== owner) throw new Error('POST /state → 409 account changed');
  lastKnownState = newUserState;
  const log: IntakeLog = {
    id: `intake-${resp.log.id}`,
    fluidType: prepared.fluidType,
    ozAmount: prepared.ozAmount,
    loggedAt: new Date(resp.log.loggedAt),
    scoreBefore: prepared.scoreBefore,
    scoreAfter: prepared.scoreAfter,
  };
  return { log, newUserState, engineOutput: calculateScore(newUserState) };
}

/**
 * Replay a previously-queued (offline) intake. Fires the SAME frozen wire
 * payload — including its `clientEventId` — so the server applies it exactly
 * once: a duplicate replay (already-landed key) returns the current state
 * untouched, and a stale event (>24h) is persisted as a historical log without
 * inflating today's counters. We deliberately ignore the response body here —
 * the caller reconciles to authoritative server truth via `fetchHome` only once
 * the queue is fully drained, so there is no optimistic/server double-apply.
 */
export async function replayPreparedIntake(prepared: PreparedIntake, expectedOwner?: string): Promise<void> {
  if (expectedOwner) {
    const scope = getScopeState();
    if (scope.status !== 'AUTHENTICATED' || scope.userId !== expectedOwner) throw new Error('POST /intake → 409 account changed');
  }
  await postJson<{ userState: Record<string, unknown>; log: { id: number; loggedAt: string } }>(
    '/intake',
    {
      fluidType: prepared.fluidType,
      ozAmount: prepared.ozAmount,
      scoreBefore: prepared.scoreBefore,
      scoreAfter: prepared.scoreAfter,
      event: prepared.event,
      // The originating surface, not "offline_replay": provenance must survive
      // queueing, or the timeline loses the surface exactly when it matters.
      ...(prepared.entrySource ? { entrySource: prepared.entrySource } : {}),
      clientEventId: prepared.clientEventId,
    },
    expectedOwner,
  );
}

/**
 * True when a failed send means we never reached the server (offline / DNS /
 * timeout / auth-token fetch failure) and the intake is therefore safe to queue
 * for replay. A real server RESPONSE — even an error status — is NOT offline:
 * `postJson` encodes those as `POST <path> → <status>`, so anything carrying a
 * 3-digit status is treated as a genuine rejection and must surface as a
 * failure (never optimistically "succeeded").
 */
export function isOfflineError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return !/→\s*\d{3}\b/.test(msg);
}

/**
 * One id per water or AFORCE log while its outcome is unknown, the same rule
 * `postRecordedDrink` follows (RA-N5). Before this, every attempt made a new
 * key, so when the server saved a log but its reply was lost, the member saw a
 * failure, tried again, and the same drink was counted twice.
 */
const intakeEventIds = createDrinkEventIdRegistry({ prefix: 'cid' });

export async function postIntakeLog(
  userState: UserState,
  body: IntakeLogPayload,
): Promise<IntakeLogResponse> {
  const product = PRODUCTS[body.fluidType];
  const fingerprint = intakeFingerprint({
    fluidType: body.fluidType,
    ozAmount: body.ozAmount ?? product.ozPerServing,
    flavor: body.flavor ?? product.flavor,
    entrySource: body.entrySource,
  });
  const prepared = prepareIntake(userState, body, intakeEventIds.idFor(fingerprint));
  // RC-L12 (§10): the online path sends the idempotency key, and the server
  // stores a key once per member ((userId, clientEventId) unique index). A
  // repeat is answered with the row saved the first time and the state as it
  // stands; nothing is counted again.
  try {
    const response = await sendPreparedIntake(
      prepared,
      {
        ...(userState.appleHealth ? { appleHealth: userState.appleHealth } : {}),
        ...(userState.biometrics ? { biometrics: userState.biometrics } : {}),
      },
      { withClientEventId: true },
    );
    intakeEventIds.settle(fingerprint);
    return response;
  } catch (err) {
    // Refused outright: the next attempt is a new action. Anything else (no
    // reply, a timeout, a 5xx) leaves the outcome unknown, so the key is kept
    // and the member's "try again" cannot count the drink a second time.
    if (isDefinitiveRejection(err)) intakeEventIds.settle(fingerprint);
    throw err;
  }
}

// ─── POST /signals ───────────────────────────────────────────────────────────
async function postAndRecompute(
  path: string,
  body: unknown,
  preserve: Pick<UserState, 'appleHealth' | 'biometrics'>,
): Promise<{ newUserState: UserState; engineOutput: ScoreEngineOutput }> {
  const owner = offlineOwner();
  const resp = await postJson<{ userState: Record<string, unknown> }>(path, body);
  const normalized = normalizeUserState(resp.userState);
  // appleHealth + biometrics are client-only (sourced from HealthKit
  // on-device + provider OAuth, never persisted server-side yet).
  // Server-owned fields (including clutchActive after the T6 swap) flow
  // through unchanged so multi-device & WS pushes stay consistent.
  const newUserState: UserState = {
    ...normalized,
    appleHealth: preserve.appleHealth ?? normalized.appleHealth,
    biometrics: mergeBiometrics(normalized.biometrics, preserve.biometrics),
  };
  await rememberOfflineHome(owner, newUserState);
  if (owner && offlineOwner() !== owner) throw new Error('POST /state → 409 account changed');
  lastKnownState = newUserState;
  return { newUserState, engineOutput: calculateScore(newUserState) };
}

/**
 * RP-6 (ruling R4): undo a mistaken intake through the server's APPEND-ONLY
 * correction endpoint (§10 RC-L12 — the original row is never mutated or
 * deleted; the server reverses today's counters floor-0 under a per-user
 * lock, so a double-tapped Undo can never reverse twice). The client does no
 * reversal arithmetic of its own: server truth comes back and the engine
 * recomputes, exactly like every other server-state write.
 */
export function postIntakeCorrection(
  userState: UserState,
  intakeLogId: number,
  reason: 'mistake' | 'spill' | 'wrong_product' | 'duplicate',
) {
  return postAndRecompute('/intake/correction', { intakeLogId, reason }, userState);
}

export function postSignalsUpdate(userState: UserState, symptoms: string[]) {
  return postAndRecompute('/signals', { symptoms }, userState);
}
export function postUrineSignalUpdate(userState: UserState, urineSignal: number) {
  return postAndRecompute('/urine', { urineSignal }, userState);
}
export function postEnergyStateUpdate(userState: UserState, energyState: UserState['energyState']) {
  return postAndRecompute('/energy', { energyState }, userState);
}
export function postCheckin(userState: UserState) {
  return postAndRecompute('/checkin', {}, userState);
}
export function postClutchFlag(userState: UserState, clutchActive: boolean) {
  return postAndRecompute('/flags', { clutchActive }, userState);
}
/**
 * Persist the user's chosen UI language. Server stores it on the
 * userState row so a fresh device reload picks up the right locale
 * before i18n auto-detects from `expo-localization`.
 */
export function postLanguage(userState: UserState, language: UserState['language']) {
  return postAndRecompute('/language', { language }, userState);
}
export function postSocialActivate(
  userState: UserState,
  preset?: 'travel' | 'heat' | 'hard_block' | null,
) {
  return postAndRecompute('/social/activate', preset ? { preset } : {}, userState);
}
export function postSocialDrink(
  userState: UserState,
  type: 'beer' | 'wine' | 'cocktail' | 'liquor' | 'hard_seltzer' | 'custom',
  opts: { abv?: number; oz?: number } = {},
) {
  // SS-26: every Social drink is an alcohol entry.
  assertSocialDrinkLoggable();
  return postAndRecompute('/social/drink', { type, ...opts }, userState);
}
export function postSocialHydrate(userState: UserState, confirmed: boolean) {
  return postAndRecompute('/social/hydrate', { confirmed }, userState);
}
export function postSocialDeactivate(userState: UserState) {
  return postAndRecompute('/social/deactivate', {}, userState);
}
/** Chunk #5: engage Cruise Mode — extends recovery window 8h → 24h. */
export function postSocialCruise(userState: UserState) {
  return postAndRecompute('/social/cruise', {}, userState);
}
/** Chunk #5: engage Voyage Shield — floors Recovery score at 60 for 12h. */
export function postSocialShield(userState: UserState) {
  return postAndRecompute('/social/shield', {}, userState);
}
export function postSocialContext(
  userState: UserState,
  ctx: { sex?: 'male' | 'female' | 'unspecified'; ateRecently?: boolean },
) {
  return postAndRecompute('/social/context', ctx, userState);
}
export function postConfirmCommand(userState: UserState, followed: boolean) {
  // inClutch is read from the server state by the route, but we send
  // the client's view as a hint so the server can short-circuit if the
  // flag flipped between requests.
  const inClutch = !!userState.clutchActive;
  return postAndRecompute('/confirm', { followed, inClutch }, userState);
}

export function fetchPulseConfig(userState: UserState): Promise<PulseConfig> {
  return Promise.resolve(calculateScore(userState).pulseConfig);
}

// ─── Weather refresh (server-side OpenWeather) ────────────────────────────────
export async function refreshWeather(
  userState: UserState,
  lat: number,
  lon: number,
): Promise<{ newUserState: UserState; engineOutput: ScoreEngineOutput }> {
  const owner = offlineOwner();
  try {
    const resp = await getJson<{ userState: Record<string, unknown> }>(
      `/weather?lat=${lat}&lon=${lon}`,
    );
    const normalized = normalizeUserState(resp.userState);
    const newUserState: UserState = {
      ...normalized,
      appleHealth: userState.appleHealth ?? normalized.appleHealth,
      ...(userState.biometrics ? { biometrics: userState.biometrics } : {}),
    };
    await rememberOfflineHome(owner, newUserState);
    lastKnownState = newUserState;
    return { newUserState, engineOutput: calculateScore(newUserState) };
  } catch (err) {
    console.warn('[AForce] refreshWeather failed', err);
    return { newUserState: userState, engineOutput: calculateScore(userState) };
  }
}

// ─── Live updates over WebSocket ─────────────────────────────────────────────
/**
 * Subscribe to live state pushes from the api-server. Returns an
 * unsubscribe function. The callback receives a freshly normalized
 * UserState; transient client-only fields (clutchActive, appleHealth)
 * are merged from `getOverlay` so flag flips and Apple Health snapshots
 * survive a server push.
 */
export function subscribeToStateUpdates(
  onState: (state: UserState) => void,
  getOverlay: () => Pick<UserState, 'appleHealth' | 'biometrics'>,
): () => void {
  const owner = offlineOwner();
  const wsBase = AFORCE_BASE.replace(/^http/, 'ws');

  let ws: WebSocket | null = null;
  let closed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;

  const connect = async () => {
    if (closed) return;
    // Refresh the Clerk token on every (re)connect so a long-lived
    // session doesn't drift past the JWT expiry between reconnects.
    const session = captureRequestSession();
    const token = await getAuthToken();
    // Unsubscribed while the token was being read: open nothing. A socket
    // opened here would never be closed.
    if (closed) return;
    // The session changed meanwhile: start over under the current one.
    if (getAuthSessionEpoch() !== session.epoch) { schedule(); return; }
    const stale = () => token !== null && requestSessionChanged(session);
    const url = token
      ? `${wsBase}/ws?token=${encodeURIComponent(token)}`
      : `${wsBase}/ws?user=default`;
    try {
      ws = new WebSocket(url);
    } catch {
      // The exception is not logged: a constructor error can quote the URL,
      // and the URL carries the session token.
      console.warn('[AForce] ws construct failed');
      schedule();
      return;
    }
    ws.onopen = () => { attempt = 0; };
    ws.onmessage = (evt) => {
      // A socket opened with one member's token keeps pushing that member's
      // state. Once the session has changed, drop the push and the socket.
      if (closed || stale()) {
        try { ws?.close(); } catch { /* ignore */ }
        return;
      }
      try {
        const msg = JSON.parse(typeof evt.data === 'string' ? evt.data : '{}');
        if (msg.type === 'state' && msg.userState) {
          const overlay = getOverlay();
          const normalized = normalizeUserState(msg.userState);
          const next: UserState = {
            ...normalized,
            // appleHealth + biometrics are purely client-side (HealthKit
            // on-device + provider OAuth snapshots). Everything else
            // (including clutchActive) is server-owned.
            appleHealth: overlay.appleHealth ?? normalized.appleHealth,
            ...(overlay.biometrics ? { biometrics: overlay.biometrics } : {}),
          };
          void rememberOfflineHome(owner, next);
          lastKnownState = next;
          onState(next);
        }
      } catch (err) {
        console.warn('[AForce] ws message parse failed', err);
      }
    };
    ws.onerror = () => { /* swallow — onclose handles reconnect */ };
    ws.onclose = () => {
      ws = null;
      schedule();
    };
  };

  const schedule = () => {
    if (closed) return;
    if (reconnectTimer) return;
    // Exponential backoff capped at 15s.
    const delay = Math.min(15000, 500 * 2 ** attempt);
    attempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws) {
      try { ws.close(); } catch { /* ignore */ }
    }
  };
}

export function getLastKnownState(): UserState {
  return lastKnownState;
}

// ─── Hydration Journal ───────────────────────────────────────────────────────
/**
 * Persist a single score snapshot. Called from the store's snapshot
 * writer effect — debounced to ~5 min (or on band change) so we don't
 * flood the table. Errors are swallowed by the caller.
 */
export interface JournalSnapshotPayload {
  score: number;
  /**
   * Per-factor score deltas at write time ({id: delta} plus `raw`/`clamped`).
   * Deltas only — never labels or weights. Optional so older callers and
   * pre-instrumentation replays stay wire-compatible.
   */
  factorDeltas?: Record<string, number>;
  level: PerformanceLevel;
  ozConsumedToday: number;
  aforceUnitsToday: number;
  unitsConsumedToday: number;
  sodiumDeliveredMg: number;
  sodiumLostMg: number;
  deficitPct: number;
  clutchActive: boolean;
  socialActive: boolean;
  autopilotActive: boolean;
  reason: string;
  /** Recovery Layer — only sent when `spec_recovery` is on. */
  recoveryScore?: number;
  pressureScore?: number;
  recoveryTrend?: 'rising' | 'stable' | 'declining';
  recoveryFingerprint?: string;
  recoveryStory?: string;
}

export async function postJournalSnapshot(payload: JournalSnapshotPayload): Promise<void> {
  await postJson<{ snapshot: unknown }>('/journal/snapshot', payload);
}

export async function fetchJournalTimeline(days: number): Promise<JournalTimelineEntry[]> {
  const resp = await getJson<{ entries: JournalTimelineEntry[] }>(`/journal/timeline?days=${days}`);
  return resp.entries ?? [];
}

/**
 * The member's per-day rollups for a window.
 *
 * THE ARRAY IS DENSE: one row per calendar day of the member's EFFECTIVE
 * window (the requested range, floored at their HydroState history start).
 * `rollups.length` is therefore the WIDTH OF THE WINDOW, never a count of
 * measurements — a day HydroState did not observe is present and carries
 * `snapshotsCount: 0` with sentinel zeros in every score field.
 *
 * Consumers must ask `observedRows` / `observedCount` / `hasHydroStateObservation`
 * (utils/scoring/boundarySeries.ts) before reading any score-derived field.
 */
/**
 * THE DENSE CAPABILITY IS REQUESTED EXPLICITLY.
 *
 * `?dense=1` asks for one row per calendar day of the member's eligible
 * window; without it the server returns the legacy sparse array. Every
 * consumer of this function reads the result through the observation seam in
 * `utils/scoring/boundarySeries.ts`, so this client is a dense client and says
 * so, rather than letting the server guess from a version string or from when
 * it happened to be deployed.
 *
 * Dropping `dense=1` here does not fail loudly — it silently returns the
 * sparse array to consumers that now assume one row per day, which is why
 * `realApi.journalRollups.test.ts` executes this function against a stubbed
 * fetch and asserts the query string.
 */
export async function fetchJournalRollups(days: number): Promise<JournalRollup[]> {
  const resp = await getJson<{ rollups: JournalRollup[]; dense?: boolean }>(
    `/journal/rollups?days=${days}&dense=1`,
  );
  // VERIFY WHAT WE GOT, DO NOT TRUST WHAT WE ASKED FOR.
  //
  // An api-server that predates the dense capability ignores `?dense=1` and
  // answers 200 with the sparse array — and so does a rollback. The rows are
  // well-formed and nothing errors; only the ASSUMPTION about them is wrong.
  // Every consumer downstream reads this array as one row per calendar day,
  // so a silent sparse response makes OBSERVED days masquerade as the ELIGIBLE
  // window: the coverage chip flips `partial` → `rich`, the streak verdict
  // flips `coverage_incomplete` → `eligible`, and the share sheet publishes a
  // streak the dense wire withholds.
  //
  // Failing here is the honest outcome and the one every caller already
  // handles: each treats a rejection as "unavailable" rather than as "no
  // data" (PerformanceSignalV3 deliberately leaves `rollups` null so a failed
  // read can never be mistaken for an empty week). A wrong number the member
  // might post publicly is worse than a surface that says it cannot answer.
  if (resp.dense !== true) {
    throw new Error(
      'journal/rollups: dense contract requested but not served — server predates the capability',
    );
  }
  return resp.rollups ?? [];
}


// ─── Sweat-sensor import ─────────────────────────────────────────────────────
import type { SensorRow, SensorSource } from './sensorImportService';
import type { AchievementCode, AchievementUnlockState } from './achievementsCatalog';

export interface SensorImportPayload {
  source: SensorSource;
  rows: SensorRow[];
}
export interface SensorImportResponse {
  imported: number;
  source: SensorSource;
  reason: string;
}

export async function postSensorImport(payload: SensorImportPayload): Promise<SensorImportResponse> {
  return postJson<SensorImportResponse>('/sensors/import', payload);
}

// ─── POST /health-records/import (G2 canonical ingest) ───────────────────────
export interface HealthRecordsImportResponse {
  received: number;
  upserted: number;
}
/**
 * Upload one batch of CanonicalHealthRecords to the G2 ingest door. The wire
 * shape deliberately matches the server's zod contract: userId and
 * deduplicationKey are NOT sent — the server stamps identity from auth and
 * recomputes the key. Callers chunk batches well under the 64kb body limit.
 */
export async function postHealthRecordsImport(
  records: readonly Record<string, unknown>[],
): Promise<HealthRecordsImportResponse> {
  return postJson<HealthRecordsImportResponse>('/health-records/import', { records });
}

// ─── Achievements ────────────────────────────────────────────────────────────
export interface AchievementsResponse { unlocks: AchievementUnlockState[] }

export async function fetchAchievements(): Promise<AchievementsResponse> {
  return getJson<AchievementsResponse>('/achievements');
}

export interface UnlockResponse {
  code: AchievementCode;
  unlocked: true;
  newlyUnlocked: boolean;
}

export async function unlockAchievement(code: AchievementCode): Promise<UnlockResponse> {
  return postJson<UnlockResponse>('/achievements/unlock', { code });
}
