/**
 * Beta Sprint 006: restoring a plan that was locked in on Nov 21.
 *
 * The real Moments store and the real Quiet owner, over synthetic storage.
 * Nothing leaves the test: no network, no device, no live service.
 *
 * Restored on Dec 28, the plan is not One Breath's open plan and no longer
 * holds Quiet, and the saved Moment is byte-for-byte what was saved. Restored
 * the next morning, it is still open and still Quiet.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Moment } from '@/types/moments';

const mock = vi.hoisted(() => ({ disk: {} as Record<string, string | null>, member: 'a', generation: 1, writes: 0 }));
vi.mock('../../userScope', () => ({
  subscribeUserScope: () => () => {},
  getUserScopeGeneration: () => mock.generation,
  getScopeState: () => ({ status: 'AUTHENTICATED' }),
}));
vi.mock('../../scopedStorage', () => ({
  scopedStorage: {
    getItem: async () => mock.disk[mock.member] ?? null,
    setItem: async (_k: string, v: string) => {
      mock.writes += 1;
      mock.disk[mock.member] = v;
    },
    removeItem: async () => {
      mock.disk[mock.member] = null;
    },
  },
}));

const HOUR = 3_600_000;
const at = (y: number, mo: number, d: number, h = 0) => new Date(y, mo - 1, d, h, 0, 0).getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const START = at(2026, 11, 21, 21);
const DEC_28 = at(2026, 12, 28, 9);
const NEXT_MORNING = at(2026, 11, 22, 7);

const saved = (context: 'one_breath' | 'social' = 'one_breath', id = 'nov21'): Moment => ({
  id, source: 'manual', title: 'Dinner', type: 'personal', importance: 'high', startAtIso: iso(START), createdAtIso: iso(START - 6 * HOUR),
  preparation: {
    version: 1, context, transactionId: 'lock-one', reviewedAtIso: iso(START - 5 * HOUR), sealedAtIso: iso(START - 5 * HOUR),
    lockedInAtIso: iso(START - 10 * 60_000), returnMethod: 'ride', destination: 'Home', emergencyNumber: '911', steps: [], policyVersion: 'social-v0.4-phase-a',
  },
});

async function restore(nowMs: number) {
  vi.resetModules();
  vi.setSystemTime(nowMs);
  const store = await import('../../momentsStore');
  const quiet = await import('../../quietDelivery');
  const { openOneBreathPlan, openPlanPhase } = await import('@/utils/oneBreath/openPlan');
  await store.hydrateMoments();
  // Let the store's own queued save after hydration settle before reading the disk.
  await new Promise((resolve) => setImmediate(resolve));
  const moments = store.getMomentsState().moments;
  const open = openOneBreathPlan(moments, Date.now());
  return { store, quiet, moments, open, phase: open ? openPlanPhase(open) : undefined };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  mock.disk = {};
  mock.member = 'a';
  mock.generation = 1;
  mock.writes = 0;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Sprint 006 · restore on Dec 28 with a plan locked in on Nov 21', () => {
  it('One Breath has no open plan and the app is not in Quiet', async () => {
    mock.disk.a = JSON.stringify([saved()]);
    const app = await restore(DEC_28);
    expect(app.moments).toHaveLength(1);
    expect(app.open).toBeUndefined();
    expect(app.quiet.quietMomentActive()).toBe(false);
    expect(app.quiet.ordinaryDeliveryBlocked()).toBe(false);
    await expect(app.quiet.scheduleOutsideQuiet(async () => 'scheduled')).resolves.toBe('scheduled');
  });

  it('the saved Moment is exactly what was saved: no Return, no cancellation, no Replay', async () => {
    const before = JSON.stringify([saved()]);
    mock.disk.a = before;
    const app = await restore(DEC_28);
    expect(app.moments).toEqual([saved()]);
    expect(JSON.parse(mock.disk.a!)).toEqual(JSON.parse(before));
    const p = app.moments[0]!.preparation!;
    expect(p.lockedInAtIso).toBe(saved().preparation!.lockedInAtIso);
    expect(p.returnedAtIso).toBeUndefined();
    expect(p.cancelledAtIso).toBeUndefined();
    expect(p.replay).toBeUndefined();
    expect(p.transactionId).toBe('lock-one');
  });

  it('restoring again and again changes nothing more', async () => {
    mock.disk.a = JSON.stringify([saved()]);
    await restore(DEC_28);
    const first = mock.disk.a;
    const again = await restore(DEC_28 + HOUR);
    expect(mock.disk.a).toBe(first);
    expect(again.open).toBeUndefined();
    expect(again.moments).toEqual([saved()]);
  });

  it('a Social plan left locked in since Nov 21 no longer holds Quiet either, and is not changed', async () => {
    mock.disk.a = JSON.stringify([saved('social')]);
    const app = await restore(DEC_28);
    expect(app.quiet.quietMomentActive()).toBe(false);
    expect(app.moments).toEqual([saved('social')]);
  });

  it('the member can still close it themselves through the Moments commit, once', async () => {
    mock.disk.a = JSON.stringify([saved()]);
    const app = await restore(DEC_28);
    const { returnFromPlan } = await import('../../oneBreath/effects');
    const owners = { commitMoment: app.store.commitReviewedMoment, moments: () => app.store.getMomentsState().moments, now: () => DEC_28 } as never;
    await returnFromPlan(owners, 'nov21');
    const closed = app.store.getMomentsState().moments[0]!.preparation!;
    expect(closed.returnedAtIso).toBe(iso(DEC_28));
    expect(closed.cancelledAtIso).toBeUndefined();
    const again = await returnFromPlan(owners, 'nov21');
    expect(again.preparation!.returnedAtIso).toBe(iso(DEC_28));
    expect(JSON.parse(mock.disk.a!)).toHaveLength(1);
  });
});

describe('Sprint 006 · restore the morning after: a valid overnight plan', () => {
  it('is still the open plan, still locked in, and the app is still in Quiet', async () => {
    mock.disk.a = JSON.stringify([saved()]);
    const app = await restore(NEXT_MORNING);
    expect(app.open?.id).toBe('nov21');
    expect(app.phase).toBe('quiet');
    expect(app.quiet.quietMomentActive()).toBe(true);
    expect(app.quiet.ordinaryDeliveryBlocked()).toBe(true);
    await expect(app.quiet.scheduleOutsideQuiet(async () => 'scheduled')).resolves.toBeUndefined();
    expect(app.moments).toEqual([saved()]);
  });

  it('Quiet holds up to one full day after the start and not after, with the clock as the only change', async () => {
    mock.disk.a = JSON.stringify([saved()]);
    const app = await restore(START + 24 * HOUR - 1);
    expect(app.quiet.quietMomentActive()).toBe(true);
    vi.setSystemTime(START + 24 * HOUR);
    expect(app.quiet.quietMomentActive()).toBe(false);
    expect(app.store.getMomentsState().moments).toEqual([saved()]);
  });
});

describe('Sprint 006 · scope: one member’s old plan is theirs alone', () => {
  it('another member restoring on the same phone sees their own current plan, untouched', async () => {
    const current: Moment = { ...saved('one_breath', 'dec28'), startAtIso: iso(DEC_28 - HOUR), preparation: { ...saved().preparation!, lockedInAtIso: iso(DEC_28 - HOUR) } };
    mock.disk.a = JSON.stringify([saved()]);
    mock.disk.b = JSON.stringify([current]);
    const before = { a: mock.disk.a, b: mock.disk.b };

    const a = await restore(DEC_28);
    expect(a.open).toBeUndefined();
    expect(a.quiet.quietMomentActive()).toBe(false);

    mock.member = 'b';
    mock.generation += 1;
    const b = await restore(DEC_28);
    expect(b.open?.id).toBe('dec28');
    expect(b.phase).toBe('quiet');
    expect(b.quiet.quietMomentActive()).toBe(true);
    expect(b.moments).toEqual([current]);
    expect(JSON.parse(mock.disk.a!)).toEqual(JSON.parse(before.a));
    expect(JSON.parse(mock.disk.b!)).toEqual(JSON.parse(before.b));
  });
});
