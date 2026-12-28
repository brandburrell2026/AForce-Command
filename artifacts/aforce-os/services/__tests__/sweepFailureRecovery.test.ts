/**
 * BETA SPRINT 004, C1 — a sweep that failed is not recorded as a sweep.
 *
 * `memberSwitchSprint004.test.ts` covers the sweep when every step works.
 * This suite breaks the steps one at a time and checks three things:
 *
 *   1. the phone is never recorded as swept for somebody when it was not;
 *   2. what failed is tried again, at the next launch or the next answer,
 *      and a retry destroys nothing the first attempt already dealt with;
 *   3. an answer that is not an answer (offline, not yet known) retries
 *      nothing, and a build without per-member storage stores nothing.
 *
 * Synthetic and offline. The operating system is a stand-in object; nothing
 * is scheduled, no network is used, and every member, reminder and value is
 * made up. `userScope`, `userScopeCleanup` and `deviceArtifactOwner` are the
 * real modules.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScopeState } from '../userScope';

const h = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  ops: [] as string[],
  /** Keys whose write throws. */
  failSet: new Set<string>(),
  /** Keys whose removal throws. */
  failRemove: new Set<string>(),
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      h.ops.push(`get ${k}`);
      return h.mem.has(k) ? (h.mem.get(k) as string) : null;
    },
    setItem: async (k: string, v: string) => {
      h.ops.push(`set ${k}`);
      if (h.failSet.has(k)) throw new Error('storage full');
      h.mem.set(k, v);
    },
    removeItem: async (k: string) => {
      h.ops.push(`remove ${k}`);
      if (h.failRemove.has(k)) throw new Error('storage unavailable');
      h.mem.delete(k);
    },
  },
}));

const A: ScopeState = { status: 'AUTHENTICATED', userId: 'user_A' };
const B: ScopeState = { status: 'AUTHENTICATED', userId: 'user_B' };
const SIGNED_OUT: ScopeState = { status: 'ANONYMOUS' };
const OFFLINE: ScopeState = { status: 'UNVERIFIABLE', reason: 'watchdog' };
const OWNER_KEY = 'aforce.deviceArtifacts.sweptFor.v1';
const WHOOP_KEY = 'aforce.whoop.tokens.v1';
const REMINDERS = ['aforce.moment.m1', 'aforce.concierge.reminder.act_1', 'travel2-prep-leg_1'];
const FOREIGN = 'com.other.app.reminder';

type Fault =
  | 'notifications-load'
  | 'notifications-list'
  | 'notifications-cancel-one'
  | 'notifications-dismiss'
  | 'notifications-hang'
  | 'whoop'
  | 'whoop-load'
  | 'live-activity'
  | 'diagnostics'
  | 'travel-release'
  | 'travel-release-hang';

/** The stand-in for the operating system. It outlives an app "restart". */
function phone() {
  const os = {
    scheduled: new Set<string>(),
    delivered: new Set<string>(),
    liveActivities: 0,
    whoopLinked: false,
    /** How many times the Travel flight-change alert release (G5) ran. */
    travelReleases: 0,
    faults: new Set<Fault>(),
    /** Every step the app attempted against the OS, in order. */
    calls: [] as string[],
  };
  const fail = (f: Fault) => {
    if (os.faults.has(f)) throw new Error(`injected: ${f}`);
  };
  const deps = {
    notifications: async () => {
      os.calls.push('notifications');
      if (os.faults.has('notifications-hang')) await new Promise(() => {});
      fail('notifications-load');
      return {
        getAllScheduledNotificationsAsync: async () => {
          fail('notifications-list');
          return [...os.scheduled].map((identifier) => ({ identifier }));
        },
        cancelScheduledNotificationAsync: async (id: string) => {
          if (os.faults.has('notifications-cancel-one') && id === REMINDERS[0]) throw new Error('injected: cancel');
          os.scheduled.delete(id);
        },
        getPresentedNotificationsAsync: async () => [...os.delivered].map((identifier) => ({ request: { identifier } })),
        dismissNotificationAsync: async (id: string) => {
          fail('notifications-dismiss');
          os.delivered.delete(id);
        },
      };
    },
    secureStore: async () => {
      os.calls.push('whoop');
      fail('whoop-load');
      return {
        deleteItemAsync: async (key: string) => {
          fail('whoop');
          if (key === WHOOP_KEY) os.whoopLinked = false;
        },
      };
    },
    endLiveActivity: async () => {
      os.calls.push('live-activity');
      fail('live-activity');
      const ended = os.liveActivities;
      os.liveActivities = 0;
      return ended;
    },
    clearHealthDiagnostics: async () => {
      fail('diagnostics');
    },
    // G5 (#1475). Not one of the retried steps; see suite 7 below.
    releaseTravelAlerts: async () => {
      os.travelReleases += 1;
      if (os.faults.has('travel-release-hang')) await new Promise(() => {});
      fail('travel-release');
    },
  };
  const memberUsesTheApp = () => {
    for (const id of REMINDERS) os.scheduled.add(id);
    os.scheduled.add(FOREIGN);
    os.delivered.add('aforce.moment.m0');
    os.liveActivities = 1;
    os.whoopLinked = true;
  };
  const leftovers = () => [...os.scheduled, ...os.delivered].filter((id) => id !== FOREIGN);
  return { os, deps, memberUsesTheApp, leftovers };
}

/** A cold start: every module is new, the phone and its storage are not. */
async function launch(p: ReturnType<typeof phone>, build: 'external-beta' | 'store') {
  vi.resetModules();
  if (build === 'external-beta') process.env.EXPO_PUBLIC_BETA_EXTERNAL = '1';
  else delete process.env.EXPO_PUBLIC_BETA_EXTERNAL;
  const userScope = await import('../userScope');
  const cleanup = await import('../userScopeCleanup');
  const owner = await import('../deviceArtifactOwner');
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
  return { userScope, cleanup, owner, answer, settle };
}

interface Stored {
  v: number;
  member: string | null;
  owed?: string[];
  calendar?: string[];
}
const record = (): Stored | undefined =>
  h.mem.has(OWNER_KEY) ? (JSON.parse(h.mem.get(OWNER_KEY) as string) as Stored) : undefined;
/** The record says, without qualification, "swept for this person". */
const recordedCleanFor = (member: string | null) => {
  const r = record();
  return r !== undefined && r.v === 1 && r.member === member;
};

/** A is signed in, has used the app, and the record names A. */
async function aHasBeenUsingThePhone(p: ReturnType<typeof phone>, build: 'external-beta' | 'store' = 'external-beta') {
  const app = await launch(p, build);
  await app.answer(A);
  p.memberUsesTheApp();
  p.os.calls.length = 0;
  p.os.travelReleases = 0; // the first launch has no record and sweeps in full
  h.ops.length = 0;
  return app;
}

beforeEach(() => {
  h.mem.clear();
  h.ops.length = 0;
  h.failSet.clear();
  h.failRemove.clear();
});
afterEach(() => {
  delete process.env.EXPO_PUBLIC_BETA_EXTERNAL;
});

// ── 1. a failure is never written down as success ─────────────────────

describe('a sweep that failed is not recorded as a sweep', () => {
  const cases: Array<{ fault: Fault; owed: string }> = [
    { fault: 'notifications-load', owed: 'notifications-cancel' },
    { fault: 'notifications-list', owed: 'notifications-cancel' },
    { fault: 'notifications-cancel-one', owed: 'notifications-cancel' },
    { fault: 'notifications-dismiss', owed: 'notifications-cancel' },
    { fault: 'whoop', owed: 'whoop-wipe' },
    { fault: 'whoop-load', owed: 'whoop-wipe' },
    { fault: 'live-activity', owed: 'live-state-end' },
    { fault: 'diagnostics', owed: 'live-state-end' },
  ];

  for (const { fault, owed } of cases) {
    it(`sign-out with "${fault}" failing: the phone is not recorded as swept, and "${owed}" is owed`, async () => {
      const p = phone();
      const app = await aHasBeenUsingThePhone(p);
      p.os.faults.add(fault);

      await app.answer(SIGNED_OUT);

      expect(recordedCleanFor(null), 'before the fix this read "swept, nobody signed in"').toBe(false);
      expect(recordedCleanFor('user_A'), 'and it must not still vouch for A either').toBe(false);
      expect(record()).toEqual({ v: 2, member: null, owed: [owed], calendar: [] });
      expect(await app.owner.readDeviceArtifactOwner(), 'a plain "who was it swept for" sees no answer').toEqual({ kind: 'unknown' });
    });
  }

  it('one step failing does not stop the others', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('whoop');

    await app.answer(SIGNED_OUT);

    expect(p.leftovers(), 'reminders are still cleared when the WHOOP wipe fails').toEqual([]);
    expect(p.os.liveActivities).toBe(0);
    expect(p.os.whoopLinked).toBe(true);
  });

  it('a failed cancel does not leave delivered reminders in the notification centre as well', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-list');

    await app.answer(SIGNED_OUT);

    expect([...p.os.delivered]).toEqual([]);
    expect([...p.os.scheduled].sort()).toEqual([...REMINDERS, FOREIGN].sort());
  });

  it('one reminder the OS refuses to cancel: the rest go, and the sweep still counts as failed', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-cancel-one');

    await app.answer(B);

    expect(p.leftovers()).toEqual([REMINDERS[0]]);
    expect(recordedCleanFor('user_B')).toBe(false);
  });

  it('every step failing: all three are owed, in a fixed order', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    for (const f of ['whoop', 'notifications-load', 'live-activity'] as Fault[]) p.os.faults.add(f);

    await app.answer(B);

    expect(record()).toEqual({
      v: 2,
      member: 'user_B',
      owed: ['whoop-wipe', 'notifications-cancel', 'live-state-end'],
      calendar: [],
    });
  });

  it('a failed sweep whose record cannot be written leaves no record, never a stale one', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    h.failSet.add(OWNER_KEY);

    await app.answer(B);

    expect(h.mem.has(OWNER_KEY), 'a leftover "swept for A" would be trusted when A returns').toBe(false);
  });

  it('a step that never answers counts as failed and does not hold up the next transition', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    app.cleanup.__setSweepStepDeadlineMsForTests(15);
    p.os.faults.add('notifications-hang');

    await app.answer(SIGNED_OUT);
    expect(record()?.owed).toEqual(['notifications-cancel']);

    p.os.faults.clear();
    await app.answer(B);
    expect(p.leftovers(), 'the sweep behind the stuck one still ran').toEqual([]);
    expect(recordedCleanFor('user_B')).toBe(true);
  });
});

// ── 2. recovery ───────────────────────────────────────────────────────

describe('cold launch: what failed is tried again', () => {
  it('signed out again at the next launch: the owed step runs and the phone is then recorded as swept', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    await app.answer(SIGNED_OUT);
    expect(p.leftovers().length).toBeGreaterThan(0);

    p.os.faults.clear();
    const relaunched = await launch(p, 'external-beta');
    await relaunched.answer(SIGNED_OUT);

    expect(p.leftovers(), 'A’s reminders must not outlive a second launch').toEqual([]);
    expect(recordedCleanFor(null)).toBe(true);
  });

  it('the fault is still there at the next launch: still not recorded as swept, and tried again after that', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    await app.answer(SIGNED_OUT);

    await (await launch(p, 'external-beta')).answer(SIGNED_OUT);
    expect(recordedCleanFor(null)).toBe(false);

    p.os.faults.clear();
    await (await launch(p, 'external-beta')).answer(SIGNED_OUT);
    expect(p.leftovers()).toEqual([]);
    expect(recordedCleanFor(null)).toBe(true);
  });

  it('same member at the next launch: only the owed step is repeated', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    await app.answer(B); // WHOOP wipe and Live Activity went through; reminders did not
    expect(p.os.whoopLinked).toBe(false);

    // B links WHOOP and locks in a Moment of their own.
    p.os.whoopLinked = true;
    p.os.liveActivities = 1;
    p.os.faults.clear();
    p.os.calls.length = 0;

    const relaunched = await launch(p, 'external-beta');
    await relaunched.answer(B);

    expect(p.os.calls, 'the retry reaches the notifications step and nothing else').toEqual(['notifications']);
    expect(p.leftovers(), 'A’s reminders are gone').toEqual([]);
    expect(p.os.whoopLinked, 'B’s own WHOOP link is not the price of a retry').toBe(true);
    expect(p.os.liveActivities, 'nor is B’s own Live Activity').toBe(1);
    expect(recordedCleanFor('user_B')).toBe(true);
  });

  it('same member, WHOOP wipe owed: the wipe is retried and their reminders are left alone', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('whoop');
    await app.answer(B);
    expect(p.os.whoopLinked, 'A’s link is still on the phone').toBe(true);

    p.os.scheduled.add('aforce.moment.b1'); // B's own
    p.os.faults.clear();
    const relaunched = await launch(p, 'external-beta');
    await relaunched.answer(B);

    expect(p.os.whoopLinked).toBe(false);
    expect(p.os.scheduled.has('aforce.moment.b1')).toBe(true);
    expect(recordedCleanFor('user_B')).toBe(true);
  });

  it('a different person at the next launch gets the whole sweep, not just the owed step', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    await app.answer(B);

    p.memberUsesTheApp(); // B's session
    p.os.faults.clear();
    p.os.calls.length = 0;
    const relaunched = await launch(p, 'external-beta');
    await relaunched.answer(A);

    expect(p.os.calls).toEqual(['whoop', 'notifications', 'live-activity']);
    expect(p.leftovers()).toEqual([]);
    expect(p.os.whoopLinked).toBe(false);
    expect(recordedCleanFor('user_A')).toBe(true);
  });

  it('once the retry has gone through, the next launch of the same member sweeps nothing', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('live-activity');
    await app.answer(B);
    p.os.faults.clear();
    await (await launch(p, 'external-beta')).answer(B);

    p.memberUsesTheApp();
    p.os.calls.length = 0;
    await (await launch(p, 'external-beta')).answer(B);

    expect(p.os.calls).toEqual([]);
    expect(p.leftovers().sort()).toEqual([...REMINDERS, 'aforce.moment.m0'].sort());
  });

  it('a record in a shape this build does not write is not trusted', async () => {
    const bad = [
      '{"v":2,"member":"user_A","owed":[],"calendar":[]}',
      '{"v":2,"member":"user_A","owed":["unheard-of"],"calendar":[]}',
      '{"v":2,"member":"user_A","owed":"notifications-cancel","calendar":[]}',
      '{"v":2,"member":"user_A","owed":["whoop-wipe"]}',
      '{"v":2,"member":"user_A","owed":["whoop-wipe"],"calendar":[7]}',
      '{"v":2,"member":"","owed":["whoop-wipe"],"calendar":[]}',
      '{"v":3,"member":"user_A"}',
    ];
    for (const raw of bad) {
      const p = phone();
      p.memberUsesTheApp();
      h.mem.set(OWNER_KEY, raw);
      const app = await launch(p, 'external-beta');
      await app.answer(A);
      expect(p.os.calls, `record ${raw}`).toEqual(['whoop', 'notifications', 'live-activity']);
      expect(p.leftovers(), `record ${raw}`).toEqual([]);
    }
  });
});

describe('rapid switches: a failure in the middle is neither lost nor left recorded as done', () => {
  it('sign-out fails, B signs in at once: B’s sweep clears A’s leftovers and the record is B’s', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    app.userScope.resolveScope(SIGNED_OUT);
    await app.settle();
    p.os.faults.clear();

    app.userScope.resolveScope(B);
    await app.settle();

    expect(p.leftovers()).toEqual([]);
    expect(recordedCleanFor('user_B')).toBe(true);
  });

  it('three answers before any sweep has run, the middle one failing: the last answer decides the record', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    let listCalls = 0;
    const real = p.deps.notifications;
    p.deps.notifications = async () => {
      listCalls += 1;
      if (listCalls === 2) throw new Error('injected: second sweep only');
      return real();
    };
    app.cleanup.__setDeviceCleanupDepsForTests(p.deps);

    app.userScope.resolveScope(SIGNED_OUT);
    app.userScope.resolveScope(B);
    app.userScope.resolveScope(SIGNED_OUT);
    await app.settle();

    expect(listCalls).toBe(3);
    expect(p.leftovers()).toEqual([]);
    expect(recordedCleanFor(null)).toBe(true);
  });

  it('the last of several answers fails: the record names what is owed for that answer', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    let listCalls = 0;
    const real = p.deps.notifications;
    p.deps.notifications = async () => {
      listCalls += 1;
      if (listCalls === 3) throw new Error('injected: third sweep only');
      return real();
    };
    app.cleanup.__setDeviceCleanupDepsForTests(p.deps);

    app.userScope.resolveScope(SIGNED_OUT);
    app.userScope.resolveScope(B);
    app.userScope.resolveScope(A);
    await app.settle();

    expect(record()).toEqual({ v: 2, member: 'user_A', owed: ['notifications-cancel'], calendar: [] });
    p.os.scheduled.add(REMINDERS[0]); // what the cancel that failed left behind

    // A stays signed in across a restart: the owed step runs, and only it.
    p.os.whoopLinked = true;
    p.os.calls.length = 0;
    p.deps.notifications = real;
    await (await launch(p, 'external-beta')).answer(A);
    expect(p.os.calls).toEqual(['notifications']);
    expect(p.leftovers()).toEqual([]);
    expect(p.os.whoopLinked).toBe(true);
  });

  it('A out, A back in, with the first sweep failing: A’s return does not excuse it', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('live-activity');
    app.userScope.resolveScope(SIGNED_OUT);
    await app.settle();
    p.os.faults.clear();
    p.os.calls.length = 0;

    app.userScope.resolveScope(A);
    await app.settle();

    expect(p.os.calls, 'the record was for "nobody", unfinished: A gets a full sweep').toEqual([
      'whoop',
      'notifications',
      'live-activity',
    ]);
    expect(recordedCleanFor('user_A')).toBe(true);
  });
});

// ── 3. not an answer; not an isolated build ───────────────────────────

describe('offline, or not yet known: nothing is retried and nothing is rewritten', () => {
  it('an unverifiable answer with a sweep owed touches neither the OS nor the record', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    await app.answer(B);
    const before = h.mem.get(OWNER_KEY);
    p.os.faults.clear();
    p.os.calls.length = 0;
    h.ops.length = 0;

    await app.answer(OFFLINE);

    expect(p.os.calls, 'a transport failure is not a reason to cancel anything').toEqual([]);
    expect(h.mem.get(OWNER_KEY)).toBe(before);
    expect(h.ops.filter((o) => o.startsWith('set ') || o.startsWith('remove '))).toEqual([]);
  });

  it('cold launch offline with a sweep owed: nothing happens until identity is known, then only the owed step runs', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    await app.answer(B);
    const before = h.mem.get(OWNER_KEY);
    p.os.faults.clear();
    p.os.calls.length = 0;

    const relaunched = await launch(p, 'external-beta');
    await relaunched.answer(OFFLINE);
    expect(p.os.calls).toEqual([]);
    expect(h.mem.get(OWNER_KEY)).toBe(before);

    await relaunched.answer(B); // the network is back and Clerk confirms B
    expect(p.os.calls).toEqual(['notifications']);
    expect(recordedCleanFor('user_B')).toBe(true);
  });

  it('cold launch that never gets past "not yet known" does nothing at all', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('whoop');
    await app.answer(SIGNED_OUT);
    const before = h.mem.get(OWNER_KEY);
    p.os.calls.length = 0;
    h.ops.length = 0;

    const relaunched = await launch(p, 'external-beta');
    await relaunched.settle();

    expect(p.os.calls).toEqual([]);
    expect(h.ops).toEqual([]);
    expect(h.mem.get(OWNER_KEY)).toBe(before);
  });

  it('offline between two members: the member who arrives still gets the whole sweep', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    await app.answer(OFFLINE);
    expect(p.leftovers().length).toBeGreaterThan(0);

    await app.answer(B);

    expect(p.leftovers()).toEqual([]);
    expect(recordedCleanFor('user_B')).toBe(true);
  });
});

describe('store build (per-member storage off): a failed departure is retried in memory and nothing is stored', () => {
  it('the reminder cancel fails at sign-out and is run again when the next person signs in', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p, 'store');
    p.os.faults.add('notifications-load');
    await app.answer(SIGNED_OUT);
    expect(p.leftovers().length).toBeGreaterThan(0);

    p.os.faults.clear();
    p.os.calls.length = 0;
    await app.answer(B);

    expect(p.os.calls, 'only the step that failed; the Live Activity step went through the first time').toEqual(['notifications']);
    expect(p.leftovers()).toEqual([]);
    expect(p.os.whoopLinked, 'nothing stored is destroyed with the flag off').toBe(true);
    expect(h.ops, 'the flag-off laws forbid any storage I/O on this path').toEqual([]);
    expect(h.mem.has(OWNER_KEY)).toBe(false);
  });

  it('nothing is owed once the retry has gone through', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p, 'store');
    p.os.faults.add('live-activity');
    await app.answer(SIGNED_OUT);
    p.os.faults.clear();
    await app.answer(B);

    p.memberUsesTheApp(); // B's own
    p.os.calls.length = 0;
    await app.answer(OFFLINE);
    await app.answer(B);

    expect(p.os.calls, 'B re-confirmed after a network blip keeps B’s own reminders').toEqual([]);
    expect(p.os.liveActivities).toBe(1);
  });

  it('an unverifiable answer does not trigger the retry; the next real answer does', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p, 'store');
    p.os.faults.add('notifications-load');
    await app.answer(SIGNED_OUT);
    p.os.faults.clear();
    p.os.calls.length = 0;

    await app.answer(OFFLINE);
    expect(p.os.calls).toEqual([]);

    await app.answer(SIGNED_OUT);
    expect(p.os.calls).toEqual(['notifications']);
    expect(h.ops).toEqual([]);
  });

  it('a retry that fails again stays owed', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p, 'store');
    p.os.faults.add('notifications-load');
    await app.answer(SIGNED_OUT);
    await app.answer(B); // still failing
    p.os.faults.clear();
    p.os.calls.length = 0;

    await app.answer(OFFLINE);
    await app.answer(B);

    expect(p.os.calls).toEqual(['notifications']);
    expect(p.leftovers()).toEqual([]);
  });

  it('pinned gap: closing the app forgets what was owed, because nothing may be stored here', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p, 'store');
    p.os.faults.add('notifications-load');
    await app.answer(SIGNED_OUT);
    p.os.faults.clear();
    h.ops.length = 0;

    const relaunched = await launch(p, 'store');
    await relaunched.answer(SIGNED_OUT);
    await relaunched.answer(B);

    expect(h.ops).toEqual([]);
    // Not fixed: the external beta does not run this configuration.
    expect(p.leftovers().length).toBeGreaterThan(0);
  });
});

// ── the sign-out calendar purge ───────────────────────────────────────

describe('the sign-out calendar purge: a failed delete is owed, and only ever for the member who signed out', () => {
  const PREFS = '@aforce/calendarPrefs';
  const MARKS = '@aforce/momentPrepared';
  const seed = () => {
    h.mem.set(`${PREFS}:user_A`, 'A-prefs');
    h.mem.set(`${MARKS}:user_A`, 'A-marks');
    h.mem.set(`${PREFS}:user_B`, 'B-prefs');
    h.mem.set(`${MARKS}:user_B`, 'B-marks');
    h.mem.set('@aforce/moments:user_A', 'A-moments'); // not a calendar key
  };
  const removals = () => h.ops.filter((o) => o.startsWith('remove ') && !o.includes('deviceArtifacts')).sort();

  it('one key cannot be removed: the other still is, the purge is owed, and the phone is not recorded as swept', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    seed();
    h.failRemove.add(`${PREFS}:user_A`);

    await app.answer(SIGNED_OUT);

    expect(h.mem.has(`${MARKS}:user_A`)).toBe(false);
    expect(h.mem.has(`${PREFS}:user_A`)).toBe(true);
    expect(record()).toEqual({ v: 2, member: null, owed: [], calendar: ['user_A'] });
  });

  it('the owed purge is finished at the next launch, and removes exactly the two keys it always did', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    seed();
    h.failRemove.add(`${PREFS}:user_A`);
    await app.answer(SIGNED_OUT);
    h.failRemove.clear();
    h.ops.length = 0;
    p.os.calls.length = 0;

    await (await launch(p, 'external-beta')).answer(SIGNED_OUT);

    expect(removals()).toEqual([`remove ${MARKS}:user_A`, `remove ${PREFS}:user_A`].sort());
    expect(h.mem.get(`${PREFS}:user_B`), 'another member’s keys are never touched').toBe('B-prefs');
    expect(h.mem.get('@aforce/moments:user_A'), 'no key outside the two is removed').toBe('A-moments');
    expect(p.os.calls, 'the OS steps went through the first time and are not repeated').toEqual([]);
    expect(recordedCleanFor(null)).toBe(true);
  });

  it('it is also finished when a different member signs in', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    seed();
    h.failRemove.add(`${MARKS}:user_A`);
    await app.answer(SIGNED_OUT);
    h.failRemove.clear();

    await app.answer(B);

    expect(h.mem.has(`${MARKS}:user_A`)).toBe(false);
    expect(h.mem.get(`${MARKS}:user_B`)).toBe('B-marks');
    expect(recordedCleanFor('user_B')).toBe(true);
  });

  it('the same member signing back in keeps their keys; the purge stays owed until they leave again', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    seed();
    h.failRemove.add(`${PREFS}:user_A`);
    await app.answer(SIGNED_OUT);
    h.failRemove.clear();
    h.ops.length = 0;

    await app.answer(A);
    expect(removals(), 'A’s keys are in use again: not removed under them').toEqual([]);
    expect(record()).toEqual({ v: 2, member: 'user_A', owed: [], calendar: ['user_A'] });

    h.mem.set(`${PREFS}:user_A`, 'A-prefs-again');
    await app.answer(SIGNED_OUT);
    expect(h.mem.has(`${PREFS}:user_A`)).toBe(false);
    expect(recordedCleanFor(null)).toBe(true);
  });

  it('an unverifiable answer does not run the owed purge', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    seed();
    h.failRemove.add(`${PREFS}:user_A`);
    await app.answer(SIGNED_OUT);
    h.failRemove.clear();
    h.ops.length = 0;

    await (await launch(p, 'external-beta')).answer(OFFLINE);

    expect(removals()).toEqual([]);
    expect(h.mem.has(`${PREFS}:user_A`)).toBe(true);
  });

  it('store build: no purge, no record, no storage I/O, with or without a failure', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p, 'store');
    seed();
    h.failRemove.add(`${PREFS}:user_A`);
    p.os.faults.add('notifications-load');
    h.ops.length = 0;

    await app.answer(SIGNED_OUT);
    await app.answer(B);

    expect(h.ops).toEqual([]);
    expect(h.mem.get(`${PREFS}:user_A`)).toBe('A-prefs');
  });
});

// ── 7. C1 on top of the Travel alert departure handling (G5, #1475) ────
//
// The Travel release marks EVERY alert registration on the phone as owed a
// release. It is right when a member leaves and wrong at any other time: a
// sweep retry runs for the person the record already names, and by then an
// alert registration on the phone may be theirs. So the release runs once per
// departure and is never among the retried steps. Its own queue
// (`travel/alertBinding.ts`, covered by `travelAlertDeparture.test.ts`)
// retries delivery, bound to the member the registration was made for.

describe('Travel alert release: kept on every departure, never repeated by a sweep retry', () => {
  it('a sweep with a failing step still releases Travel alerts, once, and does not list the release as owed', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');

    const attempted = await app.cleanup.runIsolatedTransition(A, SIGNED_OUT);

    expect(attempted).toEqual([
      'whoop-wipe',
      'notifications-cancel',
      'live-state-end',
      'travel-alerts-release',
      'calendar-purge',
    ]);
    expect(p.os.travelReleases).toBe(1);
    expect(record()).toEqual({ v: 2, member: null, owed: ['notifications-cancel'], calendar: [] });
  });

  it('A leaves with a step failing, B signs in, B restarts: the retry for B does not release B\'s alerts', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    await app.answer(B);
    expect(p.os.travelReleases, 'A left: released once').toBe(1);
    expect(record()).toEqual({ v: 2, member: 'user_B', owed: ['notifications-cancel'], calendar: [] });

    // B has since turned alerts on. Any registration on the phone is now B's.
    p.os.faults.clear();
    p.os.calls.length = 0;
    await (await launch(p, 'external-beta')).answer(B);

    expect(p.os.calls, 'only the owed step ran').toEqual(['notifications']);
    expect(p.os.travelReleases, 'a second release here would switch off B\'s own alerts').toBe(1);
    expect(recordedCleanFor('user_B')).toBe(true);
  });

  it('the retry keeps failing across three launches as the same member: still no further release', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    await app.answer(B);
    for (let i = 0; i < 3; i += 1) await (await launch(p, 'external-beta')).answer(B);

    expect(p.os.travelReleases).toBe(1);
    expect(record()).toEqual({ v: 2, member: 'user_B', owed: ['notifications-cancel'], calendar: [] });
  });

  it('a sweep owed for B, then C signs in instead: C gets the full sweep and the release that goes with it', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('whoop');
    await app.answer(B);
    expect(p.os.travelReleases).toBe(1);

    p.os.faults.clear();
    p.os.calls.length = 0;
    await (await launch(p, 'external-beta')).answer({ status: 'AUTHENTICATED', userId: 'user_C' });

    expect(p.os.calls, 'not B, so not an owed-only retry').toEqual(['whoop', 'notifications', 'live-activity']);
    expect(p.os.travelReleases, 'B left while the app was closed').toBe(2);
    expect(recordedCleanFor('user_C')).toBe(true);
  });

  it('an owed sign-out sweep retried signed out does not release again', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('live-activity');
    await app.answer(SIGNED_OUT);
    expect(p.os.travelReleases).toBe(1);

    p.os.faults.clear();
    await (await launch(p, 'external-beta')).answer(SIGNED_OUT);

    expect(p.os.travelReleases).toBe(1);
    expect(recordedCleanFor(null)).toBe(true);
  });

  it('the release itself failing does not fail the sweep, is not recorded as owed, and is not repeated for the next person', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('travel-release');

    await app.answer(B);

    expect(p.leftovers()).toEqual([]);
    expect(recordedCleanFor('user_B'), 'the three recorded steps went through').toBe(true);

    p.os.faults.clear();
    await (await launch(p, 'external-beta')).answer(B);
    expect(p.os.travelReleases, 'not retried against B').toBe(1);
  });

  it('a release that never answers does not hold the sweep or the transition behind it', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    app.cleanup.__setSweepStepDeadlineMsForTests(15);
    p.os.faults.add('travel-release-hang');

    await app.answer(SIGNED_OUT);
    expect(recordedCleanFor(null)).toBe(true);

    p.os.faults.clear();
    await app.answer(B);
    expect(recordedCleanFor('user_B')).toBe(true);
  });

  it('an answer that is not an answer releases nothing', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p);
    p.os.faults.add('notifications-load');
    await app.answer(SIGNED_OUT);
    const before = h.mem.get(OWNER_KEY);

    await app.answer(OFFLINE);

    expect(p.os.travelReleases).toBe(1);
    expect(h.mem.get(OWNER_KEY)).toBe(before);
  });

  it('store build: a departure releases once; the in-memory retry for the next person does not', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p, 'store');
    p.os.faults.add('notifications-load');

    await app.answer(B);
    expect(p.os.travelReleases, 'A left').toBe(1);

    p.os.faults.clear();
    p.os.calls.length = 0;
    expect(await app.cleanup.retryOwedDepartureCleanup(B)).toEqual(['notifications-cancel']);

    expect(p.os.calls).toEqual(['notifications']);
    expect(p.os.travelReleases, 'B is the one signed in; a release here would be B\'s').toBe(1);
    expect(h.mem.has(OWNER_KEY), 'flag off: nothing stored').toBe(false);
  });

  it('store build: every departure step failing still reports and attempts the release', async () => {
    const p = phone();
    const app = await aHasBeenUsingThePhone(p, 'store');
    for (const f of ['notifications-load', 'live-activity', 'travel-release'] as Fault[]) p.os.faults.add(f);

    expect(await app.cleanup.runMemberDepartureCleanup(A, B)).toEqual([
      'notifications-cancel',
      'live-state-end',
      'travel-alerts-release',
    ]);
    expect(p.os.travelReleases).toBe(1);

    p.os.faults.clear();
    expect(await app.cleanup.retryOwedDepartureCleanup(B)).toEqual(['notifications-cancel', 'live-state-end']);
    expect(p.os.travelReleases).toBe(1);
  });
});
