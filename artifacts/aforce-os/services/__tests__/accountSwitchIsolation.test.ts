/**
 * ACCOUNT SWITCH (Beta Sprint 001) — with the isolation flag OFF.
 *
 * WHAT THIS CHANGE DOES. When a signed-in member leaves (signs out, or is
 * replaced by another member) the scope generation bumps and every scope-aware
 * store drops its memory in the same tick — flag or no flag — so work the
 * departing member started cannot complete in the next person's session. The
 * departing member's reminders are cancelled. Nothing stored is touched.
 *
 * WHAT IT DELIBERATELY DOES NOT DO. It does not decide who the bare (pre-
 * isolation) keys belong to. No owner is recorded, inferred from who signs in
 * first, or guessed after a storage failure. Bytes that were on the handset
 * before a member signed in are never attributed, copied, moved or deleted.
 *
 * WHAT IS STILL OPEN. With the flag off the storage facade still resolves to
 * the bare keys for everyone, so a store that re-hydrates in B's session reads
 * what A saved. That is release blocker RA-N2 and it is PINNED below as a
 * blocker, not asserted away: closing it is the founder-gated cutover.
 *
 * Behavioural, like `identityScopeLaws`: the real state machine, the real
 * storage facade and the real Moments store over an in-memory backing store.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

const { mem, gate, io, ops } = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  gate: { read: null as Promise<void> | null },
  io: { failReads: false, failWrites: false },
  ops: [] as string[],
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      ops.push(`get ${k}`);
      if (io.failReads) throw new Error('storage unavailable');
      if (gate.read) await gate.read;
      return mem.has(k) ? (mem.get(k) as string) : null;
    },
    setItem: async (k: string, v: string) => {
      ops.push(`set ${k}`);
      if (io.failWrites) throw new Error('storage full');
      mem.set(k, v);
    },
    removeItem: async (k: string) => {
      ops.push(`remove ${k}`);
      if (io.failWrites) throw new Error('storage full');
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
const UNKNOWN = { status: 'UNVERIFIABLE', reason: 'watchdog' } as const;

/**
 * A launch: fresh modules, the flag OFF (the store default). The external beta
 * builds no longer run this way — see `externalBetaMemberIsolation.test.ts`.
 */
async function launch() {
  vi.resetModules();
  const userScope = await import('../userScope');
  const scoped = await import('../scopedStorage');
  const queue = await import('../scopedWriteQueue');
  userScope.__resetUserScopeForTests();
  userScope.beginScopeResolution();
  return { userScope, scoped, queue };
}

/** Count RAM resets and expose the generation. */
function watch(userScope: Awaited<ReturnType<typeof launch>>['userScope']) {
  const seen = { resets: 0 };
  userScope.subscribeUserScope(() => {
    seen.resets += 1;
  });
  return seen;
}

/** What a member left on the handset under the pre-isolation keys. */
function seedUnownedData() {
  mem.set('@aforce/moments', 'A-MOMENTS');
  mem.set('@aforce/calendarPrefs', 'A-CAL');
  mem.set('aforce.reminderLevel', 'aggressive');
  mem.set('sec:aforce.profile', 'A-PROFILE');
}
const snapshot = () => JSON.stringify([...mem.entries()].sort());

beforeEach(() => {
  mem.clear();
  ops.length = 0;
  gate.read = null;
  io.failReads = false;
  io.failWrites = false;
});

// ── nobody is made the owner of data that was already there ───────────

describe('unowned data on the handset is never claimed by whoever signs in first', () => {
  it('A’s data on disk → B is first to sign in: nothing is attributed, copied, moved or deleted', async () => {
    seedUnownedData();
    const before = snapshot();
    const { userScope } = await launch();

    userScope.resolveScope(B); // B is the first member this build ever sees
    await userScope.migrationSettled();
    await userScope.scopeCleanupSettled();
    userScope.resolveScope(SIGNED_OUT);
    userScope.resolveScope(B);
    await userScope.migrationSettled();
    await userScope.scopeCleanupSettled();

    expect(snapshot(), 'every pre-existing byte is exactly as it was').toBe(before);
    expect(ops, 'signing in, out and in again performs no storage I/O at all').toEqual([]);
    expect(
      [...mem.keys()].filter((k) => /owner|user_B|user_A|quarantin/i.test(k)),
      'no ownership marker, no per-member copy, no cutover marker',
    ).toEqual([]);
    expect(userScope.isScopeIsolationEnabled(), 'the flag is not turned on').toBe(false);
    // MUTATION: record the first member to authenticate as the owner of the
    // bare keys → an `owner` key appears and `ops` is no longer empty.
  });

  it('the same holds before anyone has signed in', async () => {
    seedUnownedData();
    const before = snapshot();
    const { userScope } = await launch();
    userScope.resolveScope(SIGNED_OUT);
    await userScope.scopeCleanupSettled();
    expect(snapshot()).toBe(before);
    expect(ops).toEqual([]);
  });

  it('a first sign-in is not a boundary: no reset, no voided work, no cleanup', async () => {
    const { userScope, queue } = await launch();
    const seen = watch(userScope);
    let cleanups = 0;
    userScope.registerScopeCleanup(async () => {
      cleanups += 1;
    });
    const token = queue.captureScope();

    userScope.resolveScope(SIGNED_OUT); // cold start, signed out
    userScope.resolveScope(B); // first sign-in
    userScope.resolveScope(B); // re-affirmed
    await userScope.scopeCleanupSettled();

    expect(seen.resets, 'what the person entered on the way in must survive').toBe(0);
    expect(queue.isScopeCurrent(token)).toBe(true);
    expect(cleanups).toBe(0);
  });

  it('when storage is failing, identity still resolves and still nobody is given the data', async () => {
    seedUnownedData();
    const before = snapshot();
    io.failReads = true;
    io.failWrites = true;
    const { userScope, scoped } = await launch();
    const seen = watch(userScope);

    userScope.resolveScope(B);
    expect(userScope.getScopeState(), 'identity never waits on storage').toEqual(B);
    // The facade reports the failure; it does not substitute another answer.
    await expect(scoped.scopedStorage.getItem('@aforce/moments')).rejects.toThrow('storage unavailable');
    await expect(scoped.scopedStorage.setItem('@aforce/moments', 'B')).rejects.toThrow('storage full');

    // The boundary does not depend on storage either.
    userScope.resolveScope(SIGNED_OUT);
    expect(seen.resets).toBe(1);
    await userScope.scopeCleanupSettled();

    expect(snapshot(), 'a failing disk must not lose or re-assign anything').toBe(before);
    expect(ops.filter((o) => /owner/i.test(o)), 'no owner lookup or owner write is ever attempted').toEqual([]);
  });

  it('BLOCKER RA-N2 (pinned, not fixed): with the flag off the facade still serves the bare key to B', async () => {
    // This is the remaining storage exposure, stated as a test so nobody reads
    // this suite as proof of isolation. It is NOT closed by assigning the bare
    // keys to the first member to sign in. When the cutover lands this
    // assertion must be inverted deliberately, in that change.
    seedUnownedData();
    const { userScope, scoped } = await launch();
    userScope.resolveScope(B);
    expect(userScope.resolveNamespace()).toEqual({ kind: 'legacy-global' });
    expect(await scoped.scopedStorage.getItem('@aforce/moments')).toBe('A-MOMENTS');
  });
});

// ── a departure is a boundary ─────────────────────────────────────────

describe('a member leaving invalidates memory in the same tick, flag off', () => {
  it('A → sign out', async () => {
    const { userScope } = await launch();
    userScope.resolveScope(A);
    const seen = watch(userScope);
    const before = userScope.getUserScopeGeneration();
    userScope.resolveScope(SIGNED_OUT);
    // Synchronous: no await between the transition and these checks.
    expect(seen.resets).toBe(1);
    expect(userScope.getUserScopeGeneration()).toBe(before + 1);
  });

  it('A → B directly', async () => {
    const { userScope } = await launch();
    userScope.resolveScope(A);
    const seen = watch(userScope);
    userScope.resolveScope(B);
    expect(seen.resets).toBe(1);
  });

  it('A → sign out → B: the boundary is at the sign-out, once', async () => {
    const { userScope } = await launch();
    userScope.resolveScope(A);
    const seen = watch(userScope);
    userScope.resolveScope(SIGNED_OUT);
    userScope.resolveScope(B);
    expect(seen.resets).toBe(1);
  });

  it('a transport failure is not a departure; a different member after it is', async () => {
    const { userScope } = await launch();
    userScope.resolveScope(A);
    const seen = watch(userScope);

    userScope.resolveScope(UNKNOWN);
    userScope.resolveScope(A);
    expect(seen.resets, 'A → unknown → A departs nobody').toBe(0);

    userScope.resolveScope(UNKNOWN);
    userScope.resolveScope(B);
    expect(seen.resets, 'A → unknown → B: A has left').toBe(1);
    // MUTATION: compare against `prev` instead of the last affirmed member →
    // the hop hides the departure and this stays 0.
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
    expect(outcome.value, 'A’s in-flight response must not be handed to B’s session').toBeNull();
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
    expect(mem.has('@aforce/x'), 'A’s late write must not land during B’s session').toBe(false);
  });

  it('a result captured under A is not committed after A leaves', async () => {
    const { userScope, queue } = await launch();
    userScope.resolveScope(A);
    const token = queue.captureScope();
    userScope.resolveScope(SIGNED_OUT);
    let applied = false;
    expect(queue.commitIfCurrent(token, () => (applied = true))).toBe(false);
    expect(applied).toBe(false);
  });

  it('with the flag ON nothing is added: one boundary per change, as before', async () => {
    const { userScope } = await launch();
    userScope.setScopeIsolationEnabled(true);
    userScope.resolveScope(A);
    const seen = watch(userScope);
    const before = userScope.getUserScopeGeneration();
    userScope.resolveScope(B);
    expect(seen.resets).toBe(1);
    expect(userScope.getUserScopeGeneration()).toBe(before + 1);
  });
});

// ── the stores that were named ────────────────────────────────────────

describe('Moments and Quiet: memory does not carry across a departure', () => {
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

  it('A’s Moments and Quiet are gone from memory the instant A leaves', async () => {
    const { userScope } = await launch();
    const store = await import('../momentsStore');
    const quiet = await import('../quietDelivery');
    userScope.resolveScope(A);
    await store.hydrateMoments();
    await store.commitReviewedMoment(moment('a1', true) as never);
    expect(store.getMomentsState().moments.map((m) => m.id)).toEqual(['a1']);
    expect(quiet.quietMomentActive(), 'precondition: A is in a Quiet Moment').toBe(true);
    const onDisk = mem.get('@aforce/moments');

    userScope.resolveScope(SIGNED_OUT);
    // Synchronous — no await since the transition.
    expect(store.getMomentsState(), 'nothing of A is left in memory').toEqual({ moments: [], hydrated: false });
    expect(quiet.quietMomentActive(), 'A’s in-memory Quiet does not carry over').toBe(false);
    expect(mem.get('@aforce/moments'), 'and A’s saved Moment is untouched on disk').toBe(onDisk);
    // What B’s store reads back from that bare key is blocker RA-N2 (above).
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
    const { runMemberDepartureCleanup } = await import('../userScopeCleanup');
    // Beta Sprint 004 added 'live-state-end' (the Live Activity) and, in the
    // G5 follow-up, 'travel-alerts-release'. Still nothing of the member's is removed.
    const departure = ['notifications-cancel', 'live-state-end', 'travel-alerts-release'];
    expect(await runMemberDepartureCleanup(A, SIGNED_OUT)).toEqual(departure);
    expect(await runMemberDepartureCleanup(A, B)).toEqual(departure);
    // A cold start, a first sign-in, a re-affirmation and a transport failure
    // depart nobody.
    expect(await runMemberDepartureCleanup({ status: 'UNRESOLVED' }, A)).toEqual([]);
    expect(await runMemberDepartureCleanup(SIGNED_OUT, B)).toEqual([]);
    expect(await runMemberDepartureCleanup(A, A)).toEqual([]);
    expect(await runMemberDepartureCleanup(A, UNKNOWN)).toEqual([]);
  });

  it('the pipeline is told WHO left, even across a transport failure', async () => {
    const { userScope } = await launch();
    const calls: string[] = [];
    userScope.registerScopeCleanup(async (prev, next) => {
      calls.push(`${prev.status === 'AUTHENTICATED' ? prev.userId : prev.status} → ${next.status === 'AUTHENTICATED' ? next.userId : next.status}`);
    });
    userScope.resolveScope(A);
    userScope.resolveScope(UNKNOWN);
    userScope.resolveScope(B);
    await userScope.scopeCleanupSettled();
    userScope.resolveScope(SIGNED_OUT);
    await userScope.scopeCleanupSettled();
    expect(calls).toEqual(['user_A → user_B', 'user_B → ANONYMOUS']);
  });

  it('the wired pipeline deletes no stored data while the flag is off', async () => {
    seedUnownedData();
    mem.set('@aforce/calendarPrefs:user_A', 'A-SCOPED-CAL');
    mem.set('@aforce/momentPrepared:user_A', 'A-SCOPED-PREP');
    const before = snapshot();
    const { userScope } = await launch();
    const cleanup = await import('../userScopeCleanup');
    cleanup.__resetUserScopeCleanupForTests();
    cleanup.wireUserScopeCleanup();

    userScope.resolveScope(A);
    userScope.resolveScope(SIGNED_OUT);
    await userScope.scopeCleanupSettled();
    userScope.resolveScope(B);
    userScope.resolveScope(A);
    await userScope.scopeCleanupSettled();

    // With the flag ON a sign-out deletes the two scoped calendar keys (O-2).
    // Off, it must not: no destructive cleanup on this path.
    expect(snapshot()).toBe(before);
    expect(ops.filter((o) => o.startsWith('remove')), 'no delete is even attempted').toEqual([]);
  });
});
