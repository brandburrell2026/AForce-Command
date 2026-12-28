/**
 * Beta Sprint 006: a One Breath plan left open long past its Moment.
 *
 * Reported on build 245: on Dec 28, Moments and Home were empty while One
 * Breath still showed a plan from Nov 21 as "Locked in", in Quiet.
 *
 * What is pinned here, offline and with synthetic Moments only:
 *  - a plan more than a day past its Moment is not the open plan;
 *  - a Moment that runs through the night is still open the next morning;
 *  - only an unclosed One Breath plan is affected, and a current plan is
 *    never hidden by an old one;
 *  - nothing is written: no Return, no cancellation, no change to the Moment.
 */
import { describe, it, expect, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MOMENT_OPEN_PLAN_STALE_AFTER_HOURS } from '@/config/hydroStateModel';
import { cancelPlan, returnFromPlan, type OneBreathOwners } from '@/services/oneBreath/effects';
import { openPlanStale, openPlanStaleAtMs } from '@/services/momentPreparationLifecycle';
import type { Moment } from '@/types/moments';
import { oneBreathOpensConversation } from '@/utils/oneBreath/conversationRoute';
import { liveActivityDecision, momentReturnRoute } from '@/utils/oneBreath/liveActivity';
import { openOneBreathPlan, openPlanItems, openPlanPhase, resumableDraft } from '@/utils/oneBreath/openPlan';

const HOUR = 3_600_000;
const DAY = MOMENT_OPEN_PLAN_STALE_AFTER_HOURS * HOUR;
const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi, 0).getTime();
const iso = (ms: number) => new Date(ms).toISOString();

/** Sat Nov 21, 9:00 PM local: an evening out. */
const START = at(2026, 11, 21, 21);
const LOCKED_AT = START - 10 * 60_000;
/** Mon Dec 28, 9:00 AM local: the day of the report. */
const DEC_28 = at(2026, 12, 28, 9);

const prep = (over: Record<string, unknown> = {}) => ({
  version: 1, context: 'one_breath', transactionId: 't', reviewedAtIso: iso(START - 5 * HOUR), sealedAtIso: iso(START - 5 * HOUR),
  returnMethod: 'none', destination: '', emergencyNumber: '911', steps: [], policyVersion: 'social-v0.4-phase-a', ...over,
});
const moment = (preparation?: unknown, over: Partial<Moment> = {}): Moment =>
  ({ id: 'nov21', source: 'manual', title: 'Dinner', type: 'social', importance: 'high', startAtIso: iso(START), createdAtIso: iso(START - 6 * HOUR), preparation, ...over }) as Moment;
const sealed = (over: Partial<Moment> = {}) => moment(prep(), over);
const quiet = (over: Partial<Moment> = {}) => moment(prep({ lockedInAtIso: iso(LOCKED_AT) }), over);
const draft = (over: Partial<Moment> = {}) => moment(prep({ sealedAtIso: '' }), over);

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value as object).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe('Sprint 006 · the report: Dec 28, a plan locked in on Nov 21', () => {
  const stored = [quiet()];

  it('is not the open plan, so One Breath has no "Locked in" row and no Quiet to show', () => {
    expect(openOneBreathPlan(stored, DEC_28)).toBeUndefined();
  });

  it('opens on the conversation, fresh, rather than on the old plan', () => {
    expect(oneBreathOpensConversation({ internal: true, hydrated: true, moments: stored, nowMs: DEC_28 })).toBe(true);
  });

  it('shows no Live Activity and the mark lands on Moments', () => {
    expect(liveActivityDecision(stored, DEC_28).kind).toBe('none');
    expect(momentReturnRoute(stored, DEC_28)).toBe('/moments-tab');
  });

  it('the same for a plan sealed on Nov 21 and never locked in', () => {
    expect(openOneBreathPlan([sealed()], DEC_28)).toBeUndefined();
  });

  it('the same for a plan saved on Nov 21 and never sealed: it is not picked up again', () => {
    const old = draft();
    expect(resumableDraft(old)).toBe(true);
    expect(openOneBreathPlan([old], DEC_28)).toBeUndefined();
    expect(resumableDraft(openOneBreathPlan([old], DEC_28))).toBe(false);
    expect(oneBreathOpensConversation({ internal: true, hydrated: true, moments: [old], nowMs: DEC_28 })).toBe(true);
  });

  it('a plan made on Dec 28 is the open plan, with the Nov 21 one still in the store', () => {
    const today = moment(prep({ sealedAtIso: iso(DEC_28 - HOUR) }), { id: 'dec28', title: 'Lift', startAtIso: iso(DEC_28 + 2 * HOUR) });
    expect(openOneBreathPlan([quiet(), today], DEC_28)?.id).toBe('dec28');
    expect(openOneBreathPlan([today, quiet()], DEC_28)?.id).toBe('dec28');
  });
});

describe('Sprint 006 · a Moment that runs through the night is still open', () => {
  it('locked in at 8:50 PM: still Quiet at 2 AM, 7 AM and the next afternoon', () => {
    for (const now of [at(2026, 11, 22, 2), at(2026, 11, 22, 7), at(2026, 11, 22, 15), at(2026, 11, 22, 20, 59)]) {
      const open = openOneBreathPlan([quiet()], now);
      expect(open?.id).toBe('nov21');
      expect(openPlanPhase(open!)).toBe('quiet');
      const row = openPlanItems({ moment: open!, mode: 'rest', nowMs: now })[0];
      expect(row).toMatchObject({ kind: 'moment', pill: 'Locked in' });
    }
  });

  it('midnight changes nothing', () => {
    const before = at(2026, 11, 21, 23, 59);
    const after = at(2026, 11, 22, 0, 1);
    expect(openOneBreathPlan([quiet()], before)?.id).toBe('nov21');
    expect(openOneBreathPlan([quiet()], after)?.id).toBe('nov21');
    expect(openOneBreathPlan([sealed()], after)?.id).toBe('nov21');
  });

  it('"Made it back" and "Heading back" are still offered the next morning', () => {
    const now = at(2026, 11, 22, 7);
    const open = openOneBreathPlan([quiet()], now)!;
    const labels = (mode: 'rest' | 'return') =>
      openPlanItems({ moment: open, mode, nowMs: now }).flatMap((i) => (i.kind === 'actions' ? i.actions.map((a) => a.label) : []));
    expect(labels('rest')).toContain('Heading back?');
    expect(labels('return')).toContain('Made it back ✓');
  });

  it('the line is one full day after the start, to the millisecond', () => {
    expect(openPlanStaleAtMs(quiet())).toBe(START + DAY);
    expect(openOneBreathPlan([quiet()], START + DAY - 1)?.id).toBe('nov21');
    expect(openOneBreathPlan([quiet()], START + DAY)).toBeUndefined();
    expect(openOneBreathPlan([sealed()], START + DAY - 1)?.id).toBe('nov21');
    expect(openOneBreathPlan([sealed()], START + DAY)).toBeUndefined();
  });

  it('a late Lock In is counted from Lock In, not from the start', () => {
    const late = moment(prep({ lockedInAtIso: iso(START + 3 * HOUR) }));
    expect(openPlanStaleAtMs(late)).toBe(START + 3 * HOUR + DAY);
    expect(openOneBreathPlan([late], START + DAY + HOUR)?.id).toBe('nov21');
    expect(openOneBreathPlan([late], START + 3 * HOUR + DAY)).toBeUndefined();
  });

  it('a Moment with a known end is counted from that end: a weekend away stays open through it', () => {
    const weekend = quiet({ endAtIso: iso(START + 60 * HOUR) });
    expect(openOneBreathPlan([weekend], START + 59 * HOUR)?.id).toBe('nov21');
    expect(openOneBreathPlan([weekend], START + 60 * HOUR + DAY - 1)?.id).toBe('nov21');
    expect(openOneBreathPlan([weekend], START + 60 * HOUR + DAY)).toBeUndefined();
  });

  it('an end that is missing, unreadable or before the start is ignored, never guessed', () => {
    for (const endAtIso of [undefined, 'soon', iso(START - HOUR), iso(START)]) {
      expect(openPlanStaleAtMs(quiet({ endAtIso } as Partial<Moment>))).toBe(START + DAY);
    }
  });
});

describe('Sprint 006 · scope: only an unclosed plan, read against a clock that can be read', () => {
  it('a plan the member returned from or cancelled is closed, not stale', () => {
    expect(openPlanStale(moment(prep({ lockedInAtIso: iso(LOCKED_AT), returnedAtIso: iso(START + 2 * HOUR) })), DEC_28)).toBe(false);
    expect(openPlanStale(moment(prep({ cancelledAtIso: iso(START - HOUR) })), DEC_28)).toBe(false);
  });

  it('a plan with no readable time is kept, never dropped', () => {
    const noTime = quiet({ startAtIso: 'not a time' });
    const neither = moment(prep({ lockedInAtIso: 'not a time' }), { startAtIso: '' });
    expect(openPlanStale(neither, DEC_28)).toBe(false);
    expect(openOneBreathPlan([neither], DEC_28)?.id).toBe('nov21');
    // With only Lock In readable, Lock In is the anchor.
    expect(openPlanStaleAtMs(noTime)).toBe(LOCKED_AT + DAY);
  });

  it('an unreadable clock drops nothing', () => {
    expect(openPlanStale(quiet(), NaN)).toBe(false);
    expect(openOneBreathPlan([quiet()], NaN)?.id).toBe('nov21');
  });

  it('a plan from another context is never the One Breath plan, old or new', () => {
    const social = moment(prep({ context: 'social', lockedInAtIso: iso(LOCKED_AT) }));
    expect(openOneBreathPlan([social], START)).toBeUndefined();
    expect(openOneBreathPlan([social], DEC_28)).toBeUndefined();
  });

  it('an old plan with the newest seal does not hide a current one', () => {
    const current = moment(prep({ sealedAtIso: iso(DEC_28 - 3 * DAY) }), { id: 'current', startAtIso: iso(DEC_28 + HOUR) });
    const oldButSealedLater = moment(prep({ sealedAtIso: iso(DEC_28 - 2 * DAY) }), { id: 'old', startAtIso: iso(DEC_28 - 1.5 * DAY) });
    expect(openOneBreathPlan([oldButSealedLater, current], DEC_28)?.id).toBe('current');
  });
});

describe('Sprint 006 · history: nothing is written for a plan that is passed over', () => {
  it('the saved Moments are read and never changed', () => {
    const stored = deepFreeze([quiet(), sealed({ id: 'b' }), draft({ id: 'c' })]);
    const copy = JSON.stringify(stored);
    expect(() => {
      openOneBreathPlan(stored, DEC_28);
      oneBreathOpensConversation({ internal: true, hydrated: true, moments: stored, nowMs: DEC_28 });
      liveActivityDecision(stored, DEC_28);
      stored.forEach((m) => openPlanStale(m, DEC_28));
    }).not.toThrow();
    expect(JSON.stringify(stored)).toBe(copy);
    expect(stored[0]!.preparation!.lockedInAtIso).toBe(iso(LOCKED_AT));
    expect(stored[0]!.preparation!.returnedAtIso).toBeUndefined();
    expect(stored[0]!.preparation!.cancelledAtIso).toBeUndefined();
    expect(stored[0]!.preparation!.replay).toBeUndefined();
  });

  it('no Return, cancellation or Replay is recorded by finding the open plan', () => {
    let moments = [quiet()];
    const commitMoment = vi.fn(async (next: Moment) => {
      moments = [next];
      return next;
    });
    const owners = { commitMoment, moments: () => moments } as unknown as OneBreathOwners;
    openOneBreathPlan(owners.moments(), DEC_28);
    expect(commitMoment).not.toHaveBeenCalled();
  });

  it('the member can still close the old plan themselves, once, by its id', async () => {
    let moments = [quiet()];
    const commitMoment = vi.fn(async (next: Moment) => {
      moments = [next];
      return next;
    });
    const owners = {
      commitMoment,
      lockIn: (commit: () => Promise<unknown>) => commit(),
      moments: () => moments,
      now: () => DEC_28,
    } as unknown as OneBreathOwners;
    await returnFromPlan(owners, 'nov21');
    expect(commitMoment).toHaveBeenCalledTimes(1);
    expect(moments[0]!.preparation!.returnedAtIso).toBe(iso(DEC_28));
    expect(moments[0]!.preparation!.cancelledAtIso).toBeUndefined();
    // Closed is closed: a second tap, or a cancellation after it, records nothing more.
    await returnFromPlan(owners, 'nov21').catch(() => undefined);
    await cancelPlan(owners, 'nov21').catch(() => undefined);
    expect(commitMoment).toHaveBeenCalledTimes(1);
  });
});

describe('Sprint 006 · every reader of the open plan gives it a clock', () => {
  const AOS = join(__dirname, '..', '..', '..');
  function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '__tests__' || name.startsWith('.')) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full, out);
      else if (/\.(ts|tsx)$/.test(name)) out.push(full);
    }
    return out;
  }
  const sources = ['app', 'components', 'services', 'utils', 'hooks', 'store'].flatMap((d) => walk(join(AOS, d)));

  it('no caller asks for the open plan without the time', () => {
    const calls = sources.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/openOneBreathPlan\((.*)$/gm)]
        .filter((m) => !m[1]!.startsWith('moments: readonly Moment[]'))
        .map((m) => ({ file: file.slice(AOS.length + 1), args: m[1]! })),
    );
    expect(calls.length).toBeGreaterThanOrEqual(5);
    for (const call of calls) expect(call.args, call.file).toMatch(/^[\w.]+, (nowMs|args\.nowMs|Date\.now\(\))\)/);
  });

  it('the conversation screen reads the clock again on resume and on coming back to the tab', () => {
    const screen = readFileSync(join(AOS, 'components', 'oneBreath', 'OneBreathConversationScreen.tsx'), 'utf8');
    expect(screen).toMatch(/openOneBreathPlan\(moments\.moments, nowMs\)/);
    const appState = screen.slice(screen.indexOf('AppState.addEventListener("change"'));
    expect(appState.slice(0, appState.indexOf('return () =>'))).toMatch(/else setNowMs\(Date\.now\(\)\)/);
    expect(screen).toMatch(/useFocusEffect\(React\.useCallback\(\(\) => setNowMs\(Date\.now\(\)\), \[\]\)\)/);
  });

  it('the route decides where One Breath opens with the time of the visit', () => {
    const route = readFileSync(join(AOS, 'app', 'one-breath.tsx'), 'utf8');
    expect(route).toMatch(/oneBreathOpensConversation\(\{[^}]*nowMs: Date\.now\(\)[^}]*\}\)/);
  });
});
