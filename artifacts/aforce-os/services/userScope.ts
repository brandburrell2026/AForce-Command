/**
 * userScope — the ONE authority for "who is this device acting as right now",
 * and the namespace that answer implies for durable personal data.
 *
 * ── WHY THIS WAS REWRITTEN ─────────────────────────────────────────────────
 *
 * The previous shape exported `getUserScopeSuffix(): string | null`, and
 * `scopedStorage` turned that `null` into the BARE GLOBAL key. Three unrelated
 * conditions collapsed into that one `null`:
 *
 *   1. the isolation flag is off,
 *   2. Clerk affirmed the member is signed out,
 *   3. Clerk has not answered yet.
 *
 * (3) is the dangerous one: it is the state in which the app does not know who
 * is asking, and it resolved to the namespace SHARED BY EVERY MEMBER on the
 * device. A nullable string cannot express the difference, so no amount of
 * caller discipline could fix it — hence a state machine, not a nullable.
 *
 * ── THE FOUR STATES ────────────────────────────────────────────────────────
 *
 *   UNRESOLVED              Clerk has not answered. No namespace can be
 *                           computed. Durable work WAITS.
 *   AUTHENTICATED(userId)   Clerk affirmed this member. Namespace = userId.
 *   ANONYMOUS               Clerk AFFIRMATIVELY answered "signed out"
 *                           (isLoaded === true && isSignedIn === false).
 *                           No account-scoped namespace exists.
 *   UNVERIFIABLE(reason)    We cannot establish identity. No namespace.
 *                           Durable work FAILS, definitely and immediately.
 *
 * ANONYMOUS is reachable ONLY from an affirmative signed-out answer by the
 * authentication authority. A timeout, a transport error, a `getToken()`
 * rejection, or a 401 from our own API is NOT evidence that a person is
 * anonymous — those produce UNVERIFIABLE. This is the founder's binding
 * ruling: "UNRESOLVED is not ANONYMOUS."
 *
 * ── WHY THE WATCHDOG DOES NOT INVENT AN IDENTITY ───────────────────────────
 *
 * A design where durable reads await an unresolved promise forever does not
 * terminate. A design where a timeout resolves to ANONYMOUS terminates by
 * MANUFACTURING an identity. Neither is acceptable, so the watchdog exits
 * UNRESOLVED to UNVERIFIABLE:
 *
 *   The watchdog never decides WHO the member is. It decides THAT WE DO NOT
 *   KNOW. A timeout produces a failure state, never an identity state.
 *
 * Termination then follows by exhaustion, because namespace resolution is a
 * TOTAL function from state to outcome and only UNRESOLVED defers:
 *
 *   AUTHENTICATED → proceeds        ANONYMOUS    → definite empty / dropped
 *   UNVERIFIABLE  → definite reject UNRESOLVED   → waits, bounded by the
 *                                                  watchdog, then UNVERIFIABLE
 *
 * so every durable operation settles within `watchdog + one storage round
 * trip`, in every state, with no identity invented. UNVERIFIABLE is NOT
 * terminal: if Clerk later answers, the machine leaves it. The machine never
 * returns to UNRESOLVED on its own — once the authority has spoken, its last
 * answer stands until the authority itself changes it. The single exception is
 * an explicit member-initiated retry (`retryScopeResolution`), which re-arms
 * the watchdog; termination still holds, because each retry is bounded and
 * each one requires a fresh deliberate tap.
 *
 * ── PHASE 1 IS SYNCHRONOUS. THIS IS LOAD-BEARING. ──────────────────────────
 *
 * On a transition the generation bump, the state assignment and the listener
 * notification all happen in ONE synchronous block, before any `await`. Every
 * store's RAM is therefore invalidated in the same tick the scope changes, so
 * no code can ever observe "scope is B" while a store still holds A's data.
 *
 * An earlier draft of this repair proposed awaiting the cleanup side effects
 * between the state change and the notification. That would have converted a
 * zero-width window into a hundreds-of-milliseconds one (the notification
 * cleanup performs an OS round trip), during which any mutator would have read
 * A's RAM and written it under B's key WITH THE GENERATION GUARD APPROVING,
 * because both the capture and the check would sit on B's side of the
 * boundary. Phase 2 exists, but it must never gate the read/write path.
 *
 * ── SCOPE OF THIS CHANGE (PR A) ────────────────────────────────────────────
 *
 * Flag OFF is byte-identical to before: `isolationEnabled` false means every
 * key resolves to `legacy-global`, exactly as today, and NO generation bump or
 * listener notification ever fires. The legacy migration is untouched here —
 * it is deleted in the cutover, not in this PR. No data moves in PR A.
 *
 * ── BETA SPRINT 001 — THE LEGACY NAMESPACE HAS ONE OWNER ───────────────────
 *
 * The paragraph above held only for a handset that one member ever uses. With
 * the flag off, A → sign out → B handed B every record A had saved on the
 * device, and nothing told any store that the person had changed.
 *
 * So the pre-isolation namespace is now BOUND to one member: the first member
 * to authenticate on the handset once the binding has been read. That member
 * keeps the bare keys, byte for byte — nothing is copied, renamed or deleted.
 * Any OTHER member gets their own `${base}:${userId}` keys (the same shape the
 * isolation cutover uses), and a signed-out handset that already has an owner
 * reads empty and drops writes, exactly as it does with the flag on.
 *
 * This is NOT the isolation cutover and does not enable it. It moves no data
 * and it attributes nothing that is not already being served: the owner is the
 * person who was already reading those keys. See `resolveLegacyNamespace`.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Evidence that this handset still contains records from the pre-isolation
 * global namespace. It deliberately contains no member identifier: legacy
 * bytes cannot be reliably attributed to the next person who signs in.
 */
export const LEGACY_DATA_QUARANTINED_KEY = 'aforce.namespaceMigration.quarantined';

/**
 * Which member the pre-isolation (bare-key) namespace on this handset belongs
 * to while the isolation flag is off. Device-global on purpose: it is a fact
 * about the handset, read before anyone is known. Written once, never moved.
 */
export const LEGACY_NAMESPACE_OWNER_KEY = 'aforce.identity.legacyNamespaceOwner';

/**
 * Legacy GLOBAL AsyncStorage keys from the pre-isolation namespace — the
 * QUARANTINE manifest read by `migrateLegacyGlobals`. Since #987 nothing in
 * this list is copied into a member namespace or deleted: if any of them is
 * present the device is marked (`LEGACY_DATA_QUARANTINED_KEY`) and the bytes
 * stay where they are, unattributed. (secureKV keys are handled by
 * scopedSecureKV itself, which likewise never reads through the legacy
 * global key.)
 */
export const MIGRATED_GLOBAL_KEYS: readonly string[] = [
  // Tier 1 — intelligence (device-only)
  '@aforce/command-ledger',
  '@aforce/performance-memory-capture',
  '@aforce/performance-statements',
  '@aforce/hydroscan-history',
  '@aforce/voice-checkin',
  '@aforce/intent-capture',
  'aforce.location.anchor.v2',
  // Tier 2 — Moments family + third-party contact data
  '@aforce/moments',
  '@aforce/momentFeedback',
  '@aforce/momentPrepared',
  '@aforce/momentNotifyPrefs',
  '@aforce/calendarPrefs',
  '@aforce/recoveryCircle',
  // Tier 3 — server-authoritative caches (safe to re-fetch)
  'aforce.subscription',
  // Wave-3 PR12 — analytics identity + per-person telemetry state
  '@aforce/analytics-id',
  '@aforce/analytics-outbox',
  '@aforce/analytics',
  '@aforce/analytics-first-win',
  '@aforce/analytics-session-day',
  '@aforce/analytics-territory-day',
  '@aforce/analytics-perf-age-day',
  '@aforce/first-command-at',
  '@aforce/day7-offer-emitted',
  '@aforce/subscription-emitted',
  'aforce.notificationSettings',
  // Consent is in the manifest as QUARANTINE evidence only (DR-016,
  // 2026-09-23): the legacy {granted, version, updatedAt} record is retained
  // in place, never copied to a member namespace, never attributed to a
  // member, and never read as that member's consent or as that member's
  // answer to the prompt. Operative consent is the server's (S1-3 / #955);
  // only a member's OWN scoped record is read, and only for prompt
  // suppression.
  '@aforce/analytics-consent',
  // Tier 4 — personal mode/session state
  '@aforce/sleepMode/targetTimeHHMM',
  '@aforce/sleepMode/sevenNightAvg',
  '@aforce/sleepMode/lastFoldedDay',
  '@aforce/cruiseMode/selfLog',
  '@aforce/socialV2/lastSession',
  'aforce_night_out_command_timer_v1',
];

/*
 * There is deliberately no "retain a global copy" exception set any more.
 * The Wave-3 PR12 copy-and-retain rule (commit 71c46b5c, 2026-08-12) — copy
 * the legacy consent record to the claiming member, keep the original as
 * evidence — was replaced by quarantine in #987 (2026-09-15); DR-016
 * (2026-09-23) ratifies that replacement for the consent key. Since #987
 * nothing in MIGRATED_GLOBAL_KEYS is copied (the other keys by #987 alone,
 * without a decision record), so a per-key retention exception has nothing
 * left to except from. The export that carried it had no consumers and is
 * retired; DR-016 names it.
 */

// ─── The state machine ────────────────────────────────────────────────

export type UnverifiableReason =
  /** The bounded watchdog elapsed while identity was still UNRESOLVED. */
  | 'watchdog'
  /**
   * Clerk reported a signed-in session with no usable user id. Previously
   * `setUserScope(userId ?? null)` turned this into `null`, i.e. the shared
   * global namespace, for a member Clerk considered SIGNED IN. It is a
   * failure, not an anonymous session.
   */
  | 'signed_in_without_user_id';

export type ScopeState =
  | { readonly status: 'UNRESOLVED' }
  | { readonly status: 'AUTHENTICATED'; readonly userId: string }
  | { readonly status: 'ANONYMOUS' }
  | { readonly status: 'UNVERIFIABLE'; readonly reason: UnverifiableReason };

/**
 * What a durable-storage facade should do, derived from the state. A TOTAL
 * function — there is no input for which the answer is "use the bare
 * account-scoped key", except the explicit legacy path while the isolation
 * flag is still off.
 */
export type Namespace =
  /** Key under this member. */
  | { readonly kind: 'member'; readonly suffix: string }
  /** Isolation flag OFF — the pre-isolation global key. Deleted at cutover. */
  | { readonly kind: 'legacy-global' }
  /** Affirmatively signed out: reads are empty, writes are dropped. */
  | { readonly kind: 'none' }
  /** Not yet known: wait for `scopeResolved()`, then ask again. */
  | { readonly kind: 'pending' }
  /** Cannot be known: fail, definitely. */
  | { readonly kind: 'unavailable'; readonly reason: UnverifiableReason };

/**
 * Thrown when a durable operation COMPLETED under a different scope than the
 * one that issued it (barrier W3). The value it carries belongs to a member
 * who is no longer active, so it is refused rather than returned.
 *
 * Distinct from `ScopeUnavailableError`, which means identity could not be
 * established at all. A caller may reasonably treat "unavailable" as "try
 * later"; "changed" means this work is void and must be abandoned, never
 * retried with the result in hand.
 */
export class ScopeChangedError extends Error {
  constructor() {
    super('user scope changed while the operation was in flight');
    this.name = 'ScopeChangedError';
  }
}

/** Thrown by durable facades when the scope is UNVERIFIABLE. */
export class ScopeUnavailableError extends Error {
  readonly reason: UnverifiableReason;
  constructor(reason: UnverifiableReason) {
    super(`user scope unavailable (${reason})`);
    this.name = 'ScopeUnavailableError';
    this.reason = reason;
  }
}

/**
 * How long identity may remain UNRESOLVED before durable work is failed
 * rather than deferred. Chosen to be longer than a cold Keychain read plus a
 * slow Clerk round trip, and short enough that a member never waits on a
 * screen that cannot progress.
 */
export const SCOPE_WATCHDOG_MS = 8_000;

type ScopeListener = () => void;
type StateListener = (state: ScopeState) => void;
/** Phase-2 cleanup. Receives the OUTGOING and INCOMING states explicitly. */
export type ScopeCleanup = (prev: ScopeState, next: ScopeState) => Promise<unknown>;

const UNRESOLVED: ScopeState = { status: 'UNRESOLVED' };

let state: ScopeState = UNRESOLVED;
let isolationEnabled = false;
let generation = 0;
let migration: Promise<void> = Promise.resolve();
let cleanupSettled: Promise<void> = Promise.resolve();

const listeners = new Set<ScopeListener>();
const stateListeners = new Set<StateListener>();
const cleanups = new Set<ScopeCleanup>();

let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
let watchdogMs = SCOPE_WATCHDOG_MS;
let resolvedWaiters: Array<() => void> = [];

/**
 * Who owns the legacy namespace, as far as this launch knows.
 *
 *   idle     never asked. Only reachable before `beginScopeResolution()`, i.e.
 *            never in the running app. Behaves as "nobody owns it".
 *   loading  the marker is being read. Durable work WAITS (`pending`).
 *   loaded   `owner` is a member id, `null` (nobody yet), or OWNER_UNKNOWN.
 */
type LegacyBinding =
  | { readonly phase: 'idle' }
  | { readonly phase: 'loading' }
  | { readonly phase: 'loaded'; readonly owner: string | null };

/**
 * The marker could not be read. Nobody may be given the legacy namespace on a
 * guess, so for this launch every member is treated as "not the owner". It is
 * never persisted; the next launch reads the marker again.
 */
const OWNER_UNKNOWN = '\u0000unknown-owner';
/** Namespace ids that cannot collide with a member id. */
const LEGACY_NAMESPACE_ID = '\u0000legacy-owner';
const BINDING_PENDING_ID = '\u0000binding-pending';

let binding: LegacyBinding = { phase: 'idle' };
let bindingLoad = 0;
let bindingSettled: Promise<void> = Promise.resolve();

// ─── Reads ────────────────────────────────────────────────────────────

/** The authoritative identity state. Always accurate, flag or no flag. */
export function getScopeState(): ScopeState {
  return state;
}

/**
 * The namespace a durable facade must use. This is the ONLY place the state
 * is turned into a storage decision, so there is exactly one definition of
 * what each state means for data.
 */
export function resolveNamespace(): Namespace {
  // The isolation flag still gates the whole mechanism in PR A: with it off
  // every key is the pre-isolation global key, byte-identical to before.
  // The flag and this branch are both deleted at cutover.
  if (!isolationEnabled) return resolveLegacyNamespace();
  switch (state.status) {
    case 'AUTHENTICATED':
      return { kind: 'member', suffix: state.userId };
    case 'ANONYMOUS':
      return { kind: 'none' };
    case 'UNRESOLVED':
      return { kind: 'pending' };
    case 'UNVERIFIABLE':
      return { kind: 'unavailable', reason: state.reason };
  }
}

/**
 * The flag-off decision. The bare keys are served to exactly one member.
 *
 *   nobody owns them yet → `legacy-global` for every state, as before. This is
 *                          a first run: the person onboarding before sign-up
 *                          is the person about to become the owner.
 *   the owner, signed in → `legacy-global`. Byte-identical for them.
 *   another member       → their own `member` namespace. They never read the
 *                          owner's bytes and never write over them.
 *   signed out           → `none`. A's records are not shown on the sign-in
 *                          surface and B's pre-sign-in writes cannot land in
 *                          A's keys.
 *   not known yet        → `pending` / `unavailable`, as with the flag on.
 */
function resolveLegacyNamespace(): Namespace {
  if (binding.phase === 'idle') return { kind: 'legacy-global' };
  if (binding.phase === 'loading') return { kind: 'pending' };
  if (binding.owner === null) return { kind: 'legacy-global' };
  switch (state.status) {
    case 'AUTHENTICATED':
      return state.userId === binding.owner
        ? { kind: 'legacy-global' }
        : { kind: 'member', suffix: state.userId };
    case 'ANONYMOUS':
      return { kind: 'none' };
    case 'UNRESOLVED':
      return { kind: 'pending' };
    case 'UNVERIFIABLE':
      return { kind: 'unavailable', reason: state.reason };
  }
}

/**
 * Current scope suffix, or null when there is no member namespace.
 *
 * RETAINED for the callers that only need "which member", but it is NOT the
 * storage decision — `resolveNamespace()` is. A `null` here means "no member
 * suffix" and must never be read as "use the bare key".
 */
export function getUserScopeSuffix(): string | null {
  const ns = resolveNamespace();
  return ns.kind === 'member' ? ns.suffix : null;
}

/** Monotonic generation — bumps whenever the effective namespace changes. */
export function getUserScopeGeneration(): number {
  return generation;
}

/**
 * Resolves when any in-flight legacy migration for the current scope has
 * settled. scopedStorage awaits this before every read so a store can never
 * hydrate a scoped key that migration is still populating.
 *
 * This is bounded AsyncStorage work ONLY. The phase-2 cleanup pipeline is
 * deliberately NOT part of it — see `scopeCleanupSettled`.
 */
export function migrationSettled(): Promise<void> {
  return migration;
}

/**
 * TEST/OBSERVABILITY ONLY: resolves when the phase-2 cleanup pipeline for the
 * most recent transition has settled. Nothing on the durable read/write path
 * may await this — it performs OS round trips and is therefore unbounded.
 */
export function scopeCleanupSettled(): Promise<void> {
  return cleanupSettled;
}

/**
 * Resolves as soon as identity is no longer UNRESOLVED — by a real answer or
 * by the watchdog. Never rejects. This is what makes a `pending` namespace
 * terminate: the waiter is released in bounded time, and the caller then
 * re-asks `resolveNamespace()` and gets a definite answer.
 */
export function scopeResolved(): Promise<void> {
  if (state.status !== 'UNRESOLVED') return Promise.resolve();
  return new Promise<void>((resolve) => {
    resolvedWaiters.push(resolve);
  });
}

/**
 * Resolves when a `pending` namespace can be asked again: the legacy-owner
 * marker has been read AND identity is no longer UNRESOLVED. Bounded — the
 * marker is one storage read and identity is bounded by the watchdog. Order
 * matters: the marker decides whether an UNRESOLVED identity defers at all.
 */
export async function namespaceSettled(): Promise<void> {
  await bindingSettled;
  await scopeResolved();
}

/** Resolves when the legacy-owner marker read (if any) has settled. */
export function legacyBindingSettled(): Promise<void> {
  return bindingSettled;
}

// ─── Subscriptions ────────────────────────────────────────────────────

/**
 * Subscribe to EFFECTIVE NAMESPACE changes. Stores reset their in-memory
 * caches here. Fired SYNCHRONOUSLY inside the transition, before any await.
 */
export function subscribeUserScope(listener: ScopeListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Subscribe to raw state changes (for UI that presents UNVERIFIABLE). */
export function subscribeScopeState(listener: StateListener): () => void {
  stateListeners.add(listener);
  return () => stateListeners.delete(listener);
}

/**
 * Register a phase-2 cleanup. Cleanups receive `prev` and `next` as ARGUMENTS
 * — no cleanup may keep its own copy of the scope, which was previously a
 * second source of truth in `userScopeCleanup`.
 */
export function registerScopeCleanup(cleanup: ScopeCleanup): () => void {
  cleanups.add(cleanup);
  return () => cleanups.delete(cleanup);
}

// ─── Transitions ──────────────────────────────────────────────────────

/**
 * The effective namespace identity — what actually determines whether stored
 * data changes hands. `null` covers every state that has no member namespace
 * (and the whole flag-off path), so a UNRESOLVED → ANONYMOUS transition does
 * not churn stores that could not have hydrated anything anyway.
 */
function effectiveNamespaceId(s: ScopeState): string | null {
  if (isolationEnabled) return s.status === 'AUTHENTICATED' ? s.userId : null;
  // Flag off. Until an owner exists every state shares the bare keys, so
  // nothing changes hands and nothing churns — exactly as before.
  if (binding.phase === 'idle') return null;
  if (binding.phase === 'loading') return BINDING_PENDING_ID;
  if (binding.owner === null) return null;
  if (s.status !== 'AUTHENTICATED') return null;
  return s.userId === binding.owner ? LEGACY_NAMESPACE_ID : s.userId;
}

/**
 * Bump the generation and drop every store's RAM if the effective namespace
 * is no longer `prevNs`. Synchronous, like phase 1 of a transition.
 */
function publishNamespaceChange(prevNs: string | null): boolean {
  if (prevNs === effectiveNamespaceId(state)) return false;
  generation += 1;
  for (const l of [...listeners]) l();
  return true;
}

/**
 * Give the unowned legacy namespace to `userId`. Only ever called for a
 * member the authentication authority has just affirmed, only with the flag
 * off, and only when the marker was read and nobody owns it.
 *
 * The marker is persisted best-effort. If the write is lost the next launch
 * finds no owner and the first member to authenticate claims it — which is
 * this same member unless a different person signs in first.
 */
function claimLegacyNamespace(next: ScopeState): boolean {
  if (isolationEnabled) return false;
  if (binding.phase !== 'loaded' || binding.owner !== null) return false;
  if (next.status !== 'AUTHENTICATED') return false;
  binding = { phase: 'loaded', owner: next.userId };
  void AsyncStorage.setItem(LEGACY_NAMESPACE_OWNER_KEY, next.userId).catch(() => {});
  return true;
}

/**
 * Read the legacy-owner marker. Idempotent; started with the watchdog, before
 * the app shell can mount. Until it settles, flag-off durable work is
 * `pending` rather than served from keys that may belong to someone else.
 */
function beginLegacyBindingLoad(): void {
  if (binding.phase !== 'idle') return;
  const prevNs = effectiveNamespaceId(state);
  binding = { phase: 'loading' };
  const load = (bindingLoad += 1);
  publishNamespaceChange(prevNs);
  bindingSettled = AsyncStorage.getItem(LEGACY_NAMESPACE_OWNER_KEY)
    .then(
      (raw) => (typeof raw === 'string' && raw.length > 0 ? raw : null),
      // Unreadable is not "nobody": fail closed for this launch.
      () => OWNER_UNKNOWN,
    )
    .then((owner) => {
      if (load !== bindingLoad) return; // superseded (test reset)
      const before = effectiveNamespaceId(state);
      binding = { phase: 'loaded', owner };
      // Identity may have been answered while the marker was being read.
      claimLegacyNamespace(state);
      publishNamespaceChange(before);
    });
}

function releaseResolvedWaiters(): void {
  if (resolvedWaiters.length === 0) return;
  const waiters = resolvedWaiters;
  resolvedWaiters = [];
  for (const w of waiters) w();
}

function clearWatchdog(): void {
  if (watchdogTimer !== null) {
    clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
}

/**
 * Arm the bounded watchdog. Idempotent. Called once at app start, so that a
 * Clerk that never answers still produces a DEFINITE outcome.
 */
export function beginScopeResolution(): void {
  beginLegacyBindingLoad();
  if (state.status !== 'UNRESOLVED' || watchdogTimer !== null) return;
  watchdogTimer = setTimeout(() => {
    watchdogTimer = null;
    // Still unresolved after the bound: we do not know who this is. That is
    // NOT the same as knowing they are signed out.
    if (state.status === 'UNRESOLVED') {
      resolveScope({ status: 'UNVERIFIABLE', reason: 'watchdog' });
    }
  }, watchdogMs);
  // Node/RN both support unref only on Node timers; guard for RN.
  const t = watchdogTimer as unknown as { unref?: () => void };
  if (typeof t?.unref === 'function') t.unref();
}

/**
 * Translate the authentication authority's report into an identity state.
 *
 * PURE, and separated from the React bridge on purpose: this is the single
 * rule that decides when ANONYMOUS is allowed, so it must be exhaustively
 * testable without mounting a component or scanning a source file.
 *
 * Returns `null` for "no transition" — `isLoaded === false` is SILENCE, not an
 * answer. Reading it as signed-out is exactly the defect this repair exists to
 * remove: a slow or failed identity lookup is not evidence that a person is
 * anonymous.
 */
export function mapClerkToScope(report: {
  isLoaded: boolean;
  isSignedIn: boolean | undefined;
  userId: string | null | undefined;
}): ScopeState | null {
  if (!report.isLoaded) return null;
  if (!report.isSignedIn) return { status: 'ANONYMOUS' };
  if (typeof report.userId === 'string' && report.userId.length > 0) {
    return { status: 'AUTHENTICATED', userId: report.userId };
  }
  return { status: 'UNVERIFIABLE', reason: 'signed_in_without_user_id' };
}

/**
 * Member-initiated retry from the identity-failure screen. The ONLY path back
 * to UNRESOLVED: a person deliberately asking us to try again is not the app
 * inventing an answer. Bounded like any other resolution attempt.
 */
export function retryScopeResolution(): void {
  if (state.status !== 'UNVERIFIABLE') return;
  resolveScope(UNRESOLVED);
  beginScopeResolution();
}

/**
 * THE single mutation point for identity. Called only by the Clerk bridge
 * (and by the watchdog above).
 *
 * PHASE 1 is synchronous and complete before any await: generation, state,
 * listeners. PHASE 2 is asynchronous and gates nothing on the durable path.
 */
export function resolveScope(next: ScopeState): void {
  const prev = state;
  if (sameState(prev, next)) return;

  const prevNs = effectiveNamespaceId(prev);
  // A first claim is not a change of hands: the bare keys this member was
  // already using stay theirs, so no store is reset and no queued write of
  // theirs is voided.
  const claimed = claimLegacyNamespace(next);
  const nextNs = effectiveNamespaceId(next);
  const namespaceChanged = !claimed && prevNs !== nextNs;

  // ── PHASE 1 — SYNCHRONOUS. No await may appear in this block. ──────
  if (namespaceChanged) generation += 1;
  state = next;
  if (next.status !== 'UNRESOLVED') clearWatchdog();
  if (namespaceChanged) {
    // Every store drops its cache in the SAME TICK the scope changes.
    for (const l of [...listeners]) l();
  }
  // ── end phase 1 ────────────────────────────────────────────────────

  for (const l of [...stateListeners]) l(next);
  releaseResolvedWaiters();

  // Legacy migration is unchanged in PR A (no data moves here). It is only
  // ever armed for a real member, and only while isolation is enabled.
  if (namespaceChanged) {
    migration =
      !isolationEnabled || nextNs === null
        ? Promise.resolve()
        : migrateLegacyGlobals(nextNs);
  }

  // ── PHASE 2 — asynchronous. Nothing on the read/write path awaits it. ──
  // Deferred to a microtask deliberately: calling an async function runs its
  // body synchronously up to the first await, so invoking the pipeline here
  // directly would let a cleanup execute INSIDE phase 1's synchronous window.
  // Phase 2 must not be able to observe or act on a half-applied transition.
  if (namespaceChanged) {
    cleanupSettled = Promise.resolve().then(() => runCleanups(prev, next));
  }
}

function sameState(a: ScopeState, b: ScopeState): boolean {
  if (a.status !== b.status) return false;
  if (a.status === 'AUTHENTICATED' && b.status === 'AUTHENTICATED') {
    return a.userId === b.userId;
  }
  if (a.status === 'UNVERIFIABLE' && b.status === 'UNVERIFIABLE') {
    return a.reason === b.reason;
  }
  return true;
}

async function runCleanups(prev: ScopeState, next: ScopeState): Promise<void> {
  for (const cleanup of [...cleanups]) {
    try {
      await cleanup(prev, next);
    } catch {
      // A cleanup failure must not stop the others, and must never surface
      // as an unhandled rejection on a security path.
    }
  }
}

/**
 * Tell the scope authority whether per-user isolation is enabled. Driven by
 * the feature flag from the Clerk bridge. Deleted at cutover along with the
 * flag itself.
 */
export function setScopeIsolationEnabled(enabled: boolean): void {
  if (enabled === isolationEnabled) return;
  const prevNs = effectiveNamespaceId(state);
  isolationEnabled = enabled;
  const nextNs = effectiveNamespaceId(state);
  if (prevNs !== nextNs) {
    generation += 1;
    for (const l of [...listeners]) l();
    migration =
      !isolationEnabled || nextNs === null
        ? Promise.resolve()
        : migrateLegacyGlobals(nextNs);
  }
}

/** Whether per-user isolation is currently enabled (flag mirror). */
export function isScopeIsolationEnabled(): boolean {
  return isolationEnabled;
}

async function migrateLegacyGlobals(_userId: string): Promise<void> {
  try {
    // Fail closed: the old global namespace is not attributable to the member
    // who happens to sign in first after the isolation cutover. Keep the bytes
    // untouched for a future, explicitly-authorized recovery process and mark
    // their presence without recording a member identity.
    let hasLegacyData = false;
    for (const base of MIGRATED_GLOBAL_KEYS) {
      if ((await AsyncStorage.getItem(base)) !== null) hasLegacyData = true;
    }
    if (hasLegacyData) {
      await AsyncStorage.setItem(LEGACY_DATA_QUARANTINED_KEY, '1');
    }
  } catch {
    // Quarantine detection is best-effort. A failure never permits a claim;
    // scoped reads remain empty until a member writes their own data.
  }
}

/** TEST-ONLY: reset module state between cases. */
export function __resetUserScopeForTests(): void {
  clearWatchdog();
  state = UNRESOLVED;
  isolationEnabled = false;
  generation = 0;
  migration = Promise.resolve();
  cleanupSettled = Promise.resolve();
  watchdogMs = SCOPE_WATCHDOG_MS;
  resolvedWaiters = [];
  binding = { phase: 'idle' };
  bindingLoad += 1;
  bindingSettled = Promise.resolve();
  listeners.clear();
  stateListeners.clear();
  cleanups.clear();
}

/** TEST-ONLY: shorten the watchdog so the bound is observable in a test. */
export function __setScopeWatchdogMsForTests(ms: number): void {
  watchdogMs = ms;
}

/**
 * TEST-ONLY adapter for the pre-existing isolation suites, which were written
 * against `setUserScope(userId | null)`.
 *
 * It exists so PRODUCTION has exactly one identity producer (the Clerk
 * bridge). `null` here means the affirmative sign-out those suites intend —
 * never "unknown", which is precisely the conflation this rewrite removes.
 * New tests should drive `resolveScope` directly.
 */
export function __setUserScopeForTests(userId: string | null): void {
  setScopeIsolationEnabled(true);
  resolveScope(
    userId === null
      ? { status: 'ANONYMOUS' }
      : { status: 'AUTHENTICATED', userId },
  );
}
