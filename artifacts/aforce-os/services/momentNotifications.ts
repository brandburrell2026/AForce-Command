import { captureScope, isScopeCurrent, type ScopeToken } from './scopedWriteQueue';
import { getScopeState, subscribeUserScope } from './userScope';
import { sanitizeMomentProposalPreferences, reduceMomentProposalPreference, type MomentProposalPreferences } from './momentProposalPreferences';
import { scheduleOutsideQuiet } from './quietDelivery';
/**
 * momentNotifications — AForce Moments prep notifications (Phase 3a, DR-010).
 *
 * Two layers, mirroring the Day-cadence pair (notifications.ts +
 * pushNotifications.ts):
 *   1. A PURE planner — `planMomentNotifications(moments, prefs, nowIso)` —
 *      fully deterministic and unit-tested. It enforces every DR-010
 *      interruption-budget constraint from config/hydroStateModel.ts:
 *      quiet hours, ≥60-min gap, daily cap, high/moderate importance only
 *      (unless the user opts into all), never past-due, never after the
 *      moment starts, prepared/started moments dropped.
 *   2. A native bridge — schedule/cancel via lazy expo-notifications with
 *      `aforce.moment.<id>` tags and wipe-own-tags idempotency. Local only;
 *      no remote push; no background execution; web/sim no-op.
 *
 * Copy is BEHAVIORAL ONLY (DR-010 constraint 1): moment title and time —
 * never a predicted value, score, or band. This stream is separate from the
 * Day-0/1/3/7 cadence; both caps bind independently.
 *
 * RP-3 (Wave 3, 2026-08-31): scheduled bodies carry NO hydration action.
 * A body frozen at plan time cannot track the LIVE canonical command, so a
 * stale mirror would be exactly the retained-advice defect the ruling
 * bans — the body states the moment's own start time instead (invariant,
 * cannot become false regardless of when the notification actually fires).
 * The planner's per-candidate guard STRUCTURAL check went with the action
 * it existed to judge; the sync bridge still runs the guard's deliverable-
 * copy check on the rendered title/body beside the §42 scan — fail-closed
 * drop, never reworded. Pinned by
 * components/moments/__tests__/momentsDecisionGuard.test.ts and the
 * wiring lock in store/__tests__/decisionGuardSeam.lock.test.ts.
 */
import { Platform } from 'react-native';
import { getMomentsState } from './momentsStore';
import { consumerCopyBlocked } from '@/utils/intelligence/languageGate/runtimeClaimScan';
import { evaluateDeliverableCopy, evaluateDeliverableLabel } from '@/utils/intelligence/decisionGuard';
import { scopedStorage } from './scopedStorage';

import type { Moment } from '@/types/moments';
import { buildRecommendation } from '@/services/momentRecommendation';
import {
  MOMENT_NOTIFY_MAX_PER_DAY,
  MOMENT_NOTIFY_MIN_GAP_MIN,
  MOMENT_NOTIFY_QUIET_START_HOUR,
  MOMENT_NOTIFY_QUIET_END_HOUR,
  MOMENT_NOTIFY_LEAD_PRESETS_MIN,
} from '@/config/hydroStateModel';

const TAG_PREFIX = 'aforce.moment.';
const PREFS_KEY = '@aforce/momentNotifyPrefs';
const MIN_MS = 60_000;

export type MomentNotifyMode = 'important' | 'all';

export interface MomentNotifyPrefs {
  mode: MomentNotifyMode;
  /** Minutes before the moment start; null = fire at prep-window start. */
  leadMin: number | null;
  /** Phase 4 (DR-012): feedback-tuned lead. Requires moments_learning_enabled;
   *  when true, leadMin is ignored and the window start shifts by the
   *  bounded per-type adjustment. */
  adaptive?: boolean;
  /**
   * Whether a notification may show the Moment's own title. Off unless the
   * member turns it on: a title can be sensitive ("Oncology follow-up") and a
   * notification is read on the lock screen by whoever is near the phone.
   * When false the title is the generic `moments.notify.title_private`.
   */
  showTitles?: boolean;
  preparationProposals?: MomentProposalPreferences;
}

export const DEFAULT_MOMENT_NOTIFY_PREFS: MomentNotifyPrefs = {
  mode: 'important',
  leadMin: null,
  adaptive: false,
  showTitles: false,
};

export interface PlannedMomentNotification {
  momentId: string;
  tag: string;
  fireAtIso: string;
  /** i18n keys + params — resolved to strings at schedule time. */
  titleKey: string;
  titleParams: Record<string, string | number>;
  bodyKey: string;
  bodyParams: Record<string, string | number>;
}

function isQuietHour(date: Date): boolean {
  const h = date.getHours();
  // Window wraps midnight (22:00 → 07:00).
  return h >= MOMENT_NOTIFY_QUIET_START_HOUR || h < MOMENT_NOTIFY_QUIET_END_HOUR;
}

function clockLabel(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(
    new Date(iso),
  );
}

function localDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * PURE: decide which prep notifications may fire, applying every DR-010
 * guardrail. Output is chronological.
 */
export function planMomentNotifications(
  moments: readonly Moment[],
  prefs: MomentNotifyPrefs,
  nowIso: string,
  /** DR-012 per-type lead adjustments (minutes; + = earlier). Applied ONLY
   *  when prefs.adaptive; every DR-010 guardrail still applies after. */
  adjustments?: Partial<Record<Moment['type'], number>>,
): PlannedMomentNotification[] {
  const nowMs = Date.parse(nowIso);
  const candidates = [...moments]
    .filter((m) => !m.preparedAtIso && !m.preparation?.cancelledAtIso) // already prepared → no ping
    .filter((m) => Date.parse(m.startAtIso) > nowMs) // started → never
    .filter((m) => (prefs.mode === 'important' ? m.importance !== 'low' : true))
    .sort((a, b) => Date.parse(a.startAtIso) - Date.parse(b.startAtIso));

  const planned: PlannedMomentNotification[] = [];
  const perDay = new Map<string, number>();
  let lastFireMs = Number.NEGATIVE_INFINITY;

  for (const m of candidates) {
    const startMs = Date.parse(m.startAtIso);
    const rec = buildRecommendation(m, {}, nowIso);
    const windowStartMs = Date.parse(rec.prepWindowStartIso);
    let fireMs =
      prefs.adaptive === true
        ? windowStartMs - (adjustments?.[m.type] ?? 0) * MIN_MS
        : prefs.leadMin != null
          ? startMs - prefs.leadMin * MIN_MS
          : windowStartMs;
    if (fireMs <= nowMs) continue; // never fire past-due prep
    if (fireMs >= startMs) fireMs = windowStartMs; // lead beyond start → window
    if (isQuietHour(new Date(fireMs))) continue; // quiet hours: drop, don't shift
    if (fireMs - lastFireMs < MOMENT_NOTIFY_MIN_GAP_MIN * MIN_MS) continue;
    const dayKey = localDayKey(fireMs);
    const dayCount = perDay.get(dayKey) ?? 0;
    if (dayCount >= MOMENT_NOTIFY_MAX_PER_DAY) continue;
    // RP-3 (Wave 3, 2026-08-31 — conscious repin of the old Decision
    // Guard qualification step): scheduled notifications are CONTEXT-ONLY.
    // The planner deliberately builds its rec with NO canonical command —
    // a body frozen at schedule time cannot faithfully mirror the LIVE
    // command, and a stale mirror is exactly the retained-advice defect
    // ruling RP-3 bans. So the notification carries the prep window, never
    // a hydration action; the old per-candidate evaluateMomentAction check
    // had nothing left to judge and was removed with it. Rendered-copy
    // judgment (§42 + label/copy guard) still runs at the sync seam below.
    //
    // The body states the moment's OWN start time (Wave-3 review, same
    // date): the first version said "Prep window open until {{time}}",
    // frozen at PLAN time — but fireMs is lead-preset/adaptive-driven, not
    // window-bounded, so it could fire before the window opened or after it
    // closed, asserting a present-tense claim that was false at delivery.
    // Start time is invariant regardless of when the notification actually
    // fires — no fire position can falsify it.

    const minutesUntil = Math.round((startMs - fireMs) / MIN_MS);
    planned.push({
      momentId: m.id,
      tag: `${TAG_PREFIX}${m.id}`,
      fireAtIso: new Date(fireMs).toISOString(),
      // Private by default: the Moment's title leaves the app only when the
      // member has asked for it (`showTitles`). The private title carries no
      // member-entered text at all.
      ...(prefs.showTitles === true
        ? { titleKey: 'moments.notify.title', titleParams: { title: m.title, minutes: minutesUntil } }
        : { titleKey: 'moments.notify.title_private', titleParams: { minutes: minutesUntil } }),
      bodyKey: 'moments.notify.body_starts_at',
      bodyParams: { time: clockLabel(m.startAtIso) },
    });
    perDay.set(dayKey, dayCount + 1);
    lastFireMs = fireMs;
  }
  return planned;
}

// ─── Prefs persistence (best-effort, defaults on any failure) ─────────────

async function readMomentNotifyPrefs(): Promise<MomentNotifyPrefs> {
  const raw = await scopedStorage.getItem(PREFS_KEY);
  if (!raw) return DEFAULT_MOMENT_NOTIFY_PREFS;
  const parsed = JSON.parse(raw) as Partial<MomentNotifyPrefs>;
  const lead = parsed.leadMin;
  return {
    mode: parsed.mode === 'all' ? 'all' : 'important',
    adaptive: parsed.adaptive === true,
    showTitles: parsed.showTitles === true,
    preparationProposals: sanitizeMomentProposalPreferences(
      parsed.preparationProposals,
    ),
    leadMin:
      typeof lead === 'number' &&
      (MOMENT_NOTIFY_LEAD_PRESETS_MIN as readonly number[]).includes(lead)
        ? lead
        : null,
  };
}

export async function getMomentNotifyPrefs(): Promise<MomentNotifyPrefs> {
  try {
    return await readMomentNotifyPrefs();
  } catch {
    return DEFAULT_MOMENT_NOTIFY_PREFS;
  }
}

let preferenceQueue: Promise<unknown> = Promise.resolve();
const preferenceListeners = new Set<() => void>();
export function subscribeMomentPreferences(listener: () => void): () => void {
  preferenceListeners.add(listener);
  return () => preferenceListeners.delete(listener);
}
function preferenceChange() {
  for (const listener of preferenceListeners) listener();
}
subscribeUserScope(preferenceChange);
function mutateMomentPreferences(
  update: (current: MomentNotifyPrefs) => MomentNotifyPrefs,
  authenticated = false,
): Promise<void> {
  const token = captureScope();
  const run = async () => {
    if (
      !isScopeCurrent(token) ||
      (authenticated && getScopeState().status !== 'AUTHENTICATED')
    )
      throw new Error('Account changed.');
    const current = await readMomentNotifyPrefs();
    if (!isScopeCurrent(token)) throw new Error('Account changed.');
    const next = update(current);
    if (next === current) return;
    await scopedStorage.setItem(PREFS_KEY, JSON.stringify(next));
    if (!isScopeCurrent(token)) throw new Error('Account changed.');
    preferenceChange();
  };
  const result = preferenceQueue.catch(() => undefined).then(run);
  preferenceQueue = result.catch(() => undefined);
  return result;
}
export async function setMomentNotifyPrefs(
  prefs: MomentNotifyPrefs,
): Promise<void> {
  // A settings card may hold an older snapshot: never erase newer preparation choices.
  try {
    await mutateMomentPreferences((current) => ({
      ...prefs,
      preparationProposals: current.preparationProposals,
    }));
  } catch {
    /* legacy best-effort contract */
  }
}
export async function getMomentProposalPreferences(): Promise<MomentProposalPreferences> {
  return sanitizeMomentProposalPreferences(
    (await readMomentNotifyPrefs()).preparationProposals,
  );
}
export function recordMomentProposal(
  moment: Moment,
  outcome: 'shown' | 'accepted' | 'declined',
  neverType = false,
): Promise<void> {
  return mutateMomentPreferences((current) => {
    const old = sanitizeMomentProposalPreferences(current.preparationProposals);
    const next = reduceMomentProposalPreference(
      old,
      moment,
      outcome,
      neverType,
    );
    return next === old ? current : { ...current, preparationProposals: next };
  }, true);
}

/** Restore suggestions without re-showing occurrences already presented. */
export function allowMomentPreparationSuggestions(): Promise<void> {
  return mutateMomentPreferences((current) => {
    const old = sanitizeMomentProposalPreferences(current.preparationProposals);
    return {
      ...current,
      preparationProposals: {
        ...old,
        neverTypes: [],
        suggestionsAllowedAtIso: new Date().toISOString(),
      },
    };
  }, true);
}

// ─── Native bridge (lazy, web/sim no-op — pushNotifications.ts pattern) ──

async function loadNotifications(): Promise<typeof import('expo-notifications') | null> {
  if (Platform.OS === 'web') return null;
  try {
    return await import('expo-notifications');
  } catch {
    return null;
  }
}

/**
 * Idempotent re-sync: wipe every `aforce.moment.*` scheduled notification,
 * then schedule the current plan. `translate` resolves i18n at schedule time
 * (scheduled content is static).
 */
export async function syncMomentNotifications(
  plan: PlannedMomentNotification[],
  translate: (key: string, params?: Record<string, string | number>) => string,
  // The scope the plan was built under. A caller that built the plan across
  // awaits passes its own capture; otherwise it is taken here, before the
  // first await.
  scope: ScopeToken = captureScope(),
): Promise<void> {
  const Notif = await loadNotifications();
  if (!Notif) return;
  try {
    // The plan holds one member's Moments. If that member left while this was
    // waiting, the sign-out sweep owns the scheduler: add nothing after it.
    if (!isScopeCurrent(scope)) return;
    const existing = await Notif.getAllScheduledNotificationsAsync();
    if (!isScopeCurrent(scope)) return;
    await Promise.all(
      existing
        .filter((n) => n.identifier.startsWith(TAG_PREFIX))
        .map((n) => Notif.cancelScheduledNotificationAsync(n.identifier)),
    );
    for (const p of plan) {
      const title = translate(p.titleKey, p.titleParams);
      const body = translate(p.bodyKey, p.bodyParams);
      // S1-4: OS-channel copy runs through the same §42 seam as the
      // other emit paths (speak/tts/scan/overlays). Fail closed — a
      // blocked line means the notification is skipped, not reworded
      // here. This adds NO new command authority: the copy is the
      // existing Moments plan's, only scanned.
      if (consumerCopyBlocked(title) || consumerCopyBlocked(body)) continue;
      // DECISION GUARD delivery backstop: the §42 scan above catches
      // block-severity language; the guard adds its dose-bound and
      // commercial-steering checks on the RENDERED strings — member-
      // authored moment titles are untrusted free text interpolated into
      // this copy. Same fail-closed contract: skip, never reword.
      if (
        evaluateDeliverableLabel(title).verdict === 'blocked' ||
        evaluateDeliverableCopy(body).verdict === 'blocked'
      ) {
        continue;
      }
      const isCurrent = () => isScopeCurrent(scope) && !getMomentsState().moments.find(m => m.id === p.momentId)?.preparation?.cancelledAtIso && Date.parse(p.fireAtIso) > Date.now();
      const scheduled = await scheduleOutsideQuiet(() => Notif.scheduleNotificationAsync({
        identifier: p.tag,
        content: {
          title,
          body,
          sound: false,
        },
        trigger: {
          type: Notif.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: Math.max(1, Math.round((Date.parse(p.fireAtIso) - Date.now()) / 1000)),
        },
      }), isCurrent);
      // A cancellation (or the member leaving) can land while the native API
      // is acknowledging a schedule. Remove that late acknowledgement instead
      // of resurrecting it.
      if (scheduled && !isCurrent()) await Notif.cancelScheduledNotificationAsync(scheduled);
      if (!isScopeCurrent(scope)) return;
    }
  } catch {
    // Never let notification plumbing break the app.
  }
}

/** Cancel one moment's prep notification (I'M READY / delete). */
export async function cancelMomentNotification(momentId: string): Promise<void> {
  const Notif = await loadNotifications();
  if (!Notif) return;
  try {
    await Notif.cancelScheduledNotificationAsync(`${TAG_PREFIX}${momentId}`);
  } catch {
    // best-effort
  }
}
