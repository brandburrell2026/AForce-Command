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
  readDeviceArtifactOwner,
  recordDeviceArtifactOwner,
  type DeviceArtifactOwner,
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
    return momentLiveActivityNative.end();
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

/** Exported for account deletion (`services/localAccountWipe.ts`). */
export async function wipeWhoopTokens(): Promise<void> {
  try {
    const mod = await deps.secureStore();
    const SecureStore = (mod as { default?: unknown }).default ?? mod;
    const api = SecureStore as { deleteItemAsync?(key: string): Promise<void> };
    if (typeof api.deleteItemAsync === 'function') {
      await api.deleteItemAsync(WHOOP_TOKEN_KEY);
    }
  } catch {
    // Best-effort: Expo Go / web has no SecureStore; nothing to wipe there.
  }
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

/**
 * Cancels every reminder this app scheduled for a member, and takes the ones
 * already delivered out of the notification centre.
 *
 * Exported for account deletion (`services/localAccountWipe.ts`).
 */
export async function cancelScopedNotifications(): Promise<void> {
  let Notif: {
    getAllScheduledNotificationsAsync?(): Promise<Array<{ identifier?: string }>>;
    cancelScheduledNotificationAsync?(id: string): Promise<void>;
    getPresentedNotificationsAsync?(): Promise<
      Array<{ request?: { identifier?: string; content?: { data?: unknown } } }>
    >;
    dismissNotificationAsync?(id: string): Promise<void>;
  };
  try {
    Notif = (await deps.notifications()) as typeof Notif;
  } catch {
    return; // notifications module unavailable (web/tests)
  }
  try {
    if (
      typeof Notif.getAllScheduledNotificationsAsync === 'function' &&
      typeof Notif.cancelScheduledNotificationAsync === 'function'
    ) {
      const scheduled = await Notif.getAllScheduledNotificationsAsync();
      await Promise.all(
        scheduled
          .filter((n) => isMemberTag(n.identifier))
          .map((n) => Notif.cancelScheduledNotificationAsync!(n.identifier!).catch(() => {})),
      );
    }
  } catch {
    // Best-effort. The delivered sweep below still runs.
  }
  try {
    if (
      typeof Notif.getPresentedNotificationsAsync === 'function' &&
      typeof Notif.dismissNotificationAsync === 'function'
    ) {
      const presented = await Notif.getPresentedNotificationsAsync();
      await Promise.all(
        presented
          .filter(
            (n) =>
              isMemberTag(n.request?.identifier) ||
              (typeof n.request?.identifier === 'string' && isMemberAlert(n)),
          )
          .map((n) => Notif.dismissNotificationAsync!(n.request!.identifier!).catch(() => {})),
      );
    }
  } catch {
    // best-effort
  }
}

/**
 * Ends the AFORCE Live Activity and drops the Apple Health diagnostics
 * capture. The activity carries no Moment data, but it does say "a Moment is
 * in progress", and that is the departing member's state: left running, it
 * sits on the Lock Screen through the next person's session, and a fresh
 * process adopts it as its own.
 */
export async function endMemberLiveState(): Promise<void> {
  try {
    await deps.endLiveActivity();
  } catch {
    // No native module in this build (Android, older iOS, tests).
  }
  try {
    await deps.clearHealthDiagnostics();
  } catch {
    // best-effort
  }
}

/**
 * G5: stop the departing member's Travel flight-change alerts reaching this
 * phone. Destroys nothing of the member's: their trips, their documents and
 * their account are untouched. They turn alerts on again when they return.
 */
export async function releaseMemberTravelAlerts(): Promise<void> {
  try {
    await deps.releaseTravelAlerts();
  } catch {
    // No travel module in this build, or no secure storage. Nothing was
    // registered from here, so there is nothing to release.
  }
}

/**
 * O-2: delete the SIGNING-OUT user's scoped calendar keys. `prev` is supplied
 * by the coordinator, so this addresses the departing member's keys directly
 * (`${base}:${prevUserId}`) rather than the incoming scope. Another user's
 * keys are untouched.
 */
async function purgeScopedCalendarData(prevUserId: string): Promise<void> {
  try {
    for (const base of CALENDAR_SCOPED_KEYS) {
      await AsyncStorage.removeItem(`${base}:${prevUserId}`);
    }
  } catch {
    // best-effort
  }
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

/** What the pipeline was told about who the OS-level leftovers belong to. */
export interface CleanupEvidence {
  /**
   * Who the reminders and the Live Activity on this phone were last cleared
   * for. Defaults to "not known", which always cleans.
   */
  readonly owner?: DeviceArtifactOwner;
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

/** The phase-2 pipeline. Exported for direct testing. */
export async function runUserScopeCleanup(
  prev: ScopeState,
  next: ScopeState,
  evidence: CleanupEvidence = {},
): Promise<CleanupAction[]> {
  // Only a real answer may destroy anything. An UNVERIFIABLE hop must not.
  if (next.status !== 'AUTHENTICATED' && next.status !== 'ANONYMOUS') return [];
  // Beta Sprint 004: the same member relaunching the app keeps their own
  // WHOOP link, reminders and Live Activity. Before this, every launch of an
  // isolated build swept all three.
  if (leftoversBelongToIncoming(prev, next, evidence.owner ?? UNKNOWN_ARTIFACT_OWNER)) return [];
  const performed: CleanupAction[] = [];
  await wipeWhoopTokens();
  performed.push('whoop-wipe');
  await cancelScopedNotifications();
  performed.push('notifications-cancel');
  await endMemberLiveState();
  performed.push('live-state-end');
  await releaseMemberTravelAlerts();
  performed.push('travel-alerts-release');
  // Sign-out only: a real prior member, affirmatively leaving.
  if (prev.status === 'AUTHENTICATED' && next.status === 'ANONYMOUS') {
    await purgeScopedCalendarData(prev.userId);
    performed.push('calendar-purge');
  }
  return performed;
}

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
  await cancelScopedNotifications();
  await endMemberLiveState();
  // The record this reads names no member and is not stored data of theirs;
  // nothing of the member's is removed (see `travel/alertBinding.ts`).
  await releaseMemberTravelAlerts();
  return ['notifications-cancel', 'live-state-end', 'travel-alerts-release'];
}

/**
 * The isolated-build pipeline with its bookkeeping: read who the leftovers
 * belong to, clean if that is not the incoming person, then record the
 * incoming person. The record is written only AFTER the sweep, so a sweep cut
 * short by the app being closed is repeated at the next launch.
 */
export async function runIsolatedTransition(
  prev: ScopeState,
  next: ScopeState,
): Promise<CleanupAction[]> {
  if (next.status !== 'AUTHENTICATED' && next.status !== 'ANONYMOUS') return [];
  const owner = await readDeviceArtifactOwner();
  const performed = await runUserScopeCleanup(prev, next, { owner });
  await recordDeviceArtifactOwner(next.status === 'AUTHENTICATED' ? next.userId : null);
  return performed;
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
  let seenGeneration = getUserScopeGeneration();
  subscribeScopeState((next) => {
    const generation = getUserScopeGeneration();
    const handledByCoordinator = generation !== seenGeneration;
    seenGeneration = generation;
    if (handledByCoordinator || next.status !== 'ANONYMOUS' || !isScopeIsolationEnabled()) return;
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
}

/** TEST-ONLY: stand in for the OS so a test can see each step. */
export function __setDeviceCleanupDepsForTests(next: Partial<DeviceCleanupDeps>): void {
  deps = { ...DEFAULT_DEPS, ...next };
}
