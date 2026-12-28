/**
 * ACCOUNT-SWITCH ISOLATION (Beta Sprint 001) — with the isolation flag OFF.
 *
 * The defect: `per_user_storage_isolation_enabled` is false in every store and
 * external-beta build, so A → sign out → B (or A → B directly) handed B every
 * record A had saved on the handset, and no store was told the person changed.
 *
 * The fix under test: the pre-isolation (bare-key) namespace is bound to ONE
 * member — the first to authenticate once the binding has been read. That
 * member keeps the bare keys byte for byte. Anyone else gets their own keys,
 * a signed-out handset reads empty, and every change of hands invalidates RAM
 * synchronously. Nothing is copied, renamed or deleted, and the flag is never
 * turned on.
 *
 * Behavioural, like `identityScopeLaws`: every case drives the real state
 * machine, the real storage facade and (for Moments) the real store over an
 * in-memory backing store, and asserts on OBSERVED KEYS AND VALUES.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const { mem, gate, fail } = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  gate: { read: null as Promise<void> | null },
  fail: { ownerRead: false },
}));

const OWNER_KEY = 'aforce.identity.legacyNamespaceOwner';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      if (k === OWNER_KEY && fail.ownerRead) throw new Error('storage unavailable');
      if (k !== OWNER_KEY && gate.read) await gate.read;
      return mem.has(k) ? (mem.get(k) as string) : null;
    },
    setItem: async (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: async (k: string) => {
      mem.delete(k);
    },
  },
}));

vi.mock('../secureStorage', () => ({
  secureKV: {
    getItem: async (k: string) => (mem.has(`sec:${k}`) ? (mem.get(`sec:${k}`) as string) : null),
    setItem: async (k: string, v: string) => {
      mem.set(`sec:${k}`, v);
    },
    removeItem: async (k: string) => {
      mem.delete(`sec:${k}`);
    },
  },
}));

const A = { status: 'AUTHENTICATED', userId: 'user_A' } as const;
const B = { status: 'AUTHENTICATED', userId: 'user_B' } as const;
const SIGNED_OUT = { status: 'ANONYMOUS' } as const;

/** A launch: fresh modules, the flag OFF, the owner marker read. */
async function launch() {
  vi.resetModules();
  const userScope = await import('../userScope');
  const scoped = await import('../scopedStorage');
  const queue = await import('../scopedWriteQueue');
  userScope.__resetUserScopeForTests();
  userScope.beginScopeResolution();
  await userScope.legacyBindingSettled();
  return { userScope, scoped, queue };
}

beforeEach(() => {
  mem.clear();
  gate.read = null;
  fail.ownerRead = false;
});

// ── the owner is untouched ────────────────────────────────────────────

describe('the first member keeps the handset exactly as it was', () => {
  it('reads and writes the bare keys, and the flag stays off', async () => {
    mem.set('@aforce/moments', 'A-EXISTING');
    const { userScope, scoped } = await launch();
    userScope.resolveScope(A);

    expect(userScope.isScopeIsolationEnabled()).toBe(false);
    expect(await scoped.scopedStorage.getItem('@aforce/moments')).toBe('A-EXISTING');
    await scoped.scopedStorage.setItem('@aforce/x', 'A-NEW');
    expect(mem.get('@aforce/x')).toBe('A-NEW');
    expect(mem.get(OWNER_KEY)).toBe('user_A');
    // Only the marker was added. No scoped copy, no quarantine flag.
    expect([...mem.keys()].sort()).toEqual(['@aforce/moments', '@aforce/x', OWNER_KEY].sort());
  });

  it('what a person saved before signing up is theirs after signing up', async () => {
    const { userScope, scoped } = await launch();
    userScope.resolveScope(SIGNED_OUT);
    await scoped.scopedStorage.setItem('@aforce/x', 'ONBOARDING');
    userScope.resolveScope(A);
    expect(await scoped.scopedStorage.getItem('@aforce/x')).toBe('ONBOARDING');
  });

  it('claiming is not a change of hands: no RAM reset, no voided write', async () => {
    const { userScope, queue } = await launch();
    userScope.resolveScope(SIGNED_OUT);
    let resets = 0;
    userScope.subscribeUserScope(() => {
      resets += 1;
    });
    const token = queue.captureScope();
    userScope.resolveScope(A);
    expect(resets, 'a first sign-in must not drop what was just entered').toBe(0);
    expect(queue.isScopeCurrent(token)).toBe(true);
  });

  it('the owner is remembered across launches', async () => {
    const first = await launch();
    first.userScope.resolveScope(A);
    await first.scoped.scopedStorage.setItem('@aforce/x', 'A-VALUE');

    const second = await launch();
    second.userScope.resolveScope(B);
    expect(await second.scoped.scopedStorage.getItem('@aforce/x')).toBeNull();

    const third = await launch();
    third.userScope.resolveScope(A);
    expect(await third.scoped.scopedStorage.getItem('@aforce/x')).toBe('A-VALUE');
  });
});

// ── A → sign out → B ──────────────────────────────────────────────────

describe('A → sign out → B', () => {
  it('B never reads what A saved, and never writes over it', async () => {
    const { userScope, scoped } = await launch();
    userScope.resolveScope(A);
    await scoped.scopedStorage.setItem('@aforce/moments', 'A-MOMENTS');
    await scoped.scopedSecureKV.setItem('aforce.profile', 'A-PROFILE');

    userScope.resolveScope(SIGNED_OUT);
    userScope.resolveScope(B);

    expect(await scoped.scopedStorage.getItem('@aforce/moments')).toBeNull();
    expect(await scoped.scopedSecureKV.getItem('aforce.profile')).toBeNull();
    await scoped.scopedStorage.setItem('@aforce/moments', 'B-MOMENTS');
    await scoped.scopedSecureKV.setItem('aforce.profile', 'B-PROFILE');

    expect(mem.get('@aforce/moments'), 'A’s record must be untouched').toBe('A-MOMENTS');
    expect(mem.get('sec:aforce.profile')).toBe('A-PROFILE');
    expect(mem.get('@aforce/moments:user_B')).toBe('B-MOMENTS');
    expect(mem.get('sec:aforce.profile.user_B')).toBe('B-PROFILE');
    // MUTATION: return `legacy-global` for a non-owner → B reads A-MOMENTS.
  });

  it('the signed-out handset shows nothing of A and saves nothing into A', async () => {
    const { userScope, scoped } = await launch();
    userScope.resolveScope(A);
    await scoped.scopedStorage.setItem('@aforce/x', 'A-VALUE');
    userScope.resolveScope(SIGNED_OUT);

    expect(await scoped.scopedStorage.getItem('@aforce/x')).toBeNull();
    await scoped.scopedStorage.setItem('@aforce/x', 'STRANGER');
    await scoped.scopedStorage.removeItem('@aforce/x');
    expect(mem.get('@aforce/x'), 'a signed-out write or delete must not reach A').toBe('A-VALUE');
  });

  it('A signs back in and finds everything, B’s data stays B’s', async () => {
    const { userScope, scoped } = await launch();
    userScope.resolveScope(A);
    await scoped.scopedStorage.setItem('@aforce/x', 'A-VALUE');
    userScope.resolveScope(SIGNED_OUT);
    userScope.resolveScope(B);
    await scoped.scopedStorage.setItem('@aforce/x', 'B-VALUE');
    userScope.resolveScope(SIGNED_OUT);
    userScope.resolveScope(A);

    expect(await scoped.scopedStorage.getItem('@aforce/x')).toBe('A-VALUE');
    expect(mem.get('@aforce/x:user_B')).toBe('B-VALUE');
    expect(mem.get(OWNER_KEY), 'ownership never moves').toBe('user_A');
  });

  it('moves and deletes nothing, and does not start the cutover migration', async () => {
    mem.set('@aforce/moments', 'A-MOMENTS');
    mem.set('@aforce/calendarPrefs', 'A-CAL');
    const { userScope } = await launch();
    userScope.resolveScope(A);
    userScope.resolveScope(SIGNED_OUT);
    userScope.resolveScope(B);
    await userScope.migrationSettled();
    await userScope.scopeCleanupSettled();

    expect(mem.get('@aforce/moments')).toBe('A-MOMENTS');
    expect(mem.get('@aforce/calendarPrefs')).toBe('A-CAL');
    expect(mem.has(userScope.LEGACY_DATA_QUARANTINED_KEY)).toBe(false);
    expect(userScope.isScopeIsolationEnabled()).toBe(false);
  });
});

// ── A → B with no sign-out in between ─────────────────────────────────

describe('A → B directly', () => {
  it('RAM is invalidated in the same tick, before anything async', async () => {
    const { userScope } = await launch();
    userScope.resolveScope(A);
    const seen: string[] = [];
    userScope.subscribeUserScope(() => {
      seen.push(`reset@gen${userScope.getUserScopeGeneration()}`);
    });
    const before = userScope.getUserScopeGeneration();
    userScope.resolveScope(B);
    // Synchronous: asserted with no await between the switch and the check.
    expect(seen).toEqual([`reset@gen${before + 1}`]);
    expect(userScope.resolveNamespace()).toEqual({ kind: 'member', suffix: 'user_B' });
  });

  it('a read A issued that lands after the switch is refused, not returned', async () => {
    const { userScope, scoped } = await launch();
    userScope.resolveScope(A);
    await scoped.scopedStorage.setItem('@aforce/x', 'A-VALUE');

    let release!: () => void;
    gate.read = new Promise<void>((r) => {
      release = r;
    });
    const stale = scoped.scopedStorage.getItem('@aforce/x').then(
      (v) => ({ value: v as string | null, err: null as unknown }),
      (err: unknown) => ({ value: null, err }),
    );
    await Promise.resolve();
    userScope.resolveScope(B);
    release();

    const outcome = await stale;
    expect(outcome.value, 'A’s bytes must not be handed to B’s session').toBeNull();
    expect(outcome.err).toBeInstanceOf(userScope.ScopeChangedError);
    // MUTATION: leave the generation alone with the flag off → 'A-VALUE'.
  });

  it('a write A queued does not run in B’s session', async () => {
    const { userScope, scoped, queue } = await launch();
    userScope.resolveScope(A);
    const enqueue = queue.createScopedWriteQueue();
    let hold!: () => void;
    const first = enqueue(() => new Promise<void>((r) => (hold = r)));
    const queued = enqueue(() => scoped.scopedStorage.setItem('@aforce/x', 'A-LATE'));
    await Promise.resolve();
    userScope.resolveScope(B);
    hold();
    await first;
    await queued;
    expect([...mem.keys()].filter((k) => k.startsWith('@aforce/x'))).toEqual([]);
  });
});

// ── a different member opens the app cold ─────────────────────────────

describe('cold start on a handset that already has an owner', () => {
  it('work issued before identity is known waits, then lands under the member', async () => {
    mem.set(OWNER_KEY, 'user_A');
    mem.set('@aforce/x', 'A-VALUE');
    const { userScope, scoped } = await launch();

    const read = scoped.scopedStorage.getItem('@aforce/x');
    const write = scoped.scopedStorage.setItem('@aforce/y', 'B-VALUE');
    let settled = false;
    void read.then(() => {
      settled = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(settled, 'must not be served from the owner’s keys on a guess').toBe(false);

    userScope.resolveScope(B);
    expect(await read).toBeNull();
    await write;
    expect(mem.get('@aforce/y:user_B')).toBe('B-VALUE');
    expect(mem.has('@aforce/y')).toBe(false);
  });

  it('nothing is served while the owner marker is still being read', async () => {
    mem.set(OWNER_KEY, 'user_A');
    vi.resetModules();
    const userScope = await import('../userScope');
    userScope.__resetUserScopeForTests();
    userScope.beginScopeResolution();
    // Identity answers BEFORE the marker read settles.
    userScope.resolveScope(B);
    expect(userScope.resolveNamespace()).toEqual({ kind: 'pending' });
    await userScope.legacyBindingSettled();
    expect(userScope.resolveNamespace()).toEqual({ kind: 'member', suffix: 'user_B' });
    expect(mem.get(OWNER_KEY)).toBe('user_A');
  });

  it('an unreadable marker gives the legacy keys to nobody', async () => {
    mem.set('@aforce/x', 'SOMEONE');
    fail.ownerRead = true;
    const { userScope, scoped } = await launch();
    userScope.resolveScope(B);

    expect(await scoped.scopedStorage.getItem('@aforce/x')).toBeNull();
    expect(mem.has(OWNER_KEY), 'a guess is never written down').toBe(false);
    expect(mem.get('@aforce/x')).toBe('SOMEONE');
    // MUTATION: treat a failed read as "nobody owns it" → B claims and reads.
  });

  it('an unverifiable identity is refused once the handset has an owner', async () => {
    mem.set(OWNER_KEY, 'user_A');
    const { userScope, scoped } = await launch();
    userScope.resolveScope({ status: 'UNVERIFIABLE', reason: 'signed_in_without_user_id' });
    await expect(scoped.scopedStorage.getItem('@aforce/x')).rejects.toThrow(
      userScope.ScopeUnavailableError,
    );
  });
});

// ── the stores that were named ────────────────────────────────────────

describe('Moments and Quiet do not cross members', () => {
  const moment = (id: string, lockedIn: boolean) => ({
    id,
    source: 'manual',
    title: `Private ${id}`,
    type: 'personal',
    importance: 'high',
    startAtIso: new Date(Date.now() + 30 * 60_000).toISOString(),
    createdAtIso: new Date().toISOString(),
    ...(lockedIn
      ? {
          preparation: {
            version: 1,
            context: 'social',
            transactionId: `review-${id}`,
            reviewedAtIso: new Date().toISOString(),
            sealedAtIso: new Date().toISOString(),
            lockedInAtIso: new Date().toISOString(),
            returnMethod: 'ride',
            destination: 'Hotel',
            emergencyNumber: '911',
            steps: [],
            policyVersion: 'social-v0.4-phase-a',
          },
        }
      : {}),
  });

  it('A’s Moments are gone from memory the instant A leaves, and B hydrates none of them', async () => {
    const { userScope } = await launch();
    const store = await import('../momentsStore');
    const quiet = await import('../quietDelivery');
    userScope.resolveScope(A);
    await store.hydrateMoments();
    await store.commitReviewedMoment(moment('a1', true) as never);
    expect(store.getMomentsState().moments.map((m) => m.id)).toEqual(['a1']);
    expect(quiet.quietMomentActive(), 'precondition: A is in a Quiet Moment').toBe(true);

    userScope.resolveScope(SIGNED_OUT);
    // Synchronous — no await since the transition.
    expect(store.getMomentsState()).toEqual({ moments: [], hydrated: false });
    expect(quiet.quietMomentActive(), 'A’s Quiet must not silence the next person').toBe(false);

    userScope.resolveScope(B);
    await store.hydrateMoments();
    expect(store.getMomentsState()).toEqual({ moments: [], hydrated: true });
    expect(quiet.quietMomentActive()).toBe(false);

    store.addMoment(moment('b1', false) as never);
    await new Promise((r) => setTimeout(r, 0));
    expect(JSON.parse(mem.get('@aforce/moments:user_B') as string).map((m: { id: string }) => m.id)).toEqual(['b1']);
    expect(JSON.parse(mem.get('@aforce/moments') as string).map((m: { id: string }) => m.id)).toEqual(['a1']);

    // …and A gets theirs back, B’s is not among them.
    userScope.resolveScope(A);
    await store.hydrateMoments();
    expect(store.getMomentsState().moments.map((m) => m.id)).toEqual(['a1']);
  });

  it('a hydrate A started cannot publish into B’s session', async () => {
    mem.set('@aforce/moments', JSON.stringify([moment('a1', false)]));
    const { userScope } = await launch();
    const store = await import('../momentsStore');
    userScope.resolveScope(A);

    let release!: () => void;
    gate.read = new Promise<void>((r) => {
      release = r;
    });
    const hydrating = store.hydrateMoments();
    await Promise.resolve();
    userScope.resolveScope(B);
    release();
    await hydrating;
    gate.read = null;

    expect(store.getMomentsState().moments, 'a late response is dropped').toEqual([]);
  });
});

// ── reminders, and nothing destructive ────────────────────────────────

describe('cleanup with the flag off cancels reminders and destroys nothing', () => {
  it('cancels only when a member actually leaves', async () => {
    const { runLegacyOwnerCleanup } = await import('../userScopeCleanup');
    expect(await runLegacyOwnerCleanup(A, SIGNED_OUT)).toEqual(['notifications-cancel']);
    expect(await runLegacyOwnerCleanup(A, B)).toEqual(['notifications-cancel']);
    // A cold start, a first sign-in, a re-affirmation and a transport failure
    // depart nobody.
    expect(await runLegacyOwnerCleanup({ status: 'UNRESOLVED' }, A)).toEqual([]);
    expect(await runLegacyOwnerCleanup(SIGNED_OUT, B)).toEqual([]);
    expect(await runLegacyOwnerCleanup(A, A)).toEqual([]);
    expect(await runLegacyOwnerCleanup(A, { status: 'UNVERIFIABLE', reason: 'watchdog' })).toEqual([]);
  });

  it('the wired pipeline never purges stored data while the flag is off', async () => {
    const { userScope, scoped } = await launch();
    const cleanup = await import('../userScopeCleanup');
    cleanup.__resetUserScopeCleanupForTests();
    cleanup.wireUserScopeCleanup();

    userScope.resolveScope(A);
    userScope.resolveScope(SIGNED_OUT);
    userScope.resolveScope(B);
    await scoped.scopedStorage.setItem('@aforce/calendarPrefs', 'B-CAL');
    await scoped.scopedStorage.setItem('@aforce/momentPrepared', 'B-PREP');
    userScope.resolveScope(SIGNED_OUT);
    await userScope.scopeCleanupSettled();

    // With the flag ON this sign-out deletes both keys (O-2). Off, it must not.
    expect(mem.get('@aforce/calendarPrefs:user_B')).toBe('B-CAL');
    expect(mem.get('@aforce/momentPrepared:user_B')).toBe('B-PREP');
  });
});

// ── nothing changes where the binding is not in play ──────────────────

describe('unchanged paths', () => {
  it('with the flag ON the binding is inert: no owner is ever claimed', async () => {
    const { userScope, scoped } = await launch();
    userScope.setScopeIsolationEnabled(true);
    userScope.resolveScope(A);
    await scoped.scopedStorage.setItem('@aforce/x', 'A-VALUE');
    expect(mem.get('@aforce/x:user_A')).toBe('A-VALUE');
    expect(mem.has(OWNER_KEY)).toBe(false);
  });

  it('a first run with nobody signed in still uses the bare keys', async () => {
    const { userScope, scoped } = await launch();
    await scoped.scopedStorage.setItem('@aforce/x', 'PRE-AUTH');
    expect(mem.get('@aforce/x')).toBe('PRE-AUTH');
    expect(userScope.getUserScopeGeneration()).toBeGreaterThanOrEqual(0);
  });
});
