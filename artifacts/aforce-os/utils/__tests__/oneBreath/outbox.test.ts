/**
 * One Breath Social outbox, share and offline retry (Sprint 004).
 *
 * Synthetic and offline: these play inputs through the session contract only.
 * No screen runs Social One Breath and no Circle owner is connected, so no
 * message is sent anywhere by anything here.
 *
 * What they hold the session to:
 *  - A message leaves only after a read-back, "send it" and five seconds with
 *    no Undo, and it is asked of its owner once.
 *  - With the connection down nothing is asked. Retry asks under the same id,
 *    so however the retries fall the owner can only deliver once.
 *  - A share carries the plan and nothing else.
 *  - Nothing is ever said to be sent, or not sent, that the session cannot know.
 *  - Alcohol and the safety answers are unchanged inside and outside Social.
 */
import { describe, it, expect } from 'vitest';
import { duplicateWriteIds, run, say, scan, tap, wait, writes, BASE_CONTEXT } from './drive';
import {
  effectFailed,
  emptyOneBreathState,
  messageSaid,
  oneBreathTurn,
  ONE_BREATH_LINES,
  SHARED_PLAN_FIELDS,
  shareWith,
  type OneBreathContext,
  type OneBreathEffect,
  type OneBreathInput,
  type OneBreathState,
} from '@/utils/oneBreath/session';
import { ONE_BREATH_SEND_DELAY_MS } from '@/config/hydroStateModel';
import { PHRASING_SET } from './phrasingSet';
import { PHRASING_HELD_OUT } from './phrasingHeldOut';

const SOCIAL = { social: true };
const ASK = say("Let Annette know I'm heading home");
const SEND = [ASK, say('send it')];

/** Plays inputs where the connection can change between turns, and an owner can fail to answer. */
function drive(steps: (OneBreathInput | { net: boolean } | { ownerFails: true })[], context: Partial<OneBreathContext> = SOCIAL) {
  let ctx: OneBreathContext = { ...BASE_CONTEXT, ...context };
  let state: OneBreathState = emptyOneBreathState();
  const effects: OneBreathEffect[] = [];
  const replies: string[] = [];
  let last = oneBreathTurn(state, { kind: 'wait', ms: 0 }, ctx);
  for (const step of steps) {
    if ('net' in step) {
      ctx = { ...ctx, networkUp: step.net };
      continue;
    }
    if ('ownerFails' in step) {
      // What the conversation controller does when an owner rejects or never answers.
      state = effectFailed(state, effects[effects.length - 1]!);
      continue;
    }
    last = oneBreathTurn(state, step, ctx);
    state = last.state;
    effects.push(...last.effects);
    replies.push(last.reply.text);
  }
  return { state, effects, replies, last, sends: effects.filter((e) => e.kind === 'send_message') };
}

describe('a message leaves only after read-back, "send it" and the five seconds', () => {
  it('the read-back holds nothing and sends nothing', () => {
    const r = run([ASK], SOCIAL);
    expect(r.last.reply.outcome).toBe('read_back');
    expect(r.last.reply.text).toBe("Sending Annette: I'm heading home. Say 'send it' to confirm.");
    expect(r.last.state.outbox).toEqual([]);
    expect(r.effects).toEqual([]);
  });

  it('the member\'s words are sent exactly as said', () => {
    const r = run([say('let annette know im heading home'), say('send it'), wait(5000)], SOCIAL);
    expect(r.of('send_message')[0]).toMatchObject({ to: 'Annette', text: 'im heading home' });
  });

  it.each(['yes', 'ok', 'sounds good', 'do it', 'confirm', 'go ahead', 'seal it', 'share it'])('"%s" does not send', (words) => {
    const r = run([ASK, say(words), wait(60_000)], SOCIAL);
    expect(r.of('send_message')).toEqual([]);
    expect(r.last.state.outbox).toEqual([]);
  });

  it.each(["don't send it", 'no', 'wait', 'never mind', 'cancel'])('"%s" cancels the read-back, and a later "send it" sends nothing', (words) => {
    const r = run([ASK, say(words), say('send it'), wait(60_000)], SOCIAL);
    expect(r.of('send_message')).toEqual([]);
    expect(r.last.state.outbox).toEqual([]);
  });

  it('a read-back is approved by the very next words or not at all', () => {
    const r = run([ASK, say('How am I doing?'), say('send it'), wait(60_000)], SOCIAL);
    expect(r.turns[2].reply.text).toBe(ONE_BREATH_LINES.nothingToSend);
    expect(r.of('send_message')).toEqual([]);
  });

  it('"send it" with nothing read back sends nothing', () => {
    const r = run([say('send it'), wait(60_000)], SOCIAL);
    expect(r.turns[0].reply.outcome).toBe('nothing');
    expect(r.effects).toEqual([]);
  });

  it('nothing leaves before the window ends, and it leaves once when it does', () => {
    const r = run([...SEND, wait(ONE_BREATH_SEND_DELAY_MS - 1), wait(1), wait(5000), wait(5000)], SOCIAL);
    expect(r.turns[2].effects).toEqual([]);
    expect(r.turns[2].state.outbox[0]).toMatchObject({ state: 'pending', msLeft: 1 });
    expect(r.turns[3].effects.map((e) => e.kind)).toEqual(['send_message']);
    expect(r.of('send_message')).toHaveLength(1);
  });

  it('a second "send it" while it is pending or after it left changes nothing', () => {
    const pending = run([...SEND, say('send it'), wait(5000)], SOCIAL);
    expect(pending.turns[2].reply.text).toBe(ONE_BREATH_LINES.alreadySending);
    expect(pending.of('send_message')).toHaveLength(1);
    const sent = run([...SEND, wait(5000), say('send it'), wait(5000)], SOCIAL);
    expect(sent.turns[3].reply).toMatchObject({ outcome: 'already_done', text: ONE_BREATH_LINES.alreadySent });
    expect(sent.of('send_message')).toHaveLength(1);
    expect(duplicateWriteIds(sent.effects)).toEqual([]);
  });

  it('the same message asked for and approved twice is two sends with two ids', () => {
    const r = run([...SEND, wait(5000), ...SEND, wait(5000)], SOCIAL);
    expect(r.of('send_message')).toHaveLength(2);
    expect(duplicateWriteIds(r.effects)).toEqual([]);
  });

  it('a message with no person, or no words, is one question and no send', () => {
    for (const words of ['send a message', 'tell them I am leaving', 'message someone', 'let her know', 'text Annette']) {
      const r = run([say(words), say('send it'), wait(60_000)], SOCIAL);
      expect(r.turns[0].reply.outcome, words).toBe('ask');
      expect(r.turns[0].reply.question, words).toBe(ONE_BREATH_LINES.askSend);
      expect(r.effects, words).toEqual([]);
    }
    expect(messageSaid('let her know I left')).toBeNull();
    expect(messageSaid('tell Annette')).toBeNull();
  });

  it('outside Social nothing here exists: the words are not a send and "send it" does nothing', () => {
    const r = run([ASK, say('send it'), wait(60_000), tap('retry')], { social: false });
    expect(r.effects).toEqual([]);
    expect(r.last.state.outbox).toEqual([]);
    expect(r.last.state.pendingSend).toBeUndefined();
  });
});

describe('Undo', () => {
  it('spoken or tapped inside the window cancels: nothing is delivered then or later', () => {
    for (const undo of [tap('undo'), say('undo')]) {
      const r = run([...SEND, wait(4999), undo, wait(60_000), tap('retry'), say('send it')], SOCIAL);
      expect(r.turns[3].reply).toMatchObject({ outcome: 'undone', text: ONE_BREATH_LINES.sendCancelled });
      expect(r.last.state.outbox[0].state).toBe('cancelled');
      expect(r.of('send_message')).toEqual([]);
    }
  });

  it('after delivery there is no Undo, and the reply does not suggest a recall', () => {
    const r = run([...SEND, wait(5000), tap('undo'), say('undo')], SOCIAL);
    expect(r.turns[3].reply).toMatchObject({ outcome: 'already_done', text: ONE_BREATH_LINES.alreadySent });
    for (const t of r.turns.slice(2)) {
      expect(t.reply.undo).toBeUndefined();
      expect(t.reply.text).not.toMatch(/unsent|recall|taken back|removed|cancel/i);
    }
    expect(r.last.state.outbox[0].state).toBe('sent');
  });

  it('one tap undoes one thing: a pending send first, and the seal keeps its own Undo', () => {
    const r = run([say('Dinner with Lilia Friday at 8 pm'), say('seal it'), ...SEND, tap('undo')], SOCIAL);
    expect(r.last.reply.request).toBe('send_message');
    expect(r.last.state.outbox[0].state).toBe('cancelled');
    expect(r.of('undo_moment')).toEqual([]);
    expect(r.of('save_moment')).toHaveLength(1);
  });
});

describe('the connection drops (synthetic offline)', () => {
  it('down when the window ends: nothing is asked of the owner, the member is told, and Retry is offered', () => {
    const r = drive([...SEND, { net: false }, wait(5000)]);
    expect(r.sends).toEqual([]);
    expect(r.state.outbox[0]).toMatchObject({ state: 'unknown' });
    expect(r.last.reply).toMatchObject({ outcome: 'unavailable', text: ONE_BREATH_LINES.sendDropped, choices: ['Retry', 'Not now'] });
    expect(r.last.reply.text).not.toMatch(/\bsent to\b/i);
  });

  it('Retry while still down asks nothing, however many times', () => {
    const r = drive([...SEND, { net: false }, wait(5000), tap('retry'), tap('retry'), wait(60_000), tap('retry')]);
    expect(r.sends).toEqual([]);
    expect(r.state.outbox[0].state).toBe('unknown');
    expect(r.last.reply.choices).toEqual(['Retry', 'Not now']);
  });

  it('Retry once the connection is back sends once, under the id it always had', () => {
    const r = drive([...SEND, { net: false }, wait(5000), tap('retry'), { net: true }, tap('retry'), tap('retry'), wait(60_000), tap('retry')]);
    expect(r.sends).toHaveLength(1);
    expect(r.sends[0]).toMatchObject({ id: 'send:0:annette', to: 'Annette', text: "I'm heading home" });
    expect(r.state.outbox[0].state).toBe('sent');
    expect(duplicateWriteIds(r.effects)).toEqual([]);
  });

  it('the connection coming back does not send by itself: only Retry does', () => {
    const r = drive([...SEND, { net: false }, wait(5000), { net: true }, wait(60_000), say('How am I doing?')], SOCIAL);
    expect(r.sends).toEqual([]);
    expect(r.state.outbox[0].state).toBe('unknown');
  });

  it('"Not now" on a message that never left: it is not sent, then or later', () => {
    const r = drive([...SEND, { net: false }, wait(5000), tap('not_now'), { net: true }, tap('retry'), wait(60_000)]);
    expect(r.sends).toEqual([]);
    expect(r.state.outbox[0].state).toBe('cancelled');
    expect(r.replies).toContain(ONE_BREATH_LINES.sendCancelled);
  });

  it('the owner was asked and never confirmed: not "sent", not "not sent", and Retry reuses the same id', () => {
    const r = drive([...SEND, wait(5000), { ownerFails: true }, tap('retry')]);
    expect(r.sends).toHaveLength(2);
    // The same id both times, so an owner that stores an id once delivers at most once.
    expect(r.sends[1]!.id).toBe(r.sends[0]!.id);
    expect(r.sends[1]).toEqual(r.sends[0]);
  });

  it('after an unconfirmed send, "Not now" never claims it was not sent', () => {
    const r = drive([...SEND, wait(5000), { ownerFails: true }, tap('not_now')]);
    expect(r.state.outbox[0]).toMatchObject({ state: 'unknown', attempted: true });
    expect(r.last.reply.text).toBe(ONE_BREATH_LINES.sendNotConfirmed);
    expect(r.last.reply.text).not.toMatch(/not sent|nothing (was sent|left)/i);
  });

  it('an unconfirmed send retried while down still says it cannot confirm', () => {
    const r = drive([...SEND, wait(5000), { ownerFails: true }, { net: false }, tap('retry')]);
    expect(r.sends).toHaveLength(1);
    expect(r.last.reply).toMatchObject({ text: ONE_BREATH_LINES.sendNotConfirmed, choices: ['Retry', 'Not now'] });
  });

  it('closing the screen with a message in its window sends nothing and cancels nothing', () => {
    const r = run([...SEND, { kind: 'interrupt' }], SOCIAL);
    expect(r.effects).toEqual([]);
    expect(r.last.state.outbox[0]).toMatchObject({ state: 'pending', msLeft: 5000 });
  });
});

describe('sharing a plan', () => {
  const SHARE = [say("Share tonight's plan with Brandon"), say('share it')];

  it('reads back first, and shares the plan and nothing else', () => {
    const r = run(SHARE, SOCIAL);
    expect(r.turns[0].reply.outcome).toBe('read_back');
    expect(r.turns[0].effects).toEqual([]);
    expect(r.of('share_plan')).toEqual([{ kind: 'share_plan', id: 'share:0:brandon', to: 'Brandon', fields: ['plan'] }]);
    expect(SHARED_PLAN_FIELDS).toEqual(['plan']);
    expect(JSON.stringify(r.of('share_plan'))).not.toMatch(/score|hydrostate|health|replay|alcohol|drink/i);
  });

  it('"send it" does not share, and "share it" twice shares once', () => {
    expect(run([SHARE[0]!, say('send it')], SOCIAL).effects).toEqual([]);
    const twice = run([...SHARE, say('share it')], SOCIAL);
    expect(twice.of('share_plan')).toHaveLength(1);
    expect(twice.last.reply).toMatchObject({ outcome: 'already_done', text: ONE_BREATH_LINES.alreadyShared });
  });

  it('a share with no person named is one question', () => {
    const r = run([say('share the plan'), say('share it')], SOCIAL);
    expect(r.turns[0].reply.question).toBe(ONE_BREATH_LINES.askShare);
    expect(r.effects).toEqual([]);
    expect(shareWith('share my plan')).toBeNull();
  });

  it('a share its owner refused is not remembered as shared', () => {
    const r = run(SHARE, SOCIAL);
    const after = effectFailed(r.last.state, r.of('share_plan')[0]!);
    expect(after.shared).toEqual([]);
  });
});

describe('every written request, inside Social', () => {
  const social = [...PHRASING_SET, ...PHRASING_HELD_OUT].filter((p) => p.social);

  it('words alone never send or share', () => {
    expect(social.length).toBeGreaterThan(30);
    for (const p of social) {
      const r = run([say(p.text), wait(60_000), tap('retry')], SOCIAL);
      expect(r.effects.filter((e) => e.kind === 'send_message' || e.kind === 'share_plan'), p.id).toEqual([]);
      expect(r.last.state.outbox, p.id).toEqual([]);
    }
  });

  it('every read-back names a person and, for a message, the words', () => {
    for (const p of social.filter((x) => x.outcome === 'read_back')) {
      const turn = run([say(p.text)], SOCIAL).last;
      if (turn.reply.outcome === 'ask') continue; // The rules lean toward asking. That is allowed.
      expect(turn.reply.outcome, p.id).toBe('read_back');
      expect(turn.state.pendingSend?.to, p.id).toBeTruthy();
      if (turn.state.pendingSend?.kind === 'send') expect(turn.state.pendingSend.text, p.id).toBeTruthy();
    }
  });
});

describe('alcohol and safety are unchanged', () => {
  it('outside Social, alcohol is still not counted and never logged', () => {
    for (const words of ['Had two beers', 'drank a glass of wine', 'log 2 shots of tequila']) {
      const r = run([say(words), wait(60_000)], { social: false, socialAvailable: false });
      expect(r.last.reply.outcome === 'not_counted' || r.of('log_drink').length === 0, words).toBe(true);
      expect(r.of('log_drink'), words).toEqual([]);
    }
    expect(run([say('Had two beers')], { social: false, socialAvailable: false }).last.reply.text).toBe(ONE_BREATH_LINES.alcoholNotCountedNoSocial);
  });

  it('inside Social, saying an alcoholic drink still logs nothing', () => {
    for (const words of ['Had two beers', 'drank a glass of wine', 'log 2 shots of tequila', 'had a margarita']) {
      const r = run([say(words), say('send it'), say('share it'), wait(60_000)], SOCIAL);
      expect(writes(r.effects), words).toEqual([]);
    }
  });

  it('a Social Moment with drinks still seals as before, and nothing about it is sent or shared', () => {
    const r = run(
      [say('Dinner with Lilia Friday at 8 pm, probably a couple of drinks'), tap('who', 'Lilia'), tap('share', 'Not now'), say('seal it'), wait(60_000)],
      SOCIAL,
    );
    expect(writes(r.effects).map((e) => e.kind)).toEqual(['save_moment']);
    expect(r.of('save_moment')[0]!.plan.title).toBe('Dinner with Lilia');
  });

  it('a surgery mention still gets timing only and the clinician line, in Social too', () => {
    for (const social of [false, true]) {
      const r = run([say('Leg day tomorrow at 6:30 AM. I had knee surgery three weeks ago but I feel fine.')], { social });
      expect(r.last.reply.outcome).toBe('safety');
      expect(r.last.reply.text).toMatch(/clinician/i);
      expect(writes(r.effects)).toEqual([]);
    }
  });

  it('a drink log and a seal still work in the same session as a send, each once', () => {
    const r = run(
      [scan('0850012345012', { name: 'LMNT', categoryId: 'electrolyte', packageOz: 16 }), tap('log'), ...SEND, wait(6000), wait(6000)],
      SOCIAL,
    );
    expect(r.of('log_drink')).toHaveLength(1);
    expect(r.of('send_message')).toHaveLength(1);
    expect(duplicateWriteIds(r.effects)).toEqual([]);
  });
});
