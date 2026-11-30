/**
 * Whether the member has dismissed Home's one-time Profile tip ("Your profile
 * lives here."). Kept on this device under the member's account scope; never
 * sent anywhere. Founder demo v7.1, docs/visual-parity/v7-1 slice S1.
 *
 * Reads fail closed to "seen", so a storage error never nags the member.
 * Dismissing is idempotent: the same single key is written each time.
 */
import { scopedStorage } from './scopedStorage';

export const HOME_PROFILE_TIP_KEY = '@aforce/homeProfileTipSeen';

export async function readHomeProfileTipSeen(): Promise<boolean> {
  try {
    return (await scopedStorage.getItem(HOME_PROFILE_TIP_KEY)) === '1';
  } catch {
    return true;
  }
}

export async function markHomeProfileTipSeen(): Promise<void> {
  try {
    await scopedStorage.setItem(HOME_PROFILE_TIP_KEY, '1');
  } catch {
    // best-effort: the tip is hidden for this session either way
  }
}
