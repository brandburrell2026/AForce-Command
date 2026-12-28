/**
 * The real phone behind `alertBinding.ts` (Beta Sprint 004, gap G5): secure
 * storage, the notification module, the release request, and the points at
 * which a queued release is retried.
 */
import { AppState, Platform } from 'react-native';
import { API_BASE } from '@/lib/apiBase';
import { getScopeState, getUserScopeGeneration } from '@/services/userScope';
import {
  TravelAlertsRefused,
  createTravelAlertBinding,
  travelAlertIsForMember,
  type AlertBindingDeps,
} from './alertBinding';
import { travelStorage } from './storage';

async function digest(value: string): Promise<string> {
  const Crypto = await import('expo-crypto');
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value);
}

/**
 * Takes this phone off remote notifications.
 *
 * Two steps, and the first is easy to miss. Fetching a push token switches on
 * the notification module's own "keep the token registered" setting, which
 * registers the phone again at the next launch. That is switched off first;
 * otherwise the unregistration below lasts only until the app is reopened.
 *
 * Flight-change alerts are the only remote notification this app receives.
 * Reminders are scheduled on the phone and are not affected.
 */
async function unregisterPush(): Promise<void> {
  if (Platform.OS === 'web') return;
  const N = await import('expo-notifications');
  await N.setAutoServerRegistrationEnabledAsync(false);
  await N.unregisterForNotificationsAsync();
}

/** No sign-in and no member in the request: a device id and two digests. */
async function sendRelease(body: { deviceId: string; proof: string; binding: string }): Promise<boolean> {
  const response = await fetch(`${API_BASE}/travel/intelligence/device/release`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId: body.deviceId, proof: body.proof, binding: body.binding }),
  });
  if (!response.ok) return false;
  const value = (await response.json().catch(() => null)) as { released?: unknown } | null;
  return value?.released === true;
}

const deps: AlertBindingDeps = {
  storage: travelStorage,
  digest,
  now: () => Date.now(),
  unregisterPush,
  sendRelease,
};

export const travelAlerts = createTravelAlertBinding(deps);

let timer: ReturnType<typeof setTimeout> | null = null;
function retryLater(ms: number | null): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (ms === null) return;
  // Only while the app is open. A closed app retries at its next launch.
  timer = setTimeout(() => {
    timer = null;
    void retryQueuedTravelAlertReleases();
  }, Math.max(1000, ms));
}

/** Sends any queued release that is due. Never throws. */
export async function retryQueuedTravelAlertReleases(): Promise<void> {
  try {
    retryLater((await travelAlerts.flush()).retryInMs);
  } catch {
    // best-effort; the queue is still on the phone
  }
}

/** The sign-out sweep's step (`userScopeCleanup`). Never throws. */
export async function releaseTravelAlertsForDeparture(): Promise<void> {
  retryLater((await travelAlerts.releaseForDeparture()).retryInMs);
}

let started = false;
/**
 * Retries queued releases at launch and each time the app comes forward.
 * Idempotent. It reads the queue; it does nothing when the queue is empty.
 */
export function startTravelAlertReleaseRetry(): void {
  if (started) return;
  started = true;
  void retryQueuedTravelAlertReleases();
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void retryQueuedTravelAlertReleases();
  });
}

/**
 * Turns flight-change alerts on for the member who asked.
 *
 * Getting a push token takes a permission prompt and a network round trip.
 * The member can sign out, or be replaced, while it is in progress, and the
 * registration would then be made for someone who has left. So the member is
 * checked again after the token arrives and again after the request settles.
 * If they have gone, the phone is taken off remote notifications again
 * (fetching the token put it back on) and the registration is released.
 *
 * Beta Sprint 005: the request also carries `replaces`, the registrations
 * this phone knew about when the request was written. If the phone or the
 * server refuses (`TravelAlertsRefused`), nothing was registered for this
 * member, so the phone is taken off remote notifications again: whoever does
 * hold the registration must not have their alerts shown here.
 */
export async function enableTravelAlerts<T>(
  member: string,
  getRegistration: () => Promise<{ deviceId: string; token: string } & T>,
  post: (
    registration: { deviceId: string; token: string } & T & { replaces: readonly string[] },
  ) => Promise<unknown>,
): Promise<void> {
  const generation = getUserScopeGeneration();
  const stillHere = () => {
    const scope = getScopeState();
    return (
      getUserScopeGeneration() === generation && scope.status === 'AUTHENTICATED' && scope.userId === member
    );
  };
  if (!stillHere()) throw new Error('Sign in again.');
  let registration: { deviceId: string; token: string } & T;
  try {
    registration = await getRegistration();
  } catch (error) {
    if (!stillHere()) await releaseTravelAlertsForDeparture();
    throw error;
  }
  if (!stillHere()) {
    await releaseTravelAlertsForDeparture();
    throw new Error('Account changed.');
  }
  let replaces: readonly string[];
  try {
    ({ replaces } = await travelAlerts.begin(member, registration.deviceId, registration.token));
  } catch (error) {
    if (error instanceof TravelAlertsRefused) await unregisterPush().catch(() => undefined);
    throw error;
  }
  try {
    await post({ ...registration, replaces });
  } catch (error) {
    if (error instanceof TravelAlertsRefused) await unregisterPush().catch(() => undefined);
    throw error;
  } finally {
    if (!stillHere()) await releaseTravelAlertsForDeparture();
  }
}

/** For the notification handler and the tap handler. */
export const isTravelAlertForMember = (data: unknown, member: string | null | undefined) =>
  travelAlertIsForMember(data, member, deps);
