/**
 * BETA SPRINT 004 — what is left on a shared phone when the member changes.
 *
 * Storage keys were separated in Sprint 002. This suite covers what key
 * separation cannot reach: reminders and the Live Activity (they live in the
 * operating system), a cold start (nothing in memory says who was here), and
 * two values that were still one-per-phone.
 *
 * Synthetic and offline. The operating system is a stand-in object; nothing
 * is scheduled, no network is used, and every member, reminder and value here
 * is made up. `userScope` and `userScopeCleanup` are the real modules.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Moment } from '@/types/moments';
import type { ScopeState } from '../userScope';

const h = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  ops: [] as string[],
  secure: new Map<string, string>(),
  failOwnerWrite: false,
  /** Holds the next secure read open until released. */
  secureGate: null as null | Promise<void>,
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      h.ops.push(`get ${k}`);
      return h.mem.has(k) ? (h.mem.get(k) as string) : null;
    },
    setItem: async (k: string, v: string) => {
      h.ops.push(`set ${k}`);
      if (h.failOwnerWrite && k.includes('deviceArtifacts')) throw new Error('storage full');
      h.mem.set(k, v);
    },
    removeItem: async (k: string) => {
      h.ops.push(`remove ${k}`);
      h.mem.delete(k);
    },
  },
}));
vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only',
  getItemAsync: async (k: string) => {
    if (h.secureGate) await h.secureGate;
    return h.secure.has(k) ? (h.secure.get(k) as string) : null;
  },
  setItemAsync: async (k: string, v: string) => {
    h.secure.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    h.secure.delete(k);
  },
}));

const A: ScopeState = { status: 'AUTHENTICATED', userId: 'user_A' };
const B: ScopeState = { status: 'AUTHENTICATED', userId: 'user_B' };
const SIGNED_OUT: ScopeState = { status: 'ANONYMOUS' };
const UNKNOWN: ScopeState = { status: 'UNVERIFIABLE', reason: 'watchdog' };
const OWNER_KEY = 'aforce.deviceArtifacts.sweptFor.v1';
const WHOOP_KEY = 'aforce.whoop.tokens.v1';

/** One reminder of each kind the app schedules for a member. */
const MEMBER_REMINDERS = [
  'aforce.moment.m1',
  'aforce.cadence.day3',
  'aforce.concierge.reminder.act_1',
  'aforce.travel.preparation.v1',
  'travel2-prep-leg_1',
];
/** Not ours to touch. */
const FOREIGN = 'com.other.app.reminder';

/** The stand-in for the operating system. It outlives an app "restart". */
function phone() {
  const os = {
    scheduled: new Set<string>(),
    delivered: new Set<string>(),
    liveActivities: 0,
    whoopWipes: 0,
    diagnosticsCleared: 0,
  };
  const deps = {
    notifications: async () => ({
      getAllScheduledNotificationsAsync: async () => [...os.scheduled].map((identifier) => ({ identifier })),
      cancelScheduledNotificationAsync: async (id: string) => {
        os.scheduled.delete(id);
      },
      getPresentedNotificationsAsync: async () => [...os.delivered].map((identifier) => ({ request: { identifier } })),
      dismissNotificationAsync: async (id: string) => {
        os.delivered.delete(id);
      },
    }),
    secureStore: async () => ({
      deleteItemAsync: async (key: string) => {
        if (key === WHOOP_KEY) os.whoopWipes += 1;
        h.secure.delete(key);
      },
    }),
    endLiveActivity: async () => {
      const ended = os.liveActivities;
      os.liveActivities = 0;
      return ended;
    },
    clearHealthDiagnostics: async () => {
      os.diagnosticsCleared += 1;
    },
  };
  /** What a signed-in member leaves in the OS by using the app. */
  const memberUsesTheApp = () => {
    for (const id of MEMBER_REMINDERS) os.scheduled.add(id);
    os.scheduled.add(FOREIGN);
    os.delivered.add('aforce.moment.m0');
    os.delivered.add(FOREIGN);
    os.liveActivities = 1;
  };
  return { os, deps, memberUsesTheApp };
}

/** A cold start: every module is new, the phone and its storage are not. */
async function launch(p: ReturnType<typeof phone>, build: 'external-beta' | 'store') {
  vi.resetModules();
  if (build === 'external-beta') process.env.EXPO_PUBLIC_BETA_EXTERNAL = '1';
  else delete process.env.EXPO_PUBLIC_BETA_EXTERNAL;
  const userScope = await import('../userScope');
  const cleanup = await import('../userScopeCleanup');
  userScope.__resetUserScopeForTests();
  cleanup.__resetUserScopeCleanupForTests();
  cleanup.__setDeviceCleanupDepsForTests(p.deps);
  cleanup.wireUserScopeCleanup();
  const settle = async () => {
    await userScope.scopeCleanupSettled();
    await cleanup.memberCleanupSettled();
  };
  const answer = async (s: ScopeState) => {
    userScope.resolveScope(s);
    await settle();
  };
  return { userScope, cleanup, answer, settle };
}

const sweptFor = () => (h.mem.has(OWNER_KEY) ? (JSON.parse(h.mem.get(OWNER_KEY) as string) as { member: string | null }).member : undefined);
const memberReminders = (p: ReturnType<typeof phone>) => [...p.os.scheduled].filter((id) => id !== FOREIGN);

beforeEach(() => {
  h.mem.clear();
  h.ops.length = 0;
  h.secure.clear();
  h.failOwnerWrite = false;
  h.secureGate = null;
});
afterEach(() => {
  delete process.env.EXPO_PUBLIC_BETA_EXTERNAL;
});

// ── the sweep itself ──────────────────────────────────────────────────

describe('when a member leaves, nothing of theirs is left in the operating system', () => {
  it('external beta: sign-out clears every kind of reminder, delivered ones, the Live Activity and the WHOOP link', async () => {
    const p = phone();
    const app = await launch(p, 'external-beta');
    await app.answer(A);
    p.memberUsesTheApp();
    const wipesBefore = p.os.whoopWipes;

    await app.answer(SIGNED_OUT);

    expect(memberReminders(p), 'a reminder left scheduled fires in the next session').toEqual([]);
    expect([...p.os.delivered], 'delivered reminders leave the notification centre').toEqual([FOREIGN]);
    expect(p.os.scheduled.has(FOREIGN), 'another identifier is never touched').toBe(true);
    expect(p.os.liveActivities).toBe(0);
    expect(p.os.whoopWipes).toBe(wipesBefore + 1);
    expect(p.os.diagnosticsCleared).toBeGreaterThan(0);
    expect(sweptFor()).toBe(null);
  });

  it('external beta: A is replaced by B without a sign-out in between', async () => {
    const p = phone();
    const app = await launch(p, 'external-beta');
    await app.answer(A);
    p.memberUsesTheApp();
    await app.answer(B);
    expect(memberReminders(p)).toEqual([]);
    expect(p.os.liveActivities).toBe(0);
    expect(sweptFor()).toBe('user_B');
  });

  it('store build (flag off): the same sweep, and no stored data or marker is touched', async () => {
    const p = phone();
    const app = await launch(p, 'store');
    await app.answer(A);
    p.memberUsesTheApp();
    h.ops.length = 0;

    await app.answer(SIGNED_OUT);
    await app.answer(B);

    expect(memberReminders(p)).toEqual([]);
    expect([...p.os.delivered]).toEqual([FOREIGN]);
    expect(p.os.liveActivities).toBe(0);
    expect(p.os.whoopWipes, 'nothing stored is destroyed with the flag off').toBe(0);
    expect(h.ops, 'the flag-off laws forbid any storage I/O on this path').toEqual([]);
    expect(h.mem.has(OWNER_KEY)).toBe(false);
  });

  it('a transport failure is not a departure: nothing is swept and the record is unchanged', async () => {
    const p = phone();
    const app = await launch(p, 'external-beta');
    await app.answer(A);
    p.memberUsesTheApp();
    await app.answer(UNKNOWN);
    expect(memberReminders(p).sort()).toEqual([...MEMBER_REMINDERS].sort());
    expect(p.os.liveActivities).toBe(1);
    expect(sweptFor()).toBe('user_A');
  });
});

// ── cold start ────────────────────────────────────────────────────────

describe('cold start (external beta): the app was closed, so memory says nothing about who was here', () => {
  it('the same member reopening the app keeps their reminders, Live Activity and WHOOP link', async () => {
    const p = phone();
    await (await launch(p, 'external-beta')).answer(A);
    p.memberUsesTheApp();
    const wipes = p.os.whoopWipes;

    const relaunched = await launch(p, 'external-beta');
    await relaunched.answer(A);

    expect(memberReminders(p).sort(), 'before Sprint 004 every launch swept the member’s own reminders').toEqual([...MEMBER_REMINDERS].sort());
    expect(p.os.liveActivities).toBe(1);
    expect(p.os.whoopWipes, 'the member must not have to re-link WHOOP at every launch').toBe(wipes);
  });

  it('a different member on the next launch gets none of the last member’s leftovers', async () => {
    const p = phone();
    await (await launch(p, 'external-beta')).answer(A);
    p.memberUsesTheApp();

    const relaunched = await launch(p, 'external-beta');
    await relaunched.answer(B);

    expect(memberReminders(p)).toEqual([]);
    expect(p.os.liveActivities).toBe(0);
    expect(sweptFor()).toBe('user_B');
  });

  it('reopening signed out sweeps at once, without waiting for somebody to sign in', async () => {
    const p = phone();
    await (await launch(p, 'external-beta')).answer(A);
    p.memberUsesTheApp();

    const relaunched = await launch(p, 'external-beta');
    await relaunched.answer(SIGNED_OUT); // A's session ended while the app was closed

    expect(memberReminders(p), 'A’s reminders must not fire on the sign-in screen').toEqual([]);
    expect(p.os.liveActivities).toBe(0);
    expect(sweptFor()).toBe(null);
  });

  it('a sweep the app was closed in the middle of is repeated at the next launch', async () => {
    const p = phone();
    const app = await launch(p, 'external-beta');
    await app.answer(A);
    p.memberUsesTheApp();
    // The app is closed after A signs out but before the sweep ran: the OS
    // still holds A's reminders and the record still names A.
    expect(sweptFor()).toBe('user_A');

    const relaunched = await launch(p, 'external-beta');
    await relaunched.answer(SIGNED_OUT);
    expect(memberReminders(p)).toEqual([]);
  });

  it('no record (first launch of this build) is not read as "nobody": it sweeps', async () => {
    const p = phone();
    p.memberUsesTheApp(); // left by an earlier build, owner not recorded
    const app = await launch(p, 'external-beta');
    await app.answer(A);
    expect(memberReminders(p)).toEqual([]);
    expect(sweptFor()).toBe('user_A');
  });

  it('a damaged record is not trusted', async () => {
    const p = phone();
    p.memberUsesTheApp();
    for (const bad of ['not json', '{"v":2,"member":"user_A"}', '{"v":1}', '{"v":1,"member":""}', '[]', 'null']) {
      h.mem.set(OWNER_KEY, bad);
      p.memberUsesTheApp();
      const app = await launch(p, 'external-beta');
      await app.answer(A);
      expect(memberReminders(p), `record ${bad}`).toEqual([]);
    }
  });

  it('a record that cannot be written is removed, so the next launch sweeps', async () => {
    const p = phone();
    const app = await launch(p, 'external-beta');
    await app.answer(A);
    expect(sweptFor()).toBe('user_A');
    h.failOwnerWrite = true;
    await app.answer(B);
    expect(h.mem.has(OWNER_KEY), 'a stale "A" must not be left to be trusted later').toBe(false);
  });

  it('a record naming the incoming member does not excuse an in-process replacement', async () => {
    const p = phone();
    const app = await launch(p, 'external-beta');
    await app.answer(A);
    p.memberUsesTheApp();
    h.mem.set(OWNER_KEY, JSON.stringify({ v: 1, member: 'user_B' })); // wrong, by whatever means
    await app.answer(B);
    expect(memberReminders(p)).toEqual([]);
  });

  it('transitions are swept one at a time, in order', async () => {
    const p = phone();
    const app = await launch(p, 'external-beta');
    app.userScope.resolveScope(A);
    app.userScope.resolveScope(SIGNED_OUT);
    app.userScope.resolveScope(B);
    await app.settle();
    expect(sweptFor()).toBe('user_B');
  });

  it('store build: a cold start reads and writes nothing (pinned gap: a member replaced while the app was closed is not detected)', async () => {
    const p = phone();
    await (await launch(p, 'store')).answer(A);
    p.memberUsesTheApp();
    h.ops.length = 0;
    const relaunched = await launch(p, 'store');
    await relaunched.answer(SIGNED_OUT);
    await relaunched.answer(B);
    expect(h.ops).toEqual([]);
    // Not fixed: with the flag off no owner may be recorded, so this cannot
    // be known. The external beta does not run this configuration.
    expect(memberReminders(p).sort()).toEqual([...MEMBER_REMINDERS].sort());
  });
});

// ── coverage laws ─────────────────────────────────────────────────────

describe('every reminder the app schedules is one the sweep knows', () => {
  const root = join(__dirname, '..', '..');
  const sources = (): string[] => {
    const out: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name === '__tests__' || name.startsWith('.')) continue;
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(full);
      }
    };
    for (const d of ['services', 'components', 'app', 'hooks', 'store', 'utils', 'analytics', 'screens', 'lib', 'modules']) {
      try {
        walk(join(root, d));
      } catch {
        // directory not present
      }
    }
    return out;
  };

  /** File that schedules → an identifier it produces. */
  const SCHEDULERS: Record<string, string> = {
    'services/momentNotifications.ts': 'aforce.moment.x',
    'services/pushNotifications.ts': 'aforce.cadence.day1',
    'services/concierge/conciergeReminders.ts': 'aforce.concierge.reminder.x',
    'services/travel/reminderNative.ts': 'aforce.travel.preparation.v1',
    'services/travel/intelligenceReminders.ts': 'travel2-prep-x',
  };

  it('no file schedules a notification without being listed here', () => {
    const found = sources()
      .filter((f) => /\.scheduleNotificationAsync\(/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(root, f).split('\\').join('/'))
      .sort();
    expect(found, 'a new scheduler must be added to SCHEDULED_TAG_PREFIXES and to this list').toEqual(Object.keys(SCHEDULERS).sort());
  });

  it('each one’s identifier is matched by the sweep, and the source still uses it', async () => {
    const { SCHEDULED_TAG_PREFIXES } = await import('../userScopeCleanup');
    for (const id of Object.values(SCHEDULERS)) {
      expect(SCHEDULED_TAG_PREFIXES.some((prefix) => id.startsWith(prefix)), id).toBe(true);
    }
    const read = (f: string) => readFileSync(join(root, f), 'utf8');
    expect(read('services/momentNotifications.ts')).toContain("const TAG_PREFIX = 'aforce.moment.';");
    expect(read('services/pushNotifications.ts')).toContain("const SLOT_TAG_PREFIX = 'aforce.cadence.day';");
    expect(read('services/concierge/conciergeReminders.ts')).toContain("CONCIERGE_REMINDER_TAG_PREFIX = 'aforce.concierge.reminder.'");
    expect(read('services/travel/reminders.ts')).toContain("TRAVEL_REMINDER_ID = 'aforce.travel.preparation.v1'");
    expect(read('services/travel/intelligenceReminders.ts')).toContain('identifier: `travel2-prep-${leg.id}`');
  });

  it('the sweep loads its OS modules in a form the device can compile', () => {
    // `Function('s','return import(s)')` is rejected by the Hermes compiler
    // ("Invalid expression encountered"), so the old sweep threw, the catch
    // swallowed it, and nothing was cancelled on a device. Comments aside,
    // the form must not come back.
    const code = readFileSync(join(root, 'services/userScopeCleanup.ts'), 'utf8')
      .split('\n')
      .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
      .join('\n');
    expect(code).not.toMatch(/Function\(/);
    expect(code).toContain("import('expo-notifications')");
    expect(code).toContain("import('expo-secure-store')");
  });
});

// ── Live Activity ─────────────────────────────────────────────────────

describe('the Live Activity belongs to the member whose Moment it marks', () => {
  const unlocked = (id: string): Moment =>
    ({
      id,
      source: 'manual',
      title: `synthetic ${id}`,
      type: 'work',
      importance: 'high',
      startAtIso: new Date(Date.now() - 60_000).toISOString(),
      createdAtIso: new Date(Date.now() - 120_000).toISOString(),
    }) as Moment;

  it('a card the last member left is ended by the sweep, so the next member’s sync has nothing to adopt', async () => {
    const p = phone();
    const app = await launch(p, 'external-beta');
    await app.answer(A);
    p.os.liveActivities = 1; // A locked a Moment in
    await app.answer(B);
    expect(p.os.liveActivities).toBe(0);

    const { createLiveActivitySync } = await import('../momentLiveActivitySync');
    let started = 0;
    const live = createLiveActivitySync({
      isEnabled: () => true,
      runningCount: () => p.os.liveActivities,
      start: async () => {
        started += 1;
        p.os.liveActivities = 1;
        return true;
      },
      end: async () => {
        const n = p.os.liveActivities;
        p.os.liveActivities = 0;
        return n;
      },
    });
    await live.sync([unlocked('b1')]); // B has nothing locked in
    expect(started, 'an unlocked Moment starts nothing').toBe(0);
    expect(p.os.liveActivities).toBe(0);
  });

  it('with nothing locked in, a card that is somehow still running is ended by the sync', async () => {
    const { createLiveActivitySync } = await import('../momentLiveActivitySync');
    let running = 1;
    const live = createLiveActivitySync({
      isEnabled: () => true,
      runningCount: () => running,
      start: async () => true,
      end: async () => {
        const n = running;
        running = 0;
        return n;
      },
    });
    await live.sync([]);
    expect(running).toBe(0);
  });
});

// ── values that were one-per-phone ────────────────────────────────────

describe('Gentle Hydration is one member’s preference, not the phone’s', () => {
  const ON = { enabled: true, pauseStreakDisplay: true, promptsEnabled: false };

  async function boot(build: 'external-beta' | 'store') {
    const app = await launch(phone(), build);
    const mode = await import('../gentleHydrationMode');
    const storage = await import('../gentleHydrationStorage');
    return { ...app, mode, storage };
  }

  it('external beta: B does not inherit A’s setting, and A finds theirs again', async () => {
    const app = await boot('external-beta');
    await app.answer(A);
    await app.mode.saveGentleHydrationMode(ON);
    expect((await app.mode.loadGentleHydrationMode()).enabled).toBe(true);

    await app.answer(B);
    expect((await app.mode.loadGentleHydrationMode()).enabled, 'B must see the default').toBe(false);

    await app.answer(A);
    expect((await app.mode.loadGentleHydrationMode()).enabled).toBe(true);
    expect([...h.secure.keys()].filter((k) => k.includes('gentleHydration'))).toEqual(['aforce.gentleHydrationMode.v2.user_A']);
  });

  it('external beta: signed out, or before identity is known, nothing is read or written', async () => {
    const app = await boot('external-beta');
    h.secure.set('aforce.gentleHydrationMode.v2', JSON.stringify({ ...ON, updatedAt: 'x' })); // left by an older build
    expect(app.storage.gentleHydrationKey(), 'not yet known').toBe(null);
    expect((await app.mode.loadGentleHydrationMode()).enabled).toBe(false);

    await app.answer(SIGNED_OUT);
    await app.mode.saveGentleHydrationMode(ON);
    expect((await app.mode.loadGentleHydrationMode()).enabled).toBe(false);
    expect([...h.secure.keys()], 'the old shared value is neither read, assigned nor deleted').toEqual(['aforce.gentleHydrationMode.v2']);

    await app.answer(B);
    expect((await app.mode.loadGentleHydrationMode()).enabled, 'the old shared value is not B’s').toBe(false);
  });

  it('external beta: a read that was out when the member changed is not delivered', async () => {
    const app = await boot('external-beta');
    await app.answer(A);
    await app.mode.saveGentleHydrationMode(ON);
    let release!: () => void;
    h.secureGate = new Promise<void>((r) => {
      release = r;
    });
    const pending = app.mode.loadGentleHydrationMode(); // issued as A
    app.userScope.resolveScope(B);
    h.secureGate = null;
    release();
    expect((await pending).enabled, 'A’s value must not arrive in B’s session').toBe(false);
  });

  it('store build (flag off): the one key, exactly as before', async () => {
    const app = await boot('store');
    await app.answer(A);
    await app.mode.saveGentleHydrationMode(ON);
    expect([...h.secure.keys()]).toEqual(['aforce.gentleHydrationMode.v2']);
    expect(app.storage.gentleHydrationKey()).toBe('aforce.gentleHydrationMode.v2');
  });

  it('account deletion removes it', async () => {
    const { DIRECT_MEMBER_SECURE_BASES, wipeDeletedMemberFromDevice } = await import('../localAccountWipe');
    const { GENTLE_HYDRATION_KEY } = await import('../gentleHydrationStorage');
    expect(DIRECT_MEMBER_SECURE_BASES).toEqual([GENTLE_HYDRATION_KEY]);
    const removed: string[] = [];
    await wipeDeletedMemberFromDevice('user_A', {
      storage: { getAllKeys: async () => [], removeItem: async () => {} },
      secure: { removeItem: async (k) => void removed.push(k) },
      isolationEnabled: true,
      clearTrainer: async () => ({ removed: 0, failed: 0 }),
      wipeWhoop: async () => {},
      cancelNotifications: async () => {},
    });
    expect(removed).toContain('aforce.gentleHydrationMode.v2.user_A');
    expect(removed, 'another member’s is not touched').not.toContain('aforce.gentleHydrationMode.v2.user_B');
  });
});
