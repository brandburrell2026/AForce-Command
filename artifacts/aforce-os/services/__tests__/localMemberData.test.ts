/**
 * The "On this phone" part of the data export: only the exporting member's
 * own storage, nothing secret, nothing of anyone else's, and every missing
 * case said out loud.
 */
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getAllKeys: async () => [], getItem: async () => null },
}));

import {
  LOCAL_LEFT_OUT,
  LOCAL_SECRET_NAME,
  readMemberDataOnThisPhone,
  type LocalMemberDataDeps,
} from '../localMemberData';

const A = 'user_A';
const B = 'user_B';

function phone(entries: Record<string, string>, isolationEnabled = true) {
  const mem = new Map(Object.entries(entries));
  const read: string[] = [];
  const deps: LocalMemberDataDeps = {
    storage: {
      getAllKeys: async () => [...mem.keys()],
      getItem: async (k) => {
        read.push(k);
        return mem.get(k) ?? null;
      },
    },
    isolationEnabled,
  };
  return { deps, read, mem };
}

describe('readMemberDataOnThisPhone', () => {
  it("returns this member's entries, parsed, under their plain names", async () => {
    const { deps } = phone({
      [`@aforce/moments:${A}`]: JSON.stringify([{ id: 'm1' }]),
      [`@aforce/hydroscan-history:${A}`]: JSON.stringify({ scans: 2 }),
      [`aforce.notificationSettings:${A}`]: 'plain text value',
    });
    const out = await readMemberDataOnThisPhone(A, deps);
    expect(out).toEqual({
      status: 'included',
      items: {
        '@aforce/hydroscan-history': { scans: 2 },
        '@aforce/moments': [{ id: 'm1' }],
        'aforce.notificationSettings': 'plain text value',
      },
      unreadable: [],
      leftOut: [],
    });
  });

  it("never reads or returns another member's entries, or an unscoped one", async () => {
    const { deps, read } = phone({
      [`@aforce/moments:${A}`]: '"mine"',
      [`@aforce/moments:${B}`]: '"theirs-B"',
      [`@aforce/moments:x${A}`]: '"theirs-suffix"',
      '@aforce/moments': '"shared-legacy"',
      'aforce.onboarded': '"device"',
      [`:${A}`]: '"no-name"',
    });
    const out = await readMemberDataOnThisPhone(A, deps);
    expect(out).toEqual({ status: 'included', items: { '@aforce/moments': 'mine' }, unreadable: [], leftOut: [] });
    expect(read).toEqual([`@aforce/moments:${A}`]);
    expect(JSON.stringify(out)).not.toMatch(/theirs|shared-legacy|device|no-name/);
  });

  it('leaves out secrets, other people’s contact details and internal identifiers, by name, without reading them', async () => {
    const { deps, read } = phone({
      [`@aforce/moments:${A}`]: '"mine"',
      [`aforce.whoopToken:${A}`]: '"tok-123"',
      [`@aforce/api-secret:${A}`]: '"sess-456"',
      [`@aforce/recoveryCircle:${A}`]: JSON.stringify([{ name: 'Someone Else', phone: '555' }]),
      [`@aforce/analytics-id:${A}`]: '"aid-789"',
      [`@aforce/analytics-outbox:${A}`]: '[]',
    });
    const out = await readMemberDataOnThisPhone(A, deps);
    expect(out).toMatchObject({ status: 'included', items: { '@aforce/moments': 'mine' } });
    if (out.status !== 'included') throw new Error('unreachable');
    expect(out.leftOut).toEqual([
      { name: '@aforce/analytics-id', reason: 'internal' },
      { name: '@aforce/analytics-outbox', reason: 'internal' },
      { name: '@aforce/api-secret', reason: 'secret' },
      { name: '@aforce/recoveryCircle', reason: 'other_people' },
      { name: 'aforce.whoopToken', reason: 'secret' },
    ]);
    expect(read).toEqual([`@aforce/moments:${A}`]);
    expect(JSON.stringify(out)).not.toMatch(/tok-123|sess-456|Someone Else|aid-789/);
  });

  it('says "none" when this phone holds nothing for this account', async () => {
    expect(await readMemberDataOnThisPhone(A, phone({}).deps)).toEqual({ status: 'none' });
    expect(await readMemberDataOnThisPhone(A, phone({ [`@aforce/moments:${B}`]: '1' }).deps)).toEqual({ status: 'none' });
  });

  it('reads nothing while storage is not separated by account, and says so', async () => {
    const { deps, read } = phone({ '@aforce/moments': '"whose?"', [`@aforce/moments:${A}`]: '"mine"' }, false);
    const spy = vi.spyOn(deps.storage, 'getAllKeys');
    expect(await readMemberDataOnThisPhone(A, deps)).toEqual({ status: 'not_separated' });
    expect(spy).not.toHaveBeenCalled();
    expect(read).toEqual([]);
  });

  it('says "unreadable" when storage cannot be listed, and names an entry that cannot be read', async () => {
    const broken: LocalMemberDataDeps = {
      storage: {
        getAllKeys: async () => {
          throw new Error('storage down');
        },
        getItem: async () => null,
      },
      isolationEnabled: true,
    };
    expect(await readMemberDataOnThisPhone(A, broken)).toEqual({ status: 'unreadable' });

    const { deps, mem } = phone({ [`@aforce/moments:${A}`]: '"ok"', [`@aforce/voice-checkin:${A}`]: '"x"' });
    const partial: LocalMemberDataDeps = {
      ...deps,
      storage: {
        getAllKeys: deps.storage.getAllKeys,
        getItem: async (k) => {
          if (k.startsWith('@aforce/voice-checkin')) throw new Error('read failed');
          return mem.get(k) ?? null;
        },
      },
    };
    expect(await readMemberDataOnThisPhone(A, partial)).toEqual({
      status: 'included',
      items: { '@aforce/moments': 'ok' },
      unreadable: ['@aforce/voice-checkin'],
      leftOut: [],
    });
  });

  it('refuses an empty member id, which would match every key ending in a colon', async () => {
    const { deps, read } = phone({ 'weird:': '"x"', [`@aforce/moments:${A}`]: '"mine"' });
    expect(await readMemberDataOnThisPhone('', deps)).toEqual({ status: 'unreadable' });
    expect(await readMemberDataOnThisPhone('   ', deps)).toEqual({ status: 'unreadable' });
    expect(read).toEqual([]);
  });

  it('never writes, removes or reports: the module only lists and reads', () => {
    const src = readFileSync(join(__dirname, '..', 'localMemberData.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(src).not.toMatch(/setItem|removeItem|multiRemove|multiSet|clear\(|console\.|Sentry|track\(|capture/);
    expect(src).not.toMatch(/secureStorage|SecureStore|MIGRATED_GLOBAL_KEYS/);
  });

  it('the secret-name pattern catches what it should and spares ordinary stores', () => {
    for (const name of ['aforce.whoopToken', 'refresh_token', '@aforce/secret', 'password', 'x.credentials', 'private-key']) {
      expect(LOCAL_SECRET_NAME.test(name), name).toBe(true);
    }
    for (const name of ['@aforce/moments', '@aforce/hydroscan-history', 'aforce.notificationSettings', '@aforce/command-ledger', '@aforce/analytics-session-day']) {
      expect(LOCAL_SECRET_NAME.test(name), name).toBe(false);
    }
    expect(Object.keys(LOCAL_LEFT_OUT)).toContain('@aforce/recoveryCircle');
  });
});
