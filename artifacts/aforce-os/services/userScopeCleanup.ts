/**
 * userScopeCleanup — the cross-account artifacts that key-namespacing alone
 * cannot isolate. Runs as PHASE 2 of an identity transition:
 *
 *  1. WHOOP OAuth token — a LIVE third-party data connection stored under a
 *     single global SecureStore key. It is WIPED (never migrated, never
 *     retained per user): the next account must re-link WHOOP itself.
 *  2. Scheduled OS notifications — `aforce.moment.*` (Moments prep) and
 *     `aforce.cadence.day*` (welcome cadence) live in the OS scheduler,
 *     outside AsyncStorage. Without a cancel, USER A's moment notifications
 *     would fire — with A's event content — during USER B's session.
 *  3. O-2: calendar local data is DELETED on sign-out, not merely isolated
 *     (founder decision, DR-011 close-out).
 *  4. Beta Sprint 004: Concierge and Travel reminders, reminders already
 *     delivered, the AFORCE Live Activity and the in-memory Apple Health
 *     diagnostics capture. See docs/release/SPRINT004-READINESS.md.
 *  5. Beta Sprint 004 follow-up (G5): Travel flight-change alerts. They are
 *     sent by the server to the phone's push token, so they kept arriving
 *     after the member who enabled them had left. The phone is taken off
 *     remote notifications and the server is told to stop; see
 *     `travel/alertBinding.ts` and docs/release/SPRINT004-TRAVEL-ALERT-PRIVACY.md.
 *
 * ── WHY THIS FILE NO LONGER TRACKS THE SCOPE ───────────────────────────────
 *
 * It used to keep its own `previousScope` module variable, because the old
 * zero-argument listener fired AFTER the scope had already changed and could
 * not see who was leaving. That made this file a SECOND source of truth for
 * identity — the failure this codebase keeps reproducing, here sitting on the
 * security boundary. The coordinator now passes `prev` and `next` as
 * arguments, so this file holds no scope state at all and cannot disagree
 * with `userScope`.
 *
 * ── WHY THIS IS PHASE 2, AND WHY IT MUST NOT BLOCK ANYTHING ────────────────
 *
 * `cancelScopedNotifications` makes an OS round trip of unbounded duration.
 * If the transition awaited it before invalidating RAM, there would be a long
 * window in which the scope reads B while every store still holds A — and any
 * write during it would be approved by the generation guard, because both the
 * capture and the check would sit on B's side of the boundary. So phase 1
 * (generation, state, listeners) completes synchronously first, and nothing on
 * the durable read/write path ever awaits this file.
 *
 * ── AN UNVERIFIABLE HOP IS NOT A SIGN-OUT ──────────────────────────────────
 *
 * These are destructive, irreversible-for-the-member actions (a WHOOP re-link,
 * a cancelled notification). A transport failure or a slow Clerk answer must
 * never trigger them, so cleanup runs only when the INCOMING state is a real
 * answer — AUTHENTICATED or ANONYMOUS. Passing through UNVERIFIABLE destroys
 * nothing.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  UNKNOWN_ARTIFACT_OWNER,
  readDeviceSweepRecord,
  recordDeviceSweep,
  type DeviceArtifactOwner,
  type OwedSweepStep,
} from './deviceArtifactOwner';
import {
  getUserScopeGeneration,
  isScopeIsolationEnabled,
  registerScopeCleanup,
  subscribeScopeState,
  type ScopeState,
} from './userScope';

const WHOOP_TOKEN_KEY = 'aforce.whoop.tokens.v1';

/**
 * Every identifier this app gives a notification it schedules for a member.
 * A scheduler that is not matched here survives a member switch and fires in
 * the next person's session, so `memberSwitchSprint004.test.ts` fails when a
 * file schedules a notification and is not accounted for.
 *
 *   aforce.moment.<id>            Moment preparation   (momentNotifications)
 *   aforce.cadence.day<n>         welcome cadence      (pushNotifications)
 *   aforce.concierge.reminder.<id> Concierge reminder; the body is the
 *                                 member's own words   (conciergeReminders)
 *   aforce.travel.preparation.*   Travel reminder v1   (travel/reminderNative)
 *   travel2-prep-<leg>            Travel reminder v2   (travel/intelligenceReminders)
 */
export const SCHEDULED_TAG_PREFIXES: readonly string[] = [
  'aforce.moment.',
  'aforce.cadence.day',
  'aforce.concierge.reminder.',
  'aforce.travel.preparation.',
  'travel2-prep-',
];

/**
 * The OS-level modules this file reaches. Loaded with a plain `import()` so
 * the bundler resolves them.
 *
 * Beta Sprint 004: these used to be loaded with
 * `Function('s', 'return import(s)')(name)`. The Hermes compiler this app
 * ships with rejects `import(...)` inside a function body ("Invalid expression
 * encountered"), so on a device that call threw, the surrounding `catch`
 * swallowed it, and the reminder sweep and the WHOOP wipe did nothing at all.
 * The seam below also lets a test observe the steps, which the old form made
 * impossible.
 */
export interface DeviceCleanupDeps {
  notifications(): Promise<unknown>;
  secureStore(): Promise<unknown>;
  /** Ends every AFORCE Live Activity. Resolves to how many were ended. */
  endLiveActivity(): Promise<number>;
  /** Drops the in-memory Apple Health diagnostics capture. */
  clearHealthDiagnostics(): Promise<void>;
  /**
   * Stops Travel flight-change alerts reaching this phone: takes it off
   * remote notifications and queues the server release (G5).
   */
  releaseTravelAlerts(): Promise<void>;
}

const DEFAULT_DEPS: DeviceCleanupDeps = {
  notifications: () => import('expo-notifications'),
  secureStore: () => import('expo-secure-store'),
  endLiveActivity: async () => {
    const { momentLiveActivityNative } = await import('@/modules/moment-live-activity');
    const ended = await momentLiveActivityNative.end();
    // `end()` answers 0 both for "none running" and for a native failure, so
    // ask again: a card still up means the step did not happen (C1).
    if (momentLiveActivityNative.runningCount() > 0) throw new Error('a Live Activity is still running');
    return ended;
  },
  clearHealthDiagnostics: async () => {
    const { clearAppleHealthDiagnostics } = await import('./appleHealthDiagnostics');
    clearAppleHealthDiagnostics();
  },
  releaseTravelAlerts: async () => {
    const { releaseTravelAlertsForDeparture } = await import('./travel/alertBindingRuntime');
    await releaseTravelAlertsForDeparture();
  },
};

let deps: DeviceCleanupDeps = DEFAULT_DEPS;

// O-2: the base keys the calendar surface persists (scopedStorage suffixes
// them with `:${userId}`); on sign-out the signing-out user's scoped copies
// are removed for shared-device hygiene.
export const CALENDAR_SCOPED_KEYS = ['@aforce/calendarPrefs', '@aforce/momentPrepared'] as const;

/**
 * ── A STEP THAT FAILED DID NOT HAPPEN (Sprint 004, C1) ─────────────────────
 *
 * Each step below used to swallow its own error, and the pipeline then wrote
 * "this phone was swept for <incoming>". A sweep in which the notification
 * module did not load, or the OS refused a cancel, was recorded as complete,
 * and the same-member shortcut at the next launch trusted that record: the
 * last member's reminders stayed for good.
 *
 * Every step now answers true or false, and only a sweep in which every step
 * answered true is recorded as one. A step that does not answer within
 * `stepDeadlineMs` counts as failed, so one stuck OS call cannot hold every
 * later transition's sweep behind it.
 */
export const SWEEP_STEP_DEADLINE_MS = 10_000;
let stepDeadlineMs = SWEEP_STEP_DEADLINE_MS;

async function settled(work: () => Promise<void>): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      work(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('sweep step timed out')), stepDeadlineMs);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function tryWipeWhoopTokens(): Promise<boolean> {
  return settled(async () => {
    const mod = await deps.secureStore();
    const SecureStore = (mod as { default?: unknown }).default ?? mod;
    const api = SecureStore as { deleteItemAsync?(key: string): Promise<void> };
    // A store with no delete (Expo Go, web) can hold no token either.
    if (typeof api.deleteItemAsync === 'function') {
      await api.deleteItemAsync(WHOOP_TOKEN_KEY);
    }
  });
}

/**
 * Exported for account deletion (`services/localAccountWipe.ts`). Never
 * throws; the sweep uses the form that reports failure.
 */
export async function wipeWhoopTokens(): Promise<void> {
  await tryWipeWhoopTokens();
}

const isMemberTag = (id: unknown): id is string =>
  typeof id === 'string' && SCHEDULED_TAG_PREFIXES.some((p) => id.startsWith(p));

/**
 * A Travel flight-change alert is sent by the server, so the operating system
 * names it and no prefix above can match it. It is recognised by its kind.
 * One already on the Lock Screen when a member leaves is taken down with
 * their reminders.
 */
export const REMOTE_MEMBER_ALERT_KINDS: readonly string[] = ['travel.status.v2'];
const isMemberAlert = (n: { request?: { content?: { data?: unknown } } }): boolean => {
  const kind = (n.request?.content?.data as { kind?: unknown } | null | undefined)?.kind;
  return typeof kind === 'string' && REMOTE_MEMBER_ALERT_KINDS.includes(kind);
};

interface NotificationsApi {
  getAllScheduledNotificationsAsync?(): Promise<Array<{ identifier?: string }>>;
  cancelScheduledNotificationAsync?(id: string): Promise<void>;
  getPresentedNotificationsAsync?(): Promise<
    Array<{ request?: { identifier?: string; content?: { data?: unknown } } }>
  >;
  dismissNotificationAsync?(id: string): Promise<void>;
}

/**
 * Both halves are always attempted: a failed cancel must not leave delivered
 * reminders in the notification centre as well. True only when the module
 * loaded and every cancel and dismiss it attempted went through.
 */
async function tryCancelScopedNotifications(): Promise<boolean> {
  let Notif: NotificationsApi | undefined;
  const loaded = await settled(async () => {
    Notif = (await deps.notifications()) as NotificationsApi;
  });
  if (!loaded || !Notif) return false;
  const api = Notif;
  const scheduledOk = await settled(async () => {
    if (
      typeof api.getAllScheduledNotificationsAsync !== 'function' ||
      typeof api.cancelScheduledNotificationAsync !== 'function'
    ) {
      return; // no scheduler on this platform: nothing can be pending
    }
    const scheduled = await api.getAllScheduledNotificationsAsync();
    const results = await Promise.allSettled(
      scheduled
        .filter((n) => isMemberTag(n.identifier))
        .map((n) => api.cancelScheduledNotificationAsync!(n.identifier!)),
    );
    if (results.some((r) => r.status === 'rejected')) throw new Error('a reminder was not cancelled');
  });
  const deliveredOk = await settled(async () => {
    if (
      typeof api.getPresentedNotificationsAsync !== 'function' ||
      typeof api.dismissNotificationAsync !== 'function'
    ) {
      return;
    }
    const presented = await api.getPresentedNotificationsAsync();
    const results = await Promise.allSettled(
      presented
        .filter(
          (n) =>
            isMemberTag(n.request?.identifier) ||
            (typeof n.request?.identifier === 'string' && isMemberAlert(n)),
        )
        .map((n) => api.dismissNotificationAsync!(n.request!.identifier!)),
    );
    if (results.some((r) => r.status === 'rejected')) throw new Error('a reminder was not dismissed');
  });
  return scheduledOk && deliveredOk;
}

/**
 * Cancels every reminder this app scheduled for a member, and takes the ones
 * already delivered out of the notification centre.
 *
 * Exported for account deletion (`services/localAccountWipe.ts`). Never
 * throws; the sweep uses the form that reports failure.
 */
export async function cancelScopedNotifications(): Promise<void> {
  await tryCancelScopedNotifications();
}

/** Both are always attempted. True only when both went through. */
async function tryEndMemberLiveState(): Promise<boolean> {
  const ended = await settled(async () => {
    await deps.endLiveActivity();
  });
  const cleared = await settled(() => deps.clearHealthDiagnostics());
  return ended && cleared;
}

/**
 * Ends the AFORCE Live Activity and drops the Apple Health diagnostics
 * capture. The activity carries no Moment data, but it does say "a Moment is
 * in progress", and that is the departing member's state: left running, it
 * sits on the Lock Screen through the next person's session, and a fresh
 * process adopts it as its own.
 */
export async function endMemberLiveState(): Promise<void> {
  await tryEndMemberLiveState();
}

/**
 * G5: stop the departing member's Travel flight-change alerts reaching this
 * phone. Destroys nothing of the member's: their trips, their documents and
 * their account are untouched. They turn alerts on again when they return.
 *
 * ── NOT ONE OF THE RETRIED STEPS (C1 on top of G5) ─────────────────────────
 *
 * This runs once, when a member leaves, and is never in `owed`. A sweep
 * retry runs for the person the record already names, who may by then have
 * turned alerts on for themselves; the release marks EVERY registration on
 * the phone, so repeating it there would switch off the wrong member's
 * alerts. A release that could not be delivered is retried by its own queue
 * (`travel/alertBinding.ts`), which the server honours only for the member
 * the registration was made for.
 *
 * It is held to the same deadline as the other steps so a stuck call cannot
 * hold later sweeps; the work it started is not cancelled. Never throws.
 */
export async function releaseMemberTravelAlerts(): Promise<void> {
  // A failure means no travel module in this build, or no secure storage:
  // nothing was registered from here, so there is nothing to release.
  await settled(() => deps.releaseTravelAlerts());
}

/**
 * O-2: delete the SIGNING-OUT user's scoped calendar keys. `prev` is supplied
 * by the coordinator, so this addresses the departing member's keys directly
 * (`${base}:${prevUserId}`) rather than the incoming scope. Another user's
 * keys are untouched. Both keys are attempted; true only when both went.
 */
async function tryPurgeScopedCalendarData(prevUserId: string): Promise<boolean> {
  let ok = true;
  for (const base of CALENDAR_SCOPED_KEYS) {
    if (!(await settled(() => AsyncStorage.removeItem(`${base}:${prevUserId}`)))) ok = false;
  }
  return ok;
}

/**
 * The destructive steps this pipeline can take. Returned so a law can assert
 * WHICH actions ran.
 *
 * The OS-level steps reach their targets through `DeviceCleanupDeps`, so a
 * test can stand in for the OS and watch each one. A law that watched only
 * storage keys would pass when they had not run, and be satisfied by a
 * different element: the calendar purge, which has its own separate guard.
 */
export type CleanupAction =
  | 'whoop-wipe'
  | 'notifications-cancel'
  | 'live-state-end'
  | 'travel-alerts-release'
  | 'calendar-purge';

const ALL_OS_STEPS: readonly OwedSweepStep[] = ['whoop-wipe', 'notifications-cancel', 'live-state-end'];
const OS_STEP: Record<OwedSweepStep, () => Promise<boolean>> = {
  'whoop-wipe': tryWipeWhoopTokens,
  'notifications-cancel': tryCancelScopedNotifications,
  'live-state-end': tryEndMemberLiveState,
};

/** What a sweep did, and what it could not do. */
export interface SweepOutcome {
  /** Every step that was attempted, in order, whether or not it went through. */
  readonly attempted: CleanupAction[];
  /** OS-level steps that failed and are still owed. */
  readonly owed: OwedSweepStep[];
  /** Members whose sign-out calendar purge failed and is still owed. */
  readonly calendarOwed: string[];
}

/** What the pipeline was told about who the OS-level leftovers belong to. */
export interface CleanupEvidence {
  /**
   * Who the reminders and the Live Activity on this phone were last cleared
   * for. Defaults to "not known", which always cleans.
   */
  readonly owner?: DeviceArtifactOwner;
  /** Steps the last sweep for `owner` left unfinished. */
  readonly owed?: readonly OwedSweepStep[];
  /** Earlier sign-outs whose calendar purge is still owed. */
  readonly calendarOwed?: readonly string[];
}

/**
 * True when the phone's OS-level leftovers are already known to belong to the
 * person this answer names, so nothing needs destroying: the same member
 * coming back after a restart, or a signed-out phone that was already swept.
 *
 * It needs positive evidence. "Not known" never counts, and neither does an
 * answer that replaces a different member in this process.
 */
function leftoversBelongToIncoming(
  prev: ScopeState,
  next: ScopeState,
  owner: DeviceArtifactOwner,
): boolean {
  if (next.status === 'AUTHENTICATED') {
    if (prev.status === 'AUTHENTICATED' && prev.userId !== next.userId) return false;
    return owner.kind === 'member' && owner.memberId === next.userId;
  }
  if (next.status === 'ANONYMOUS') {
    return prev.status !== 'AUTHENTICATED' && owner.kind === 'nobody';
  }
  return false;
}

/**
 * The sweep, with its failures. Never throws.
 *
 * When the record already names the incoming person, only the steps their
 * last sweep left unfinished are run again. That is what makes a retry safe:
 * a member whose WHOOP wipe went through, and who has since linked WHOOP
 * themselves, does not lose that link because a reminder cancel is still
 * owed. For anyone else, or with no usable record, every step runs.
 *
 * A calendar purge owed from an earlier sign-out is retried here too, except
 * while that same member is the one signing in: their keys are in use again,
 * and their next sign-out removes them. It stays owed until then.
 */
export async function sweepForTransition(
  prev: ScopeState,
  next: ScopeState,
  evidence: CleanupEvidence = {},
): Promise<SweepOutcome> {
  const attempted: CleanupAction[] = [];
  const owed: OwedSweepStep[] = [];
  const calendarOwed: string[] = [];
  // Only a real answer may destroy anything. An UNVERIFIABLE hop must not.
  if (next.status !== 'AUTHENTICATED' && next.status !== 'ANONYMOUS') {
    return { attempted, owed: [...(evidence.owed ?? [])], calendarOwed: [...(evidence.calendarOwed ?? [])] };
  }
  // Beta Sprint 004: the same member relaunching the app keeps their own
  // WHOOP link, reminders and Live Activity. Before this, every launch of an
  // isolated build swept all three.
  const retryOnly = leftoversBelongToIncoming(prev, next, evidence.owner ?? UNKNOWN_ARTIFACT_OWNER);
  const steps = retryOnly ? ALL_OS_STEPS.filter((s) => (evidence.owed ?? []).includes(s)) : ALL_OS_STEPS;
  for (const step of steps) {
    attempted.push(step);
    if (!(await OS_STEP[step]())) owed.push(step);
  }
  // G5: only when somebody has left. Never on a retry for the person the
  // record already names: any alert registration on the phone is then theirs.
  if (!retryOnly) {
    await releaseMemberTravelAlerts();
    attempted.push('travel-alerts-release');
  }
  const incoming = next.status === 'AUTHENTICATED' ? next.userId : null;
  const purge = new Set<string>(evidence.calendarOwed ?? []);
  // Sign-out only: a real prior member, affirmatively leaving.
  if (prev.status === 'AUTHENTICATED' && next.status === 'ANONYMOUS') purge.add(prev.userId);
  for (const memberId of purge) {
    if (memberId === incoming) {
      calendarOwed.push(memberId);
      continue;
    }
    if (!attempted.includes('calendar-purge')) attempted.push('calendar-purge');
    if (!(await tryPurgeScopedCalendarData(memberId))) calendarOwed.push(memberId);
  }
  return { attempted, owed, calendarOwed };
}

/**
 * The phase-2 pipeline. Exported for direct testing. Returns the steps it
 * attempted; `sweepForTransition` also says which of them failed.
 */
export async function runUserScopeCleanup(
  prev: ScopeState,
  next: ScopeState,
  evidence: CleanupEvidence = {},
): Promise<CleanupAction[]> {
  return (await sweepForTransition(prev, next, evidence)).attempted;
}

const DEPARTURE_STEPS: readonly OwedSweepStep[] = ['notifications-cancel', 'live-state-end'];
/** Flag-off departure steps that failed in this launch. Never stored. */
const departureOwed = new Set<OwedSweepStep>();

/**
 * Beta Sprint 001 — the pipeline while the isolation flag is OFF.
 *
 * With the flag off a transition reaches phase 2 only when a signed-in member
 * LEAVES (`userScope.resolveScope`, "a departure is a boundary"). This path
 * must destroy nothing stored: no WHOOP wipe, no calendar purge. What it does
 * is stop the departing member's reminders, Live Activity and Travel
 * flight-change alerts from carrying into the next person's session. Moment and Travel reminders are rebuilt by
 * their own sync; a Concierge reminder is not (see the Sprint 004 gaps).
 *
 * A cold start or a first sign-in departs nobody, so it cancels nothing. With
 * the flag off no owner is recorded either (the flag-off laws forbid any owner
 * marker and any storage I/O on this path), so a member who was replaced
 * while the app was closed is not detected here.
 *
 * C1: a step that fails here is remembered IN MEMORY ONLY (`departureOwed`)
 * and run again at the next signed-in or signed-out answer in this launch.
 * Nothing is stored, so closing the app forgets it; that is the same pinned
 * limit as the paragraph above.
 */
export async function runMemberDepartureCleanup(
  prev: ScopeState,
  next: ScopeState,
): Promise<CleanupAction[]> {
  if (prev.status !== 'AUTHENTICATED') return [];
  const departed =
    next.status === 'ANONYMOUS' ||
    (next.status === 'AUTHENTICATED' && next.userId !== prev.userId);
  if (!departed) return [];
  const performed = await runDepartureSteps(DEPARTURE_STEPS);
  // The record this reads names no member and is not stored data of theirs;
  // nothing of the member's is removed (see `travel/alertBinding.ts`). It is
  // run for this departure only and is never retried from here.
  await releaseMemberTravelAlerts();
  return [...performed, 'travel-alerts-release'];
}

async function runDepartureSteps(steps: readonly OwedSweepStep[]): Promise<CleanupAction[]> {
  for (const step of steps) {
    if (await OS_STEP[step]()) departureOwed.delete(step);
    else departureOwed.add(step);
  }
  return [...steps];
}

/**
 * Flag off: run again whatever an earlier departure in this launch could not
 * finish. Only on a real answer; an UNVERIFIABLE hop retries nothing. The
 * Travel alert release is not among them (see `releaseMemberTravelAlerts`).
 */
export async function retryOwedDepartureCleanup(next: ScopeState): Promise<CleanupAction[]> {
  if (next.status !== 'AUTHENTICATED' && next.status !== 'ANONYMOUS') return [];
  return runDepartureSteps(DEPARTURE_STEPS.filter((s) => departureOwed.has(s)));
}

/**
 * The isolated-build pipeline with its bookkeeping: read who the leftovers
 * belong to, clean if that is not the incoming person, then record the
 * outcome. The record is written only AFTER the sweep, so a sweep cut short
 * by the app being closed is repeated at the next launch, and it names the
 * incoming person as swept-for only when every step went through.
 */
export async function runIsolatedTransition(
  prev: ScopeState,
  next: ScopeState,
): Promise<CleanupAction[]> {
  if (next.status !== 'AUTHENTICATED' && next.status !== 'ANONYMOUS') return [];
  const record = await readDeviceSweepRecord();
  const outcome = await sweepForTransition(prev, next, record);
  await recordDeviceSweep(
    next.status === 'AUTHENTICATED' ? next.userId : null,
    outcome.owed,
    outcome.calendarOwed,
  );
  return outcome.attempted;
}

let wired = false;
/** One transition's cleanup finishes before the next one's starts. */
let chain: Promise<unknown> = Promise.resolve();
const inOrder = <T,>(work: () => Promise<T>): Promise<T> => {
  const run = chain.then(work, work);
  chain = run.catch(() => undefined);
  return run;
};

/** Idempotent — call once from ClerkAuthBridge when isolation is enabled. */
export function wireUserScopeCleanup(): void {
  if (wired) return;
  wired = true;
  registerScopeCleanup((prev, next) =>
    inOrder(() =>
      isScopeIsolationEnabled()
        ? runIsolatedTransition(prev, next)
        : runMemberDepartureCleanup(prev, next),
    ),
  );
  // Beta Sprint 004 — a cold start that finds nobody signed in.
  //
  // The coordinator runs phase 2 only when the storage namespace changes, and
  // "not answered yet" → "signed out" changes none. So a phone that was closed
  // while a member was signed in, and reopens signed out, kept that member's
  // reminders and Live Activity until somebody signed in. In an isolated build
  // that answer is swept here. A transition the coordinator does handle moves
  // the generation, and is left to it.
  //
  // C1: with the flag off, the same listener retries a departure step that
  // failed earlier in this launch. It reads and writes nothing.
  let seenGeneration = getUserScopeGeneration();
  subscribeScopeState((next) => {
    const generation = getUserScopeGeneration();
    const handledByCoordinator = generation !== seenGeneration;
    seenGeneration = generation;
    if (handledByCoordinator) return;
    if (next.status !== 'AUTHENTICATED' && next.status !== 'ANONYMOUS') return;
    if (!isScopeIsolationEnabled()) {
      if (departureOwed.size === 0) return;
      void inOrder(() => retryOwedDepartureCleanup(next)).catch(() => undefined);
      return;
    }
    if (next.status !== 'ANONYMOUS') return;
    void inOrder(() => runIsolatedTransition({ status: 'UNRESOLVED' }, next)).catch(() => undefined);
  });
}

/** TEST/OBSERVABILITY ONLY: resolves when every queued cleanup has finished. */
export function memberCleanupSettled(): Promise<void> {
  return chain.then(() => undefined);
}

/** TEST-ONLY. */
export function __resetUserScopeCleanupForTests(): void {
  wired = false;
  chain = Promise.resolve();
  deps = DEFAULT_DEPS;
  departureOwed.clear();
  stepDeadlineMs = SWEEP_STEP_DEADLINE_MS;
}

/** TEST-ONLY: how long a sweep step may take before it counts as failed. */
export function __setSweepStepDeadlineMsForTests(ms: number): void {
  stepDeadlineMs = ms;
}

/** TEST-ONLY: stand in for the OS so a test can see each step. */
export function __setDeviceCleanupDepsForTests(next: Partial<DeviceCleanupDeps>): void {
  deps = { ...DEFAULT_DEPS, ...next };
}
