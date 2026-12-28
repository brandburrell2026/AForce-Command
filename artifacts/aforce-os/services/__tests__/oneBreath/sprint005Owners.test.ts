/**
 * Beta Sprint 005 — the same five scenarios, run against the owning services
 * with synthetic local stand-ins (`docs/release/SPRINT005-ONE-BREATH.md`).
 *
 *  - CB2: the answer reaches the screen and no owner is asked for anything.
 *  - CB11: after a Moment has been returned from, with learning off, the
 *    Replay answer is saved as a note and the lessons service keeps no lesson.
 *  - S5, S6, S9: even with Social forced on, which no screen does, the
 *    controller asks no owner for anything and shows no step.
 *
 * No network, no device, no real storage.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOneBreathConversation, type ConversationHost } from '@/services/oneBreath/conversationController';
import { saveReplay, type OneBreathOwners } from '@/services/oneBreath/effects';
import type { Moment } from '@/types/moments';
import { conversationView } from '@/utils/oneBreath/conversation';
import { ONE_BREATH_LINES, type OneBreathContext, type OneBreathInput } from '@/utils/oneBreath/session';
import { REPLAY_LINES, lessonSaveOutcome, replayItems } from '@/utils/oneBreath/replayItems';

const mock = vi.hoisted(() => ({ disk: null as string | null, writes: 0 }));
vi.mock('@/services/userScope', () => ({ subscribeUserScope: () => () => {} }));
vi.mock('@/services/scopedStorage', () => ({
  scopedStorage: {
    getItem: async () => mock.disk,
    setItem: async (_k: string, v: string) => {
      mock.writes += 1;
      mock.disk = v;
    },
  },
}));

const NOW = new Date(2026, 10, 19, 10, 0, 0).getTime();
const say = (words: string): OneBreathInput => ({ kind: 'say', words, via: 'typed' });
const tap = (control: string, value?: string): OneBreathInput => ({ kind: 'tap', control, value });

function setup(start: Moment[] = [], ctx: Partial<OneBreathContext> = {}) {
  let moments = start;
  const commitMoment = vi.fn(async (next: Moment, expected?: Moment, current?: () => boolean) => {
    if (JSON.stringify(moments.find((m) => m.id === next.id)) !== JSON.stringify(expected)) throw new Error('changed');
    if (current && !current()) throw new Error('stale');
    moments = [...moments.filter((m) => m.id !== next.id), next];
    return next;
  });
  const owners = {
    commitMoment,
    lockIn: vi.fn(async (commit: () => Promise<unknown>) => commit()),
    logWater: vi.fn(async () => 'intake-1'),
    undoWater: vi.fn(async () => true),
    recordDrink: vi.fn(async () => ({})),
    removeDrink: vi.fn(async () => true),
    moments: () => moments,
    command: () => ({ id: 'cmd-1', action: 'Drink 12 oz of water.' }),
    now: () => Date.now(),
  };
  const opened: string[] = [];
  const host: ConversationHost = {
    context: () => ({ nowIso: new Date(Date.now()).toISOString(), social: false, momentInWindow: false, learningOn: false, interpreterReachable: true, networkUp: true, ...ctx }),
    owners: owners as unknown as OneBreathOwners,
    openScreen: (screen) => (opened.push(screen), true),
    clock: (iso) => new Date(iso).toISOString().slice(11, 16),
  };
  const c = createOneBreathConversation(host);
  const view = () => {
    const s = c.getSnapshot();
    return conversationView(s.entries, s, { state: s.session, planRows: s.planRows, planNote: s.planNote, planError: s.planError });
  };
  const asked = () => [owners.commitMoment, owners.lockIn, owners.logWater, owners.undoWater, owners.recordDrink, owners.removeDrink].reduce((n, f) => n + f.mock.calls.length, 0);
  return { c, owners: owners as unknown as OneBreathOwners, commitMoment, view, asked, opened, stored: () => moments };
}

const said = (t: ReturnType<typeof setup>) => t.view().items.flatMap((i) => (i.kind === 'ai' ? [i.text] : []));
const steps = (t: ReturnType<typeof setup>) => t.view().items.filter((i) => i.kind === 'step');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.resetModules();
  mock.disk = null;
  mock.writes = 0;
});
afterEach(() => vi.useRealTimers());

describe('CB2 on the screen', () => {
  it('shows the plan\'s time and the unknown travel time; no owner is asked, and the plan still seals once', async () => {
    const t = setup();
    t.c.send(say('Lift tomorrow at 6:30 AM, legs fresh'));
    t.c.send(say('When should I leave the house?'));
    await t.c.settled();
    expect(said(t).pop()).toBe(`Morning lift is Fri, Nov 20 at 6:30 AM. ${ONE_BREATH_LINES.travelTimeUnknown}`);
    expect(steps(t)).toEqual([]);
    expect(t.asked()).toBe(0);
    expect(t.view().awaitingSeal).toBe(true);

    t.c.send(say('seal it'));
    await t.c.settled();
    expect(t.commitMoment).toHaveBeenCalledTimes(1);
    expect(t.stored()).toHaveLength(1);
  });

  it('with no plan being made the member gets the honest limit, not a guess', async () => {
    const t = setup();
    t.c.send(say('When should I leave the house?'));
    await t.c.settled();
    expect(said(t)).toEqual([ONE_BREATH_LINES.limit]);
    expect(t.asked()).toBe(0);
  });
});

describe('S5, S6, S9 with Social forced on: the controller asks no owner and shows no step', () => {
  const INPUTS: [string, OneBreathInput[]][] = [
    ['S6 "Made it back"', [say('Made it back'), say('send it'), tap('made_it_back')]],
    ['S5 invite taps', [tap('invite', 'Tasha'), tap('accept', 'Tasha'), tap('decline', 'Tasha'), tap('decide_later', 'Tasha')]],
    ['S9 remove and block taps', [tap('remove', 'Tasha'), tap('block', 'Tasha'), tap('confirm'), tap('undo')]],
    ['S5 and S9 in words', [say('accept Tasha\u2019s invite'), say('remove Tasha from my Circle'), say('block Tasha'), say('yes')]],
  ];

  it.each(INPUTS)('%s', async (_name, inputs) => {
    for (const networkUp of [true, false]) {
      const t = setup([], { social: true, networkUp });
      inputs.forEach((i) => t.c.send(i));
      vi.advanceTimersByTime(8 * 60 * 60 * 1000);
      await t.c.settled();
      expect(t.asked()).toBe(0);
      expect(t.opened).toEqual([]);
      expect(steps(t)).toEqual([]);
      const s = t.c.getSnapshot();
      expect(s.done.size + s.failed.size + s.queued.size + s.unsure.size).toBe(0);
      expect(s.session.outbox).toEqual([]);
      expect(s.session.shared ?? []).toEqual([]);
      for (const text of said(t)) expect(text).not.toMatch(/\bsent\b|shared|removed|blocked|accepted|made it back|arrived|undone/i);
    }
  });

  it('a tap that does nothing leaves no trace in the conversation', async () => {
    const t = setup([], { social: true });
    [tap('invite', 'Tasha'), tap('remove', 'Tasha'), tap('block', 'Tasha')].forEach((i) => t.c.send(i));
    await t.c.settled();
    expect(t.c.getSnapshot().entries).toEqual([]);
  });

  it('a message approved inside Social still ends as "Not sent": there is no owner to ask', async () => {
    const t = setup([], { social: true });
    t.c.send(say("Let Annette know I'm heading home"));
    t.c.send(say('send it'));
    t.c.send(say('Made it back'));
    vi.advanceTimersByTime(6000);
    await t.c.settled();
    expect(steps(t).map((i) => (i.kind === 'step' ? i.line.label : ''))).toEqual(['Not sent']);
    expect(t.asked()).toBe(0);
  });
});

describe('CB11 after the Moment ends, learning off', () => {
  const START = new Date(2026, 10, 18, 6, 30, 0).toISOString();
  const prep = (over: Record<string, unknown> = {}) => ({ version: 1, context: 'one_breath', transactionId: 't', reviewedAtIso: '2026-11-17T10:00:00Z', sealedAtIso: '2026-11-17T10:00:00Z', returnMethod: 'none', destination: '', emergencyNumber: '911', steps: [{ atIso: START, action: 'Water first.' }], policyVersion: 'p', lockedInAtIso: '2026-11-18T11:20:00Z', ...over });
  const lift = (preparation: unknown): Moment => ({ id: 'm', source: 'manual', title: 'Morning lift', type: 'training', importance: 'high', startAtIso: START, createdAtIso: '2026-11-17T10:00:00Z', preparation } as Moment);
  const rule = (text: string) => ({ text, scope: 'training' as const, momentId: 'm', momentAtIso: START, nowIso: new Date(NOW).toISOString() });
  const lessons = async (learningOn: boolean) => {
    const s = await import('@/services/momentLessons');
    await s.hydrateMomentLessons();
    s.setLearningOn(learningOn);
    await vi.advanceTimersByTimeAsync(0);
    return s;
  };

  it('a Replay answer is refused until the Moment has been returned from', async () => {
    const t = setup([lift(prep())]);
    await expect(saveReplay(t.owners, 'm', { replay: 'not_really' })).rejects.toThrow('No returned plan.');
    expect(t.commitMoment).not.toHaveBeenCalled();
    expect(t.stored()[0]!.preparation?.replay).toBeUndefined();
  });

  it('the finished Replay is saved as a note on the Moment, and no lesson is kept', async () => {
    const s = await lessons(false);
    const writesBefore = mock.writes;
    const t = setup([lift(prep({ returnedAtIso: '2026-11-18T13:00:00Z' }))]);
    await saveReplay(t.owners, 'm', { replay: 'not_really' });
    await saveReplay(t.owners, 'm', { replayObstacle: 'late' });
    const noted = t.stored()[0]!;
    expect(noted.preparation).toMatchObject({ replay: 'not_really', replayObstacle: 'late', returnedAtIso: '2026-11-18T13:00:00Z' });

    // What the screen shows for it: notes only, and no way to write a rule.
    const items = replayItems({ moment: noted, editing: null, returnLabel: 'Enjoy the rest of your day.', learningOn: s.getMomentLessonsState().learningOn, clock: () => '6:30 AM' });
    expect(items.flatMap((i) => (i.kind === 'ai' ? [i.text] : []))).toContain(REPLAY_LINES.learningOff);
    expect(items.flatMap((i) => (i.kind === 'actions' ? i.actions.map((a) => a.id) : []))).not.toContain('replay_rule');

    // Even if a rule reached the lessons service, it keeps nothing and writes nothing.
    for (const text of ['Eat first.', 'Leave earlier.', 'Eat first.']) {
      const result = s.approveLessonFromReplay(rule(text));
      expect(result).toBe('off');
      expect(lessonSaveOutcome(result)).toEqual({ close: true, error: '' });
    }
    await vi.advanceTimersByTimeAsync(0);
    expect(s.getMomentLessonsState().lessons).toEqual([]);
    expect(s.lessonForMoment(s.getMomentLessonsState().lessons, 'm')).toBeUndefined();
    expect(mock.writes).toBe(writesBefore);
    expect(JSON.parse(mock.disk ?? '{}')).toMatchObject({ learningOn: false, lessons: [] });
  });

  it('the control: with learning on the same rule is kept, so the test above is not passing by accident', async () => {
    const s = await lessons(true);
    expect(s.approveLessonFromReplay(rule('Eat first.'))).toBe('saved');
    expect(s.getMomentLessonsState().lessons).toHaveLength(1);
  });

  it('turning learning off afterwards stops any new lesson and silently adds none', async () => {
    const s = await lessons(true);
    s.setLearningOn(false);
    expect(s.approveLessonFromReplay(rule('Eat first.'))).toBe('off');
    expect(s.getMomentLessonsState().lessons).toEqual([]);
  });
});
