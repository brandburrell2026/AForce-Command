/**
 * After deletion, only the deleted member's data leaves this phone (D5), plus
 * the old shared keys while per-user storage is off. Never all app storage.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));

import { SCOPED_SECURE_BASES, wipeDeletedMemberFromDevice, type LocalWipeDeps } from '../localAccountWipe';
import { MIGRATED_GLOBAL_KEYS } from '../userScope';
import { PROFILE_IDENTITY_KEY } from '@/store/app/constants';

const ME = 'user_me';
const OTHER = 'user_other';

function phone(keys: string[], isolationEnabled = true) {
  const plain = new Set(keys);
  const secure = new Set<string>([
    `${PROFILE_IDENTITY_KEY}.${ME}`,
    `${PROFILE_IDENTITY_KEY}.${OTHER}`,
    PROFILE_IDENTITY_KEY,
  ]);
  const steps: string[] = [];
  const deps: LocalWipeDeps = {
    storage: {
      getAllKeys: async () => [...plain],
      removeItem: async (k) => {
        plain.delete(k);
      },
    },
    secure: {
      removeItem: async (k) => {
        secure.delete(k);
      },
    },
    isolationEnabled,
    clearTrainer: async () => {
      steps.push('trainer');
      return { removed: 2, failed: 0 };
    },
    wipeWhoop: async () => {
      steps.push('whoop');
    },
    cancelNotifications: async () => {
      steps.push('notifications');
    },
  };
  return { plain, secure, steps, deps };
}

describe('wipeDeletedMemberFromDevice', () => {
  it("removes this member's keys and leaves another member's and unrelated keys alone", async () => {
    const p = phone([
      `@aforce/moments:${ME}`,
      `@aforce/command-ledger:${ME}`,
      `@aforce/moments:${OTHER}`,
      `aforce.notificationSettings:${OTHER}`,
      'aforce.namespaceMigration.quarantined',
      '@aforce/moments', // legacy global: untouched while isolation is on
    ]);
    const result = await wipeDeletedMemberFromDevice(ME, p.deps);
    expect([...p.plain].sort()).toEqual(
      ['@aforce/moments', `@aforce/moments:${OTHER}`, `aforce.notificationSettings:${OTHER}`, 'aforce.namespaceMigration.quarantined'].sort(),
    );
    expect(p.secure.has(`${PROFILE_IDENTITY_KEY}.${ME}`)).toBe(false);
    expect(p.secure.has(`${PROFILE_IDENTITY_KEY}.${OTHER}`)).toBe(true);
    expect(p.secure.has(PROFILE_IDENTITY_KEY)).toBe(true);
    expect(p.steps).toEqual(['trainer', 'whoop', 'notifications']);
    expect(result.failed).toBe(0);
  });

  it('with per-user storage off, also removes the old shared keys, but still not other members', async () => {
    const p = phone(['@aforce/moments', '@aforce/command-ledger', 'some.unrelated.key', `@aforce/moments:${OTHER}`], false);
    await wipeDeletedMemberFromDevice(ME, p.deps);
    expect([...p.plain].sort()).toEqual(['some.unrelated.key', `@aforce/moments:${OTHER}`].sort());
    expect(p.secure.has(PROFILE_IDENTITY_KEY)).toBe(false);
    expect(p.secure.has(`${PROFILE_IDENTITY_KEY}.${OTHER}`)).toBe(true);
    for (const k of MIGRATED_GLOBAL_KEYS) expect(p.plain.has(k)).toBe(false);
  });

  it('never throws, and counts what it could not clear', async () => {
    const p = phone([`@aforce/moments:${ME}`]);
    p.deps = {
      ...p.deps,
      storage: { getAllKeys: async () => { throw new Error('io'); }, removeItem: async () => {} },
      secure: { removeItem: async () => { throw new Error('keychain'); } },
      wipeWhoop: async () => { throw new Error('x'); },
    };
    const result = await wipeDeletedMemberFromDevice(ME, p.deps);
    expect(result.failed).toBeGreaterThanOrEqual(1 + SCOPED_SECURE_BASES.length + 1);
  });

  it('refuses an empty id instead of matching every key that ends in ":"', async () => {
    const p = phone(['a:', `@aforce/moments:${OTHER}`]);
    expect(await wipeDeletedMemberFromDevice('', p.deps)).toEqual({ removed: 0, failed: 1 });
    expect(p.plain.size).toBe(2);
    expect(p.steps).toEqual([]);
  });
});

describe('SCOPED_SECURE_BASES names every scopedSecureKV base', () => {
  // SecureStore cannot list its keys, so a base missing from the list would
  // survive account deletion. Every call site's first argument must be one of
  // these constants, each of which resolves to a listed base.
  const KNOWN: Record<string, string> = {
    PROFILE_IDENTITY_KEY,
    SYNC_STATE_KEY: 'aforce.profileSync',
  };
  it('the list matches the known bases', () => {
    expect([...SCOPED_SECURE_BASES].sort()).toEqual(Object.values(KNOWN).sort());
    const sync = readFileSync(join(__dirname, '..', 'profileSyncService.ts'), 'utf8');
    expect(sync).toContain("const SYNC_STATE_KEY = 'aforce.profileSync';");
  });
  it('no call site uses a base outside the list', () => {
    const root = join(__dirname, '..', '..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name === '__tests__' || name.startsWith('.')) continue;
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(name)) files.push(full);
      }
    };
    for (const d of ['services', 'store', 'components', 'app', 'hooks', 'analytics', 'screens', 'lib', 'utils']) {
      try {
        walk(join(root, d));
      } catch {
        /* directory absent */
      }
    }
    const args = new Set<string>();
    for (const f of files) {
      const code = readFileSync(f, 'utf8');
      for (const m of code.matchAll(/scopedSecureKV\s*\.\s*(?:getItem|setItem|removeItem)\(\s*([^,)\s]+)/g)) {
        if (relative(root, f) === join('services', 'scopedStorage.ts')) continue;
        args.add(m[1]!);
      }
    }
    expect(args.size).toBeGreaterThan(0);
    for (const a of args) expect(Object.keys(KNOWN), `scopedSecureKV base ${a}`).toContain(a);
  });
});
