/**
 * The "On this phone" part of a member's data export (SS-04 stage 5): what
 * this app keeps for the member on this phone and nowhere else.
 *
 * It reads ONLY keys in this member's own storage namespace
 * (`${name}:${userId}`, the `scopedStorage` form). It never writes, removes
 * or reads any other key, so another person who uses this phone is never in
 * the file.
 *
 * What is never read:
 *   - The encrypted store (identity and sync keys): credentials, not data.
 *   - Connected-service tokens and trainer caches, which hold other people's
 *     records. None of them live in the member namespace.
 *   - The old shared keys. While per-account storage is off, data on this
 *     phone is not separated by account, so it cannot be shown to be this
 *     member's. The file says so instead of guessing.
 *
 * What is read and then left out, by name:
 *   - Anything whose name marks it as a secret or an internal identifier.
 *   - Stores that hold other people's contact details.
 *
 * Every state is reported. Nothing missing is passed off as nothing existing:
 * `none`, `not_separated` and `unreadable` are different answers.
 *
 * Never throws, logs or reports. Values go to the caller and nowhere else.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

/** A stored name that marks a secret. Left out whatever it holds. */
export const LOCAL_SECRET_NAME = /token|secret|password|credential|private[-_.]?key/i;

/** Names left out on purpose, with the reason the file gives. */
export const LOCAL_LEFT_OUT: Readonly<Record<string, 'other_people' | 'internal'>> = {
  // Recovery Circle holds the names and contact details of other people.
  '@aforce/recoveryCircle': 'other_people',
  // The analytics identifier and its unsent queue: internal, as on the server.
  '@aforce/analytics-id': 'internal',
  '@aforce/analytics-outbox': 'internal',
};

export type LocalLeftOutReason = 'secret' | 'other_people' | 'internal';

export type PhoneSection =
  /** The member's own entries on this phone. */
  | {
      readonly status: 'included';
      /** Stored name to stored value, parsed where it is JSON. */
      readonly items: Readonly<Record<string, unknown>>;
      /** Names that could not be read. Not in `items`. */
      readonly unreadable: readonly string[];
      /** Names left out on purpose, and why. Not in `items`. */
      readonly leftOut: ReadonlyArray<{ readonly name: string; readonly reason: LocalLeftOutReason }>;
    }
  /** This phone holds nothing for this account. */
  | { readonly status: 'none' }
  /** Storage on this phone is not separated by account, so nothing was read. */
  | { readonly status: 'not_separated' }
  /** The phone's storage could not be listed. Nothing is known about it. */
  | { readonly status: 'unreadable' };

export interface LocalMemberDataDeps {
  readonly storage: {
    getAllKeys(): Promise<readonly string[]>;
    getItem(key: string): Promise<string | null>;
  };
  /** Whether storage on this phone is kept per account. */
  readonly isolationEnabled: boolean;
}

function leftOutReason(name: string): LocalLeftOutReason | null {
  if (LOCAL_SECRET_NAME.test(name)) return 'secret';
  return LOCAL_LEFT_OUT[name] ?? null;
}

export async function readMemberDataOnThisPhone(userId: string, deps: LocalMemberDataDeps): Promise<PhoneSection> {
  // An empty id would match the suffix of every key ending in ":".
  if (typeof userId !== 'string' || userId.trim() === '') return { status: 'unreadable' };
  if (!deps.isolationEnabled) return { status: 'not_separated' };

  const suffix = `:${userId}`;
  let keys: string[];
  try {
    keys = (await deps.storage.getAllKeys()).filter((k) => k.endsWith(suffix) && k.length > suffix.length).sort();
  } catch {
    return { status: 'unreadable' };
  }
  if (keys.length === 0) return { status: 'none' };

  const items: Record<string, unknown> = {};
  const unreadable: string[] = [];
  const leftOut: Array<{ name: string; reason: LocalLeftOutReason }> = [];
  for (const key of keys) {
    const name = key.slice(0, -suffix.length);
    const reason = leftOutReason(name);
    if (reason) {
      leftOut.push({ name, reason });
      continue;
    }
    try {
      const raw = await deps.storage.getItem(key);
      if (raw === null) continue; // removed since it was listed
      try {
        items[name] = JSON.parse(raw) as unknown;
      } catch {
        items[name] = raw; // stored as plain text
      }
    } catch {
      unreadable.push(name);
    }
  }
  if (Object.keys(items).length === 0 && unreadable.length === 0 && leftOut.length === 0) return { status: 'none' };
  return { status: 'included', items, unreadable, leftOut };
}

/** The real dependencies. */
export async function defaultLocalMemberDataDeps(): Promise<LocalMemberDataDeps> {
  const { isScopeIsolationEnabled } = await import('./userScope');
  return {
    storage: {
      getAllKeys: () => AsyncStorage.getAllKeys(),
      getItem: (k) => AsyncStorage.getItem(k),
    },
    isolationEnabled: isScopeIsolationEnabled(),
  };
}
