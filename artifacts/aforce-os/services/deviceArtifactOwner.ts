/**
 * Who the OS-level leftovers on this phone belong to.
 *
 * Reminders and the Live Activity live in the operating system, not in the
 * app's storage, so key namespacing cannot separate them. The sign-out sweep
 * (`userScopeCleanup`) removes them when a member leaves. This record lets the
 * sweep tell two launches apart that look identical in memory:
 *
 *   - the same member reopening the app  → their own reminders must survive;
 *   - a different person on this phone   → the last member's must not.
 *
 * It answers one question only: for whom was this phone last swept. It says
 * nothing about who owns any stored data and is never used to read, assign or
 * move a record.
 *
 * WRITTEN ONLY IN A BUILD THAT ISOLATES STORAGE. With the isolation flag off
 * the laws in `accountSwitchIsolation.test.ts` forbid any owner marker and any
 * storage I/O on a sign-in, so this module reads nothing and writes nothing
 * there, and reports "not known".
 *
 * Three answers, and "not known" is not "nobody": a missing or unreadable
 * record (a first launch of this build, a failed read) always leads the sweep
 * to clean.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isScopeIsolationEnabled } from './userScope';

export const DEVICE_ARTIFACT_OWNER_KEY = 'aforce.deviceArtifacts.sweptFor.v1';

export type DeviceArtifactOwner =
  /** The phone was last swept for this member. */
  | { readonly kind: 'member'; readonly memberId: string }
  /** The phone was last swept with nobody signed in. */
  | { readonly kind: 'nobody' }
  /** No usable record. Treated as "clean". */
  | { readonly kind: 'unknown' };

export const UNKNOWN_ARTIFACT_OWNER: DeviceArtifactOwner = { kind: 'unknown' };

export async function readDeviceArtifactOwner(): Promise<DeviceArtifactOwner> {
  if (!isScopeIsolationEnabled()) return UNKNOWN_ARTIFACT_OWNER;
  try {
    const raw = await AsyncStorage.getItem(DEVICE_ARTIFACT_OWNER_KEY);
    if (raw === null) return UNKNOWN_ARTIFACT_OWNER;
    const parsed = JSON.parse(raw) as { v?: unknown; member?: unknown };
    if (parsed === null || typeof parsed !== 'object' || parsed.v !== 1) return UNKNOWN_ARTIFACT_OWNER;
    if (parsed.member === null) return { kind: 'nobody' };
    if (typeof parsed.member === 'string' && parsed.member.length > 0) {
      return { kind: 'member', memberId: parsed.member };
    }
    return UNKNOWN_ARTIFACT_OWNER;
  } catch {
    return UNKNOWN_ARTIFACT_OWNER;
  }
}

/**
 * Record who the phone has just been swept for. If the record cannot be
 * written it is removed instead, so a stale answer is never left behind to be
 * trusted at the next launch.
 */
export async function recordDeviceArtifactOwner(memberId: string | null): Promise<void> {
  if (!isScopeIsolationEnabled()) return;
  try {
    await AsyncStorage.setItem(DEVICE_ARTIFACT_OWNER_KEY, JSON.stringify({ v: 1, member: memberId }));
  } catch {
    try {
      await AsyncStorage.removeItem(DEVICE_ARTIFACT_OWNER_KEY);
    } catch {
      // Nothing more can be done. See the Sprint 004 readiness note: a record
      // that can be neither written nor removed is only consulted at a cold
      // start, and every in-process change of member sweeps regardless.
    }
  }
}
