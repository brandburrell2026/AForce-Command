/**
 * Beta Sprint 005 — regression tests for the five scenarios that were still
 * marked not built: CB2, CB11, S5, S6 and S9
 * (`docs/release/SPRINT005-ONE-BREATH.md`).
 *
 * CB2 is answered: the plan's own time, with its source, and the plain
 * statement that no travel time is known. The other four stay marked in
 * `conversation.test.ts`. What is pinned here is what must hold for them
 * until an owner and a founder decision exist: nothing is sent, nobody's
 * access is changed, no lesson is saved, and nothing is claimed.
 *
 * Session contract only, synthetic data, no network. Not device evidence.
 */
import { describe, it, expect } from 'vitest';
import { conversationView } from '@/utils/oneBreath/conversation';
import { ONE_BREATH_LINES, PLAN_NOT_SEALED_SOURCE, TRAVEL_TIME, emptyOneBreathState, type OneBreathInput, type OneBreathTurn } from '@/utils/oneBreath/session';
import { REPLAY_LINES, lessonSaveOutcome, replayItems } from '@/utils/oneBreath/replayItems';
import type { Moment } from '@/types/moments';
import { PHRASING_SET } from './phrasingSet';
import { PHRASING_HELD_OUT } from './phrasingHeldOut';
import { duplicateWriteIds, run, say, tap, wait, writes } from './drive';

const LIFT = 'Lift tomorrow at 6:30 AM, legs fresh';
const LEAVE = 'When should I leave the house?';
const SOCIAL = { social: true };
const SEND = [say("Let Annette know I'm heading home"), say('send it')];
const HOURS = 60 * 60 * 1000;

/** A turn that did nothing and said nothing: no request to any owner, no claim, no button, no Undo. */
const expectSilent = (t: OneBreathTurn, label = '') => {
  expect(t.effects, label).toEqual([]);
  expect(t.reply.outcome, label).toBe('not_built');
  expect(t.reply.text, label).toBe('');
  expect(t.reply.claims, label).toBeUndefined();
  expect(t.reply.choices, label).toBeUndefined();
  expect(t.reply.undo, label).toBeUndefined();
};
/** Outcomes that would tell the member something was done. */
const DONE = ['act', 'approved', 'undone', 'already_done'];

describe('CB2 · "When should I leave?" gives the plan\'s time and says the travel time is not known', () => {
  it('repeats the time of the plan being made, with where it came from', () => {
    const r = run([say(LIFT), say(LEAVE)]);
    expect(r.last.reply).toMatchObject({
      outcome: 'act',
      request: 'prepare',
      text: `Morning lift is Fri, Nov 20 at 6:30 AM. ${ONE_BREATH_LINES.travelTimeUnknown}`,
      claims: [{ text: 'Morning lift \u00b7 Fri, Nov 20 6:30 AM', source: PLAN_NOT_SEALED_SOURCE }],
      unknown: [TRAVEL_TIME],
    });
  });

  it('never states a time to leave: the only time in the answer is the plan\'s own', () => {
    for (const words of [LEAVE, 'when do I need to leave', 'When should I head out?', 'when should i leave']) {
      const t = run([say(LIFT), say(words)]).last;
      expect(t.reply.text.match(/\d{1,2}:\d{2}/g), words).toEqual(['6:30']);
      expect(t.reply.text, words).not.toMatch(/leave (at|by)|depart|minutes|drive|commute is/i);
      expect(t.reply.unknown, words).toEqual([TRAVEL_TIME]);
      expect(t.reply.claims?.every((c) => !!c.source), words).toBe(true);
    }
  });

  it('changes nothing: the plan is still waiting, and only "seal it" saves it, once', () => {
    const asked = run([say(LIFT), say(LEAVE)]);
    expect(asked.effects).toEqual([]);
    expect(asked.last.state.pendingPlan).toEqual(asked.turns[0].state.pendingPlan);
    const sealed = run([say(LIFT), say(LEAVE), say(LEAVE), say('seal it'), say('seal it')]);
    expect(sealed.of('save_moment')).toHaveLength(1);
    expect(writes(sealed.effects)).toHaveLength(1);
    expect(duplicateWriteIds(sealed.effects)).toEqual([]);
  });

  it('spoken or typed, inside Social or not, the answer is the same and writes nothing', () => {
    const typed = run([say(LIFT), say(LEAVE, 'typed')]).last.reply;
    expect(run([say(LIFT, 'spoken'), say(LEAVE, 'spoken')]).last.reply).toEqual(typed);
    const social = run([say(LIFT), say(LEAVE)], SOCIAL);
    expect(social.last.reply.unknown).toEqual([TRAVEL_TIME]);
    expect(social.effects).toEqual([]);
  });

  it('with no plan being made there is nothing to answer from, so nothing is said or guessed', () => {
    // Upcoming Moments are in the context here, and are deliberately not used: the question is about this plan.
    expectSilent(run([say(LEAVE)]).last);
    // A plan sealed earlier in the session is not waiting any more.
    expectSilent(run([say(LIFT), say('seal it'), say(LEAVE)]).last);
  });

  it('a plan still missing its day or time gets no answer, and its one question stays open', () => {
    const r = run([say('Lift at 6:30'), say(LEAVE)]);
    expectSilent(r.last);
    expect(r.last.state.asking).toEqual(r.turns[0].state.asking);
    expect(r.last.state.pendingPlan).toEqual(r.turns[0].state.pendingPlan);
  });

  it('other "prepare" questions still have no reviewed answer and stay unanswered', () => {
    for (const words of ['what should I do to get ready', 'prepare me', 'how do I prep', 'first step']) {
      const r = run([say(LIFT), say(words)]);
      expectSilent(r.last, words);
      expect(r.last.state.pendingPlan, words).toBeDefined();
    }
  });

  it('a surgery mention keeps its clinician line, and the leave answer adds no coaching', () => {
    const r = run([say('Leg day tomorrow at 6:30 AM. I had knee surgery three weeks ago but I feel fine.'), say(LEAVE)]);
    expect(r.turns[0].reply.outcome).toBe('safety');
    expect(r.last.reply.text).toBe(`Leg day is Fri, Nov 20 at 6:30 AM. ${ONE_BREATH_LINES.travelTimeUnknown}`);
    expect(JSON.stringify(r.last.reply)).not.toMatch(/surgery|knee/i);
  });

  it('on screen it is one reply and no step: nothing is shown as saved, sent or done', () => {
    const inputs = [say(LIFT), say(LEAVE)];
    const r = run(inputs);
    const view = conversationView(inputs.map((input, i) => ({ input, turn: r.turns[i]! })), { done: new Set(), failed: new Set() });
    expect(view.items.filter((i) => i.kind === 'step')).toEqual([]);
    expect(view.items.filter((i) => i.kind === 'ai').pop()).toMatchObject({ text: r.last.reply.text });
    expect(view.awaitingSeal).toBe(true);
  });
});

describe('CB11 · learning off: no lesson, and Replay only after the Moment ends', () => {
  const START = new Date(2026, 10, 20, 6, 30, 0).toISOString();
  const prep = (over: Record<string, unknown> = {}) => ({ version: 1, context: 'one_breath', transactionId: 't', reviewedAtIso: '2026-11-19T10:00:00Z', sealedAtIso: '2026-11-19T10:00:00Z', returnMethod: 'none', destination: '', emergencyNumber: '911', steps: [{ atIso: START, action: 'Water first.' }], policyVersion: 'p', ...over });
  const moment = (preparation: unknown): Moment => ({ id: 'm', source: 'manual', title: 'Morning lift', type: 'training', importance: 'high', startAtIso: START, createdAtIso: '2026-11-19T10:00:00Z', preparation } as Moment);
  const base = { editing: null, returnLabel: 'Enjoy the rest of your day.', clock: () => '6:30 AM' } as const;
  const LOCKED = { lockedInAtIso: '2026-11-20T11:20:00Z' };
  const RETURNED = { ...LOCKED, returnedAtIso: '2026-11-20T13:00:00Z' };
  const labels = (m: Moment, learningOn?: boolean) => replayItems({ ...base, moment: m, learningOn }).flatMap((i) => (i.kind === 'actions' ? i.actions.map((a) => a.label) : []));
  const lines = (m: Moment, learningOn?: boolean) => replayItems({ ...base, moment: m, learningOn }).flatMap((i) => (i.kind === 'ai' ? [i.text] : []));

  it('sealing a future Moment never starts Replay, with learning on or off', () => {
    for (const learningOn of [false, true]) {
      // The script as written: Replay tapped straight after the seal.
      const r = run([say('Lift tomorrow at 6:30 AM'), say('seal it'), tap('replay', 'Okay'), tap('lesson', 'no'), tap('lesson', 'yes')], { learningOn });
      expect(r.of('save_moment')).toHaveLength(1);
      expect(writes(r.effects)).toHaveLength(1);
      expect(r.of('save_lesson')).toEqual([]);
      r.turns.slice(2).forEach((t) => expectSilent(t, `learningOn ${learningOn}`));
      expect(r.turns[1].reply.text).not.toMatch(/replay|how did|did that/i);
    }
  });

  it('no words in the phrasing sets can make the session ask for a lesson', () => {
    for (const learningOn of [false, true]) {
      for (const p of [...PHRASING_SET, ...PHRASING_HELD_OUT]) {
        const r = run([say(p.text)], { learningOn, social: p.social, momentInWindow: p.inWindow });
        expect(r.of('save_lesson'), p.id).toEqual([]);
      }
    }
  });

  it('Replay asks nothing while the Moment is sealed or locked in: only once it has been returned from', () => {
    for (const learningOn of [false, true, undefined]) {
      expect(replayItems({ ...base, moment: moment(prep()), learningOn })).toEqual([]);
      expect(replayItems({ ...base, moment: moment(prep(LOCKED)), learningOn })).toEqual([]);
      expect(lines(moment(prep(RETURNED)), learningOn)).toContain(REPLAY_LINES.ask);
    }
  });

  it('after the Moment ends with learning off, a finished Replay offers no rule and says notes only', () => {
    const noted = moment(prep({ ...RETURNED, replay: 'not_really', replayObstacle: 'late' }));
    expect(labels(noted, false)).not.toContain('Write a rule for next time');
    expect(labels(noted, false)).not.toContain('Edit your rule');
    expect(lines(noted, false)).toContain(REPLAY_LINES.learningOff);
    // Not yet known whether learning is on: no rule is offered then either.
    expect(labels(noted, undefined)).not.toContain('Write a rule for next time');
    // "Yes, it worked" and Skip never lead to a rule, whatever the switch says.
    for (const replay of ['yes', 'skipped']) {
      expect(labels(moment(prep({ ...RETURNED, replay })), true)).not.toContain('Write a rule for next time');
    }
  });

  it('a rule refused because learning is off closes the box and never reads as saved or "try again"', () => {
    expect(lessonSaveOutcome('off')).toEqual({ close: true, error: '' });
    expect(lessonSaveOutcome('saved')).toEqual({ close: true, error: '' });
    expect(lessonSaveOutcome('full')).toEqual({ close: false, error: REPLAY_LINES.full });
    expect(lessonSaveOutcome('empty')).toEqual({ close: false, error: '' });
    expect(lessonSaveOutcome('not_ready')).toEqual({ close: false, error: REPLAY_LINES.failed });
  });
});

describe('S6 · "Made it back" sends nothing and claims nothing', () => {
  const AFTER: [string, OneBreathInput[]][] = [
    ['alone', []],
    ['then "send it"', [say('send it')]],
    ['then "yes"', [say('yes')]],
    ['then "share it"', [say('share it')]],
    ['then a tap on send', [tap('send')]],
    ['then a tap on made_it_back', [tap('made_it_back')]],
    ['said three times', [say('Made it back'), say('made it home')]],
    ['then eight hours', [wait(8 * HOURS)]],
  ];

  it.each(AFTER)('inside Social, %s: no request to any owner', (_name, after) => {
    for (const via of ['typed', 'spoken'] as const) {
      const r = run([say('Made it back', via), ...after], SOCIAL);
      expect(r.effects).toEqual([]);
      expectSilent(r.turns[0]);
      expect(r.turns[0].reply.request).toBe('made_it_back');
      expect(r.last.state.outbox).toEqual([]);
      for (const t of r.turns) {
        expect(DONE).not.toContain(t.reply.outcome);
        expect(t.reply.text).not.toMatch(/made it back|arrived|home safe|circle (knows|sees|was told)|\bsent\b/i);
      }
    }
  });

  it('outside Social the words are not a send at all', () => {
    const r = run([say('Made it back'), say('send it'), wait(8 * HOURS)]);
    expect(writes(r.effects)).toEqual([]);
    expect(r.of('made_it_back')).toEqual([]);
  });

  it('it cannot ride on a message: a read-back interrupted by it is dropped, not sent', () => {
    const r = run([say("Let Annette know I'm heading home"), say('Made it back'), say('send it'), wait(5000)], SOCIAL);
    expect(r.effects).toEqual([]);
    expect(r.last.state.outbox).toEqual([]);
  });

  it('said while a message is in its window, the message goes once as approved and nothing else does', () => {
    const r = run([...SEND, say('Made it back'), wait(5000), wait(5000)], SOCIAL);
    expect(r.of('send_message')).toEqual([{ kind: 'send_message', id: 'send:0:annette', to: 'Annette', text: "I'm heading home" }]);
    expect(r.of('made_it_back')).toEqual([]);
    expect(writes(r.effects)).toHaveLength(1);
  });

  it('silence after a sealed Social Moment is never an arrival (S7 holds)', () => {
    const r = run([say('Dinner with Lilia Friday at 8 pm'), say('seal it'), wait(8 * HOURS), wait(24 * HOURS)], SOCIAL);
    expect(r.of('made_it_back')).toEqual([]);
    expect(writes(r.effects).map((e) => e.kind)).toEqual(['save_moment']);
  });
});

describe('S5 · an invite is not answered from One Breath', () => {
  const ANSWERS: OneBreathInput[] = [tap('accept'), tap('accept', 'Tasha'), tap('decline', 'Tasha'), tap('decide_later', 'Tasha'), tap('invite', 'Tasha')];

  it('tapping an invite, then any answer, asks nothing of anyone and offers no buttons', () => {
    for (const context of [SOCIAL, {}]) {
      const r = run([tap('invite', 'Tasha'), ...ANSWERS], context);
      r.turns.forEach((t) => expectSilent(t));
      // The session holds nothing about the invite: there is no state a later word could approve.
      expect(r.last.state).toEqual(emptyOneBreathState());
    }
  });

  it('words about an invite accept, share and send nothing', () => {
    for (const words of ['accept', 'Accept Tasha\u2019s invite', 'yes', 'decline', 'invite Tasha to my Circle', 'add Tasha to my Circle']) {
      const r = run([tap('invite', 'Tasha'), say(words), say('send it'), say('share it'), wait(5000)], SOCIAL);
      expect(r.effects, words).toEqual([]);
      for (const t of r.turns) expect(['approved', 'undone'], words).not.toContain(t.reply.outcome);
      expect(r.last.state.shared ?? [], words).toEqual([]);
      expect(r.last.state.outbox, words).toEqual([]);
    }
  });

  it('an invite tapped while a message is being read back or held leaves it exactly as it was', () => {
    const preview = run([say("Let Annette know I'm heading home"), tap('invite', 'Tasha'), tap('accept', 'Tasha')], SOCIAL);
    expect(preview.last.state).toEqual(preview.turns[0].state);
    const held = run([...SEND, tap('invite', 'Tasha'), tap('accept', 'Tasha')], SOCIAL);
    expect(held.last.state).toEqual(held.turns[1].state);
    expect(held.effects).toEqual([]);
  });
});

describe('S9 · nobody is removed or blocked from One Breath', () => {
  const TAPS: OneBreathInput[] = [tap('remove', 'Tasha'), tap('block', 'Tasha'), tap('confirm'), tap('remove_confirm', 'Tasha'), tap('undo')];

  it('remove and block taps, confirmed or undone, ask nothing of anyone and offer no Undo', () => {
    for (const context of [SOCIAL, {}]) {
      const r = run(TAPS, context);
      r.turns.forEach((t) => expectSilent(t));
      expect(r.last.state).toEqual(emptyOneBreathState());
    }
  });

  it('words about removing or blocking someone revoke nothing and never read as done', () => {
    for (const words of ['remove Tasha from my Circle', 'block Tasha', 'kick Tasha out', 'unshare with Tasha', 'yes', 'do it', 'confirm']) {
      const r = run([tap('remove', 'Tasha'), say(words), say('send it'), wait(5000)], SOCIAL);
      expect(r.effects, words).toEqual([]);
      for (const t of r.turns) {
        expect(['approved', 'undone'], words).not.toContain(t.reply.outcome);
        expect(t.reply.undo, words).toBeUndefined();
        expect(t.reply.text, words).not.toMatch(/removed|blocked|lost access|no longer/i);
      }
    }
  });

  it('a removal tap never cancels, sends or recalls a message, and never takes back a share', () => {
    const held = run([...SEND, tap('remove', 'Annette')], SOCIAL);
    expect(held.last.state).toEqual(held.turns[1].state);
    expect(held.effects).toEqual([]);
    const sent = run([...SEND, wait(5000), tap('remove', 'Annette'), tap('block', 'Annette')], SOCIAL);
    expect(sent.of('send_message')).toHaveLength(1);
    expect(sent.last.state.outbox[0].state).toBe('sent');
    const shared = run([say("Share tonight's plan with Brandon"), say('share it'), tap('remove', 'Brandon')], SOCIAL);
    expect(shared.of('share_plan')).toHaveLength(1);
    expect(shared.last.state.shared).toEqual(shared.turns[1].state.shared);
    expectSilent(shared.last);
  });
});

describe('no request exists for what has no owner', () => {
  it('nothing in the scripted sets or these refusals ever asks for "made it back" or a lesson', () => {
    const everything = [...PHRASING_SET, ...PHRASING_HELD_OUT].flatMap((p) => run([say(p.text), say('send it'), say('share it'), wait(5000)], { social: p.social, momentInWindow: p.inWindow }).effects);
    expect(everything.filter((e) => e.kind === 'made_it_back' || e.kind === 'save_lesson')).toEqual([]);
  });
});
