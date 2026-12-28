/**
 * After the server confirms an account is deleted, remove that member's data
 * from this phone (decision D5, Brandon 2026-11-29): only this member's data,
 * plus the old shared keys while per-user storage is off. Never all app
 * storage, so another member who uses this phone keeps their data.
 *
 * What goes:
 *   - Every AsyncStorage key in this member's namespace (`${base}:${userId}`,
 *     the `scopedStorage` form). AsyncStorage can list its keys, so nothing
 *     has to be named in advance.
 *   - This member's encrypted keys (`${base}.${userId}`) for every
 *     `scopedSecureKV` base. SecureStore cannot list its keys, so the bases
 *     are named in `SCOPED_SECURE_BASES`; a test fails if a new
 *     `scopedSecureKV` caller adds a base that is not named there.
 *   - While per-user storage is OFF, the member's data sits under the old
 *     shared keys instead: `MIGRATED_GLOBAL_KEYS` and the bare secure bases.
 *     Those go too, because they belong to the person deleting.
 *   - This member's Gentle Hydration preference (`DIRECT_MEMBER_SECURE_BASES`).
 *   - Every trainer cache, the WHOOP token, every reminder scheduled for a
 *     member (Moment, cadence, Concierge, Travel).
 *
 * Never throws. Returns what it could not remove, so a partial clear is
 * known rather than hidden; it is never a reason to keep the member signed in.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { PROFILE_IDENTITY_KEY } from '@/store/app/constants';
import { MIGRATED_GLOBAL_KEYS } from './userScope';

/** Every base passed to `scopedSecureKV`. Kept in step by a test. */
export const SCOPED_SECURE_BASES: readonly string[] = [PROFILE_IDENTITY_KEY, 'aforce.profileSync'];

/**
 * Member-owned encrypted keys that are written directly, not through
 * `scopedSecureKV`: Gentle Hydration (`services/gentleHydrationStorage.ts`).
 * Removed the same way. A literal, so this file stays Expo-free; a test holds
 * it to the constant in that file.
 */
export const DIRECT_MEMBER_SECURE_BASES: readonly string[] = ['aforce.gentleHydrationMode.v2'];

export interface LocalWipeDeps {
  readonly storage: {
    getAllKeys(): Promise<readonly string[]>;
    removeItem(key: string): Promise<void>;
  };
  readonly secure: { removeItem(key: string): Promise<void> };
  readonly isolationEnabled: boolean;
  readonly clearTrainer: () => Promise<{ removed: number; failed: number }>;
  readonly wipeWhoop: () => Promise<void>;
  readonly cancelNotifications: () => Promise<void>;
}

export interface LocalWipeResult {
  readonly removed: number;
  /** Keys or steps that could not be cleared. */
  readonly failed: number;
}

export async function wipeDeletedMemberFromDevice(
  userId: string,
  deps: LocalWipeDeps,
): Promise<LocalWipeResult> {
  let removed = 0;
  let failed = 0;
  // An empty id would match the suffix of every key ending in ":".
  if (typeof userId !== 'string' || userId.trim() === '') return { removed, failed: 1 };

  const remove = async (fn: () => Promise<void>): Promise<void> => {
    try {
      await fn();
      removed += 1;
    } catch {
      failed += 1;
    }
  };

  const plainKeys = new Set<string>();
  try {
    const suffix = `:${userId}`;
    for (const key of await deps.storage.getAllKeys()) if (key.endsWith(suffix)) plainKeys.add(key);
  } catch {
    failed += 1;
  }
  if (!deps.isolationEnabled) for (const key of MIGRATED_GLOBAL_KEYS) plainKeys.add(key);
  for (const key of plainKeys) await remove(() => deps.storage.removeItem(key));

  for (const base of [...SCOPED_SECURE_BASES, ...DIRECT_MEMBER_SECURE_BASES]) {
    await remove(() => deps.secure.removeItem(`${base}.${userId}`));
    if (!deps.isolationEnabled) await remove(() => deps.secure.removeItem(base));
  }

  try {
    const trainer = await deps.clearTrainer();
    removed += trainer.removed;
    failed += trainer.failed;
  } catch {
    failed += 1;
  }
  for (const step of [deps.wipeWhoop, deps.cancelNotifications]) {
    try {
      await step();
    } catch {
      failed += 1;
    }
  }
  return { removed, failed };
}

/** The real dependencies. Loaded lazily so tests of the pure part stay Expo-free. */
export async function defaultLocalWipeDeps(): Promise<LocalWipeDeps> {
  const [{ secureKV }, { clearTrainerDataOnSignOut }, cleanup, { isScopeIsolationEnabled }] = await Promise.all([
    import('./secureStorage'),
    import('./trainerStorage'),
    import('./userScopeCleanup'),
    import('./userScope'),
  ]);
  return {
    storage: {
      getAllKeys: () => AsyncStorage.getAllKeys(),
      removeItem: (k) => AsyncStorage.removeItem(k),
    },
    secure: { removeItem: (k) => secureKV.removeItem(k) },
    isolationEnabled: isScopeIsolationEnabled(),
    clearTrainer: clearTrainerDataOnSignOut,
    wipeWhoop: cleanup.wipeWhoopTokens,
    cancelNotifications: cleanup.cancelScopedNotifications,
  };
}
