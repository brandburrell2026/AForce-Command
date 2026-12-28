import { scheduleOutsideQuiet } from './quietDelivery';
import { captureScope, isScopeCurrent } from './scopedWriteQueue';
/**
 * Push notifications — native bridge for the Day 0/1/3/7 cadence.
 *
 * Spec Rule #10 keeps the cadence and copy identical to the in-app
 * banner. This module is the smallest possible OS-level bridge:
 *   - prime the local-notification permission once (no spammy prompt)
 *   - configure the foreground handler so banners surface while the
 *     app is open (we still rely on the in-app banner for UI parity)
 *   - schedule one local notification per not-yet-delivered cadence
 *     day; cancel a slot when the in-app banner records delivery
 *
 * No remote push, no device-token registration, no marketing copy —
 * everything stays on-device; copy arrives on the guarded slots from
 * `deriveScheduledNotifications` (the one Decision-Guard-judged source).
 *
 * Web + simulator: every call no-ops cleanly so the in-app banner
 * remains the only visible surface there.
 */
import { Platform } from 'react-native';

import {
  deriveScheduledNotifications,
  type NotificationDay,
  type NotificationDelivery,
} from './notifications';

const SLOT_TAG_PREFIX = 'aforce.cadence.day';

function slotTag(day: NotificationDay): string {
  return `${SLOT_TAG_PREFIX}${day}`;
}

/**
 * Lazy-load `expo-notifications`. The package only ships a working
 * native module on iOS/Android; on web every API throws. We swallow
 * the import failure so callers can run unconditionally.
 */
async function loadNotifications(): Promise<typeof import('expo-notifications') | null> {
  if (Platform.OS === 'web') return null;
  try {
    return await import('expo-notifications');
  } catch {
    return null;
  }
}

let handlerConfigured = false;

/**
 * Prime the foreground handler exactly once. Without this, iOS
 * silently drops banners while the app is in the foreground, which
 * would make the cadence feel broken to anyone testing.
 */
export async function ensureForegroundHandler(): Promise<void> {
  if (handlerConfigured) return;
  const Notif = await loadNotifications();
  if (!Notif) return;
  Notif.setNotificationHandler({
    handleNotification: async notification => {
      const { ordinaryDeliveryBlocked: quietMomentActive } = await import('./quietDelivery');
      if (quietMomentActive() && notification.request.content.data?.kind !== 'safety') {
        return {shouldShowBanner:false,shouldShowList:false,shouldPlaySound:false,shouldSetBadge:false};
      }
      const data=notification.request.content.data;
      if(data?.kind==='travel.status.v2'||data?.kind==='travel.preparation.v2'){
        const {getScopeState}=await import('@/services/userScope');const identity=getScopeState();
        const member=identity.status==='AUTHENTICATED'?identity.userId:null;
        let allowed=false;
        if(data.kind==='travel.status.v2'){
          // Sent by the server. It carries no member id; the phone checks it
          // against whoever is signed in (services/travel/alertBinding.ts).
          const {isTravelAlertForMember}=await import('@/services/travel/alertBindingRuntime');
          allowed=await isTravelAlertForMember(data,member).catch(()=>false);
        }else if(member){
          // Scheduled on this phone; never leaves it.
          const Crypto=await import('expo-crypto');
          allowed=data.ownerHash===await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,member);
        }
        if(!allowed)return {shouldShowBanner:false,shouldShowList:false,shouldPlaySound:false,shouldSetBadge:false};
      }
      return ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
    },
  });
  handlerConfigured = true;
}

/**
 * Prime the OS permission. Returns true when granted, false on web
 * / denied / simulator. Safe to call repeatedly — `expo-notifications`
 * remembers the prior answer and won't reprompt.
 */
export async function primePushPermission(): Promise<boolean> {
  const Notif = await loadNotifications();
  if (!Notif) return false;
  await ensureForegroundHandler();
  try {
    // PermissionResponse fields (status / granted / canAskAgain) come
    // through `expo`'s re-exported type; in this TS resolution the
    // shape narrows to NotificationPermissionsStatus only, so we read
    // through an interface that matches the runtime contract.
    interface PermShape {
      status?: string;
      granted?: boolean;
      canAskAgain?: boolean;
    }
    const current = (await Notif.getPermissionsAsync()) as unknown as PermShape;
    if (current.granted || current.status === 'granted') return true;
    if (current.canAskAgain === false) return false;
    const next = (await Notif.requestPermissionsAsync()) as unknown as PermShape;
    return !!(next.granted || next.status === 'granted');
  } catch {
    return false;
  }
}

/**
 * Schedule local notifications for every cadence day whose `dueAt`
 * has not yet passed and which has not yet been delivered. Idempotent:
 * cancels any existing AForce-tagged schedule first so re-seeding the
 * snapshot (e.g. after a sign-out / sign-in) doesn't double-fire.
 */
export async function scheduleCadenceNotifications(
  startAtIso: string,
  delivered: ReadonlyArray<NotificationDelivery>,
): Promise<void> {
  // The cadence belongs to the member who was signed in when this was called.
  // If they leave while it runs, the sign-out sweep cancels their reminders;
  // nothing may be added after it.
  const scope = captureScope();
  const Notif = await loadNotifications();
  if (!Notif) return;
  const granted = await primePushPermission();
  if (!granted || !isScopeCurrent(scope)) return;

  // Wipe existing AForce-tagged schedules so we can resync from
  // scratch. We only touch our own identifiers (`aforce.cadence.dayN`).
  try {
    const existing = await Notif.getAllScheduledNotificationsAsync();
    await Promise.all(
      existing
        .filter((s) => s.identifier?.startsWith(SLOT_TAG_PREFIX))
        .map((s) => Notif.cancelScheduledNotificationAsync(s.identifier!).catch(() => {})),
    );
  } catch {
    // continue — scheduling below is the source of truth
  }

  if (!isScopeCurrent(scope)) return;
  const deliveredDays = new Set(delivered.map((d) => d.day));
  const now = Date.now();
  const slots = deriveScheduledNotifications(startAtIso);

  await Promise.all(
    slots.map(async (slot) => {
      if (deliveredDays.has(slot.day)) return;
      const dueMs = Date.parse(slot.dueAt);
      if (!Number.isFinite(dueMs)) return;
      // Past-due slots fire immediately so a user opening the app on
      // Day 4 still receives Day 3 (the in-app banner does the same).
      const seconds = Math.max(1, Math.round((dueMs - now) / 1000));
      try {
        const scheduled = await scheduleOutsideQuiet(() => Notif.scheduleNotificationAsync({
          identifier: slotTag(slot.day),
          content: {
            // Copy comes from the slot itself — deriveScheduledNotifications
            // is the ONE guarded copy source (Decision Guard judges every
            // slot there); re-reading the raw table here would be a second,
            // unguarded copy path (pinned in decisionGuardSeam.lock).
            title: slot.title,
            body: slot.body,
          },
          trigger: {
            type: Notif.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds,
            repeats: false,
          },
        }), () => isScopeCurrent(scope));
        // The member left while the OS was acknowledging this one: take it
        // back out, so it cannot fire in the next person's session.
        if (scheduled && !isScopeCurrent(scope)) {
          await Notif.cancelScheduledNotificationAsync(slotTag(slot.day));
        }
      } catch {
        // swallow — the in-app banner remains the source of truth
      }
    }),
  );
}

/**
 * Cancel the local notification for a single cadence day. Called by
 * the in-app banner when the user dismisses it, so the OS doesn't
 * fire a redundant copy a few minutes later.
 */
export async function cancelCadenceNotification(day: NotificationDay): Promise<void> {
  const Notif = await loadNotifications();
  if (!Notif) return;
  try {
    await Notif.cancelScheduledNotificationAsync(slotTag(day));
  } catch {
    // never user-facing
  }
}
