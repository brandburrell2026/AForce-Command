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
 *
 * A SWEEP THAT DID NOT FINISH IS NOT A SWEEP (Sprint 004, C1). When a step
 * fails, the record says so: who the sweep was for, which steps are still
 * owed, and whose calendar keys a sign-out still has to remove. That form is
 * written as version 2, which `readDeviceArtifactOwner` reports as "not
 * known", so nothing that asks only "who was this phone swept for" can read
 * an unfinished sweep as a finished one.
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

/** The sweep steps that reach the operating system or the secure store. */
export type OwedSweepStep = 'whoop-wipe' | 'notifications-cancel' | 'live-state-end';
const OWED_STEPS: readonly OwedSweepStep[] = ['whoop-wipe', 'notifications-cancel', 'live-state-end'];

/** No more departed members than this are remembered as owing a calendar purge. */
export const MAX_CALENDAR_OWED = 8;

export interface DeviceSweepRecord {
  /** Who the last sweep was run for. */
  readonly owner: DeviceArtifactOwner;
  /** Steps of that sweep that failed. Empty means it finished. */
  readonly owed: readonly OwedSweepStep[];
  /** Members who signed out and whose calendar keys could not be removed. */
  readonly calendarOwed: readonly string[];
}

export const UNKNOWN_SWEEP_RECORD: DeviceSweepRecord = {
  owner: UNKNOWN_ARTIFACT_OWNER,
  owed: [],
  calendarOwed: [],
};

const isMemberId = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

function parseOwner(member: unknown): DeviceArtifactOwner {
  if (member === null) return { kind: 'nobody' };
  if (isMemberId(member)) return { kind: 'member', memberId: member };
  return UNKNOWN_ARTIFACT_OWNER;
}

/**
 * The full record. Anything that does not parse exactly is "not known", with
 * every step owed by implication (an unknown owner always sweeps in full).
 */
export async function readDeviceSweepRecord(): Promise<DeviceSweepRecord> {
  if (!isScopeIsolationEnabled()) return UNKNOWN_SWEEP_RECORD;
  try {
    const raw = await AsyncStorage.getItem(DEVICE_ARTIFACT_OWNER_KEY);
    if (raw === null) return UNKNOWN_SWEEP_RECORD;
    const parsed = JSON.parse(raw) as { v?: unknown; member?: unknown; owed?: unknown; calendar?: unknown };
    if (parsed === null || typeof parsed !== 'object') return UNKNOWN_SWEEP_RECORD;
    if (parsed.v === 1) {
      const owner = parseOwner(parsed.member);
      return owner.kind === 'unknown' ? UNKNOWN_SWEEP_RECORD : { owner, owed: [], calendarOwed: [] };
    }
    if (parsed.v !== 2) return UNKNOWN_SWEEP_RECORD;
    const owner = parseOwner(parsed.member);
    if (owner.kind === 'unknown' || !Array.isArray(parsed.owed) || !Array.isArray(parsed.calendar)) {
      return UNKNOWN_SWEEP_RECORD;
    }
    if (!parsed.owed.every((s) => OWED_STEPS.includes(s as OwedSweepStep))) return UNKNOWN_SWEEP_RECORD;
    if (!parsed.calendar.every(isMemberId)) return UNKNOWN_SWEEP_RECORD;
    // A version-2 record with nothing owed is not one this build writes.
    if (parsed.owed.length === 0 && parsed.calendar.length === 0) return UNKNOWN_SWEEP_RECORD;
    return {
      owner,
      owed: OWED_STEPS.filter((s) => (parsed.owed as unknown[]).includes(s)),
      calendarOwed: [...new Set(parsed.calendar as string[])].slice(0, MAX_CALENDAR_OWED),
    };
  } catch {
    return UNKNOWN_SWEEP_RECORD;
  }
}

/** "Who was this phone swept for." An unfinished sweep answers "not known". */
export async function readDeviceArtifactOwner(): Promise<DeviceArtifactOwner> {
  const record = await readDeviceSweepRecord();
  return record.owed.length === 0 ? record.owner : UNKNOWN_ARTIFACT_OWNER;
}

async function writeRecord(body: unknown): Promise<void> {
  if (!isScopeIsolationEnabled()) return;
  try {
    await AsyncStorage.setItem(DEVICE_ARTIFACT_OWNER_KEY, JSON.stringify(body));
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

/**
 * Record who the phone has just been swept for. If the record cannot be
 * written it is removed instead, so a stale answer is never left behind to be
 * trusted at the next launch.
 */
export async function recordDeviceArtifactOwner(memberId: string | null): Promise<void> {
  await writeRecord({ v: 1, member: memberId });
}

/**
 * Record the outcome of a sweep. With nothing owed this is the plain
 * "swept for" record; otherwise it names what is still to be done. Same rule
 * as above when it cannot be written: removed, never left stale.
 */
export async function recordDeviceSweep(
  memberId: string | null,
  owed: readonly OwedSweepStep[],
  calendarOwed: readonly string[],
): Promise<void> {
  const calendar = [...new Set(calendarOwed.filter(isMemberId))].slice(-MAX_CALENDAR_OWED);
  if (owed.length === 0 && calendar.length === 0) return recordDeviceArtifactOwner(memberId);
  await writeRecord({ v: 2, member: memberId, owed: OWED_STEPS.filter((s) => owed.includes(s)), calendar });
}
