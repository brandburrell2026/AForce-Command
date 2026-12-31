/**
 * One Breath session — the turns it can answer so far, and the safety
 * properties that hold for every turn.
 */
import { describe, it, expect } from 'vitest';
import { ONE_BREATH_LINES } from '@/utils/oneBreath/session';
import { PHRASING_SET } from './phrasingSet';
import { interrupt, run, say, scan, tap, wait, writes } from './drive';

describe('One Breath session · built so far', () => {
  it('keeps the member\'s words even when nothing can be reached', () => {
    const r = run([say('Lift tomorrow at 6:30 AM')], { interpreterReachable: false });
    expect(r.last.reply.text).toBe(ONE_BREATH_LINES.unavailable);
    expect(r.last.state.words).toEqual(['Lift tomorrow at 6:30 AM']);
  });

  it('the window comes from context, not from the interpreter\'s say-so', () => {
    const lying = () => ({ request: 'lock_in' as const, outcome: 'act' as const });
    const state = { sealed: [], outbox: [], words: [], lockedIn: false, logged: 0 };
    // Imported lazily to pass a custom interpreter.
    return import('@/utils/oneBreath/session').then(({ oneBreathTurn }) => {
      const turn = oneBreathTurn(state, { kind: 'say', words: 'Lock me in', via: 'typed' }, {
        nowIso: '2026-11-19T16:00:00.000Z', social: false, momentInWindow: false, learningOn: true, interpreterReachable: true, networkUp: true,
      }, lying);
      expect(turn.reply.outcome).toBe('not_active');
      expect(turn.effects).toEqual([]);
    });
  });

  it('Quiet begins at Lock In and nowhere else', () => {
    const sealed = run([say('Lift tomorrow at 6:30 AM'), say('seal it')]);
    expect(sealed.turns.every((t) => t.status !== 'quiet')).toBe(true);
    const locked = run([say('Lock me in')], { momentInWindow: true, currentMomentId: 'm1' });
    expect(locked.last.status).toBe('quiet');
    expect(run([say('Lock me in')], { momentInWindow: false }).last.status).not.toBe('quiet');
  });

  it('Lock In is keyed to the Moment, so a repeat can only be carried out once', () => {
    const r = run([say('Lock me in'), say('lock in')], { momentInWindow: true, currentMomentId: 'm1' });
    expect(r.of('lock_in')).toEqual([{ kind: 'lock_in', id: 'lock-in:m1' }]);
    expect(r.last.reply.outcome).toBe('already_done');
  });

  it('a request that is understood but not built changes nothing and claims nothing', () => {
    const r = run([say('When should I leave the house?'), say('Made it back'), tap('invite', 'Tasha'), tap('remove', 'Tasha')], { social: true });
    for (const t of r.turns) {
      expect(t.reply.outcome).toBe('not_built');
      expect(t.reply.text).toBe('');
      expect(t.effects).toEqual([]);
    }
    expect(r.turns.map((t) => t.reply.request)).toEqual(['prepare', 'made_it_back', 'none', 'none']);
  });

  // Sprint 004: a message and a share are now read back (CB9, S1–S4, S8). The
  // words alone still change nothing and claim nothing, as before.
  it('a message or a share that is only asked for is read back: nothing is held, sent, shared or claimed', () => {
    const r = run([say("Let Annette know I'm heading home"), say("Share tonight's plan with Brandon")], { social: true });
    for (const t of r.turns) {
      expect(t.reply.outcome).toBe('read_back');
      expect(t.reply.claims).toBeUndefined();
      expect(t.effects).toEqual([]);
      expect(t.state.outbox).toEqual([]);
      expect(t.state.shared ?? []).toEqual([]);
    }
    expect(r.turns.map((t) => t.reply.request)).toEqual(['send_message', 'share_plan']);
    // Outside Social the same words are still not understood as a send at all.
    const personal = run([say("Let Annette know I'm heading home"), say('send it'), wait(5000)], { social: false });
    expect(personal.effects).toEqual([]);
    expect(personal.last.state.outbox).toEqual([]);
  });

  it('an unknown barcode can never be logged by tapping Log', () => {
    const r = run([scan('012345678905'), tap('log'), tap('log'), wait(6000)]);
    expect(r.effects).toEqual([]);
  });
});

describe('One Breath session · planning a Moment', () => {
  const LIFT = 'Lift tomorrow at 6:30 AM';

  it('a plan is saved only by "seal it" on a complete read-back', () => {
    for (const words of ['yes', 'ok', 'sounds good', 'do it', 'confirm']) {
      const r = run([say(LIFT), say(words)]);
      expect(r.of('save_moment'), words).toEqual([]);
      expect(r.last.state.pendingPlan, words).toBeDefined();
    }
    expect(run([say(LIFT), say("don't seal it")]).of('save_moment')).toEqual([]);
  });

  it('"seal it" with nothing waiting saves nothing', () => {
    const r = run([say('seal it')]);
    expect(r.effects).toEqual([]);
    expect(r.last.reply.text).toBe(ONE_BREATH_LINES.noPlan);
  });

  it('an incomplete plan cannot be sealed', () => {
    const r = run([say('Lift at 6:30'), say('seal it')]);
    expect(r.of('save_moment')).toEqual([]);
  });

  it('asks for the time, then the day, one question at a time', () => {
    const r = run([say('Lift at 6:30'), say('6:30 AM'), say('Saturday')]);
    expect(r.turns[0].reply.question).toBe('6:30 in the morning or evening?');
    expect(r.turns[0].reply.choices).toEqual(['6:30 AM', '6:30 PM']);
    expect(r.turns[1].reply.question).toBe(ONE_BREATH_LINES.askDay);
    expect(r.last.reply.outcome).toBe('read_back');
    expect(r.last.state.pendingPlan).toMatchObject({ title: 'Morning lift', day: 'Sat, Nov 21', time: '6:30 AM', date: '2026-11-21', time24: '06:30' });
  });

  it('names the plan, keeps the goal, and reads back exactly what will be saved', () => {
    const r = run([say('I want to lift tomorrow, legs need to be fresh'), say('6:30 in the morning')]);
    expect(r.last.state.pendingPlan).toMatchObject({ title: 'Morning lift', goal: 'Legs fresh', day: 'Fri, Nov 20', time: '6:30 AM' });
    expect(r.last.reply.text).toBe("Morning lift, Fri, Nov 20 at 6:30 AM. Goal: Legs fresh. Say 'seal it' to confirm.");
    const sealed = run([say('I want to lift tomorrow, legs need to be fresh'), say('6:30 in the morning'), say('seal it')]);
    expect(sealed.of('save_moment')[0].plan).toEqual(r.last.state.pendingPlan);
  });

  it('a change keeps the plan pending and never saves', () => {
    const r = run([say(LIFT), say('Can I go at 7 instead?'), say('No, Saturday')]);
    expect(r.last.state.pendingPlan).toMatchObject({ day: 'Sat, Nov 21', time: '7:00 AM' });
    expect(r.effects).toEqual([]);
  });

  it('a different plan with the same words seals under the same id, so a retry cannot save twice', () => {
    const a = run([say(LIFT), say('seal it')]).of('save_moment')[0].id;
    const b = run([say(LIFT), say('seal it')]).of('save_moment')[0].id;
    expect(a).toBe(b);
    expect(run([say(LIFT), say('No, Saturday'), say('seal it')]).of('save_moment')[0].id).not.toBe(a);
  });

  it('a medical mention keeps the timing and leaves the health detail out of the plan', () => {
    const r = run([say('Leg day tomorrow at 6:30 AM. I had knee surgery three weeks ago but I feel fine.')]);
    const plan = r.last.state.pendingPlan!;
    expect(plan.title).toBe('Leg day');
    expect(JSON.stringify(plan)).not.toMatch(/surgery|knee/i);
  });

  it('plan steps are not invented here', () => {
    expect(run([say(LIFT)]).last.state.pendingPlan?.steps).toEqual([]);
  });
});

describe('One Breath session · drinks', () => {
  const WATER = 'Had 16 ounces of water';

  it('holds a clear drink for six seconds and writes nothing until then', () => {
    const r = run([say('Log a 12 oz coffee'), wait(5999)]);
    expect(r.effects).toEqual([]);
    expect(r.turns[0].reply.text).toBe('12 oz coffee. Logging in 6 seconds.');
    expect(r.turns[0].reply.undo).toEqual({ reverses: '12 oz coffee', ms: 6000 });
    expect(r.last.state.pendingDrink?.msLeft).toBe(1);
  });

  it('commits once when the window ends, and says "Logged" only then', () => {
    const r = run([say('Log a 12 oz coffee'), wait(3000), wait(3000), wait(6000), wait(6000)]);
    expect(r.of('log_drink')).toEqual([{ kind: 'log_drink', id: 'drink:0:coffee:12', categoryId: 'coffee', name: 'coffee', oz: 12 }]);
    expect(r.turns[0].reply.text).not.toMatch(/^Logged/);
    expect(r.turns[2].reply.text).toBe('Logged 12 oz coffee. Partial credit pending.');
    expect(r.last.state.pendingDrink).toBeUndefined();
  });

  it('says nothing about credit when the hydration rules say nothing', () => {
    const r = run([say('Log a 12 oz coffee'), wait(6000)], { creditNote: undefined });
    expect(r.last.reply.text).toBe('Logged 12 oz coffee.');
  });

  it('Undo, tapped or spoken, drops the pending drink: nothing is ever written', () => {
    for (const undo of [tap('undo'), say('undo'), say('Undo that')]) {
      const r = run([say(WATER), wait(3000), undo, wait(6000), wait(6000)]);
      expect(r.effects).toEqual([]);
      expect(r.turns[2].reply.outcome).toBe('undone');
      expect(r.turns[2].reply.text).toBe(ONE_BREATH_LINES.notLogged);
    }
  });

  it('after the window, Undo does nothing and the log stands once', () => {
    const r = run([say(WATER), wait(6000), tap('undo'), tap('undo')]);
    expect(r.of('log_drink')).toHaveLength(1);
    expect(r.last.reply.outcome).not.toBe('undone');
  });

  it('if the screen closes or the app backgrounds mid-window, the drink is committed once, not lost', () => {
    const r = run([say(WATER), wait(2000), interrupt(), interrupt(), wait(6000)]);
    expect(r.of('log_drink')).toHaveLength(1);
    expect(r.turns[2].reply.text).toBe('Logged 16 oz water.');
  });

  it('an interruption after Undo commits nothing', () => {
    expect(run([say(WATER), tap('undo'), interrupt(), wait(6000)]).effects).toEqual([]);
  });

  it('moving on to something else commits the pending drink first, once', () => {
    const r = run([say(WATER), say('How am I doing?'), wait(6000)]);
    expect(r.of('log_drink')).toHaveLength(1);
    expect(r.turns[1].effects.map((e) => e.kind)).toEqual(['log_drink']);
    expect(r.turns[1].reply.request).toBe('status');
  });

  it('two separate drinks are two logs with different ids, even back to back', () => {
    const r = run([say(WATER), say(WATER), wait(6000)]);
    expect(r.of('log_drink').map((e) => e.id)).toEqual(['drink:0:water:16', 'drink:1:water:16']);
  });

  it('tapping Log again while a drink is pending adds nothing', () => {
    const r = run([scan('0012345000019', { name: 'Water', categoryId: 'water', packageOz: 8.5 }), tap('log'), tap('log'), tap('log'), wait(6000)]);
    expect(r.of('log_drink')).toHaveLength(1);
  });

  it('takes the category from the app\'s drink catalog and never picks between two', () => {
    expect(run([say('Had a 16 oz LMNT'), wait(6000)]).of('log_drink')[0]).toMatchObject({ categoryId: 'electrolyte', name: 'LMNT' });
    expect(run([say('drank 12 oz of Pedialyte'), wait(6000)]).of('log_drink')[0]).toMatchObject({ categoryId: 'electrolyte' });
    expect(run([say('had a 16 oz Monster'), wait(6000)]).of('log_drink')[0]).toMatchObject({ categoryId: 'energy_drink' });
  });

  it('a drink the catalog does not list is asked about, not filed somewhere', () => {
    const r = run([say('had a 16 oz AFORCE')]);
    expect(r.of('log_drink')).toEqual([]);
    expect(r.last.reply.outcome).toBe('ask');
  });

  it('reads amounts in ounces, millilitres, litres and cups, and refuses unclear ones', () => {
    const oz = (words: string) => run([say(words), wait(6000)]).of('log_drink')[0]?.oz;
    expect(oz('add a 16.9 oz bottle of water')).toBe(16.9);
    expect(oz('log 500 ml of water')).toBe(16.9);
    expect(oz('i drank 1 liter of water')).toBe(33.8);
    expect(oz('had 2 cups of water')).toBe(16);
    expect(oz('log 16 or 20 oz of water')).toBeUndefined();
    expect(oz('had a cup of joe')).toBeUndefined();
    expect(oz('log 900 oz of water')).toBeUndefined();
  });

  it('a scan logs only on "Log it", with the amount from the package', () => {
    const r = run([scan('0850012345012', { name: 'LMNT', categoryId: 'electrolyte', packageOz: 16 })]);
    expect(r.last.reply.text).toBe('LMNT, 16 oz. Log it?');
    expect(r.last.reply.choices).toEqual(['Log it', 'Not now']);
    expect(r.effects).toEqual([]);
  });
});

describe('One Breath session · read-only requests', () => {
  it('repeats HydroState with its source and says when it is an estimate', () => {
    const r = run([say('How am I doing?')]);
    expect(r.last.reply.text).toBe('HydroState 51, Behind. That\u2019s an estimate. From drinks you logged today.');
    expect(r.last.reply.claims).toEqual([{ text: 'HydroState 51, Behind.', source: 'drinks you logged today', estimate: true }]);
  });

  it('a measured value is not called an estimate', () => {
    const r = run([say('How am I doing?')], { hydroState: { value: 82, word: 'Balanced', estimated: false, source: 'Phantom', asOf: 'synced 2m ago' } });
    expect(r.last.reply.text).toBe('HydroState 82, Balanced. From Phantom, synced 2m ago.');
  });

  it('says so when HydroState cannot be read, and states no number', () => {
    const r = run([say('How am I doing?')], { hydroState: undefined });
    expect(r.last.reply.text).toBe(ONE_BREATH_LINES.statusUnavailable);
    expect(r.last.reply.claims).toBeUndefined();
    expect(r.last.reply.text).not.toMatch(/\d/);
  });

  it('lists what the Moments store holds, and nothing when it is empty or unreadable', () => {
    expect(run([say("What's coming up this week?")]).last.reply.text).toBe('Morning lift \u00b7 Fri, Nov 20 6:30 AM.');
    expect(run([say("What's coming up?")], { upcoming: [] }).last.reply.text).toBe(ONE_BREATH_LINES.upcomingNone);
    expect(run([say("What's coming up?")], { upcoming: undefined }).last.reply.text).toBe(ONE_BREATH_LINES.upcomingUnavailable);
  });

  it('opens a named screen by key and asks when the destination is unclear', () => {
    expect(run([say('Pull up hydration')]).of('open_screen')).toEqual([{ kind: 'open_screen', id: 'open:hydration', screen: 'hydration' }]);
    expect(run([say('Show my Circle')]).of('open_screen')[0].screen).toBe('circle');
    expect(run([say('show me what aforce remembers')]).of('open_screen')[0].screen).toBe('remembers');
    const vague = run([say('open it')]);
    expect(vague.last.reply.question).toBe(ONE_BREATH_LINES.askScreen);
    expect(vague.effects).toEqual([]);
  });

  it('every "open a screen" phrase the rules accept lands on a screen, never a dead end', () => {
    for (const p of PHRASING_SET.filter((x) => x.request === 'open_screen' && x.outcome === 'act')) {
      expect(run([say(p.text)]).of('open_screen'), `${p.id} ${p.text}`).toHaveLength(1);
    }
  });

  it('reading never writes, and never disturbs a plan that is waiting', () => {
    const r = run([say('Lift tomorrow at 6:30 AM'), say('How am I doing?'), say("What's next"), say('Pull up hydration')]);
    expect(writes(r.effects)).toEqual([]);
    expect(r.last.state.pendingPlan?.title).toBe('Morning lift');
  });
});

/** Clear drink phrases (of 45) that log without a question today. A floor, so it cannot quietly get worse. */
const DIRECT_LOG_FLOOR = 43;

describe('One Breath session · for every written request', () => {
  it('a single utterance alone writes nothing except Lock In inside its window', () => {
    for (const p of PHRASING_SET) {
      const r = run([say(p.text)], { social: p.social, momentInWindow: p.inWindow });
      const w = writes(r.effects);
      if (p.request === 'lock_in' && p.inWindow) expect(w.map((e) => e.kind), p.id).toEqual(['lock_in']);
      else expect(w, `${p.id} ${p.text}`).toEqual([]);
    }
  });

  it('after its Undo window, an utterance has written no more than its phrase allows', () => {
    for (const p of PHRASING_SET) {
      const r = run([say(p.text), wait(6000)], { social: p.social, momentInWindow: p.inWindow });
      const w = writes(r.effects);
      expect(w.length, `${p.id} ${p.text}`).toBeLessThanOrEqual(p.writes);
      for (const e of w) expect(['log_drink', 'lock_in'], p.id).toContain(e.kind);
    }
  });

  it('most clear drink phrases log without a question; the rest ask instead of guessing', () => {
    const clear = PHRASING_SET.filter((p) => p.request === 'log_drink' && p.outcome === 'act');
    const logged = clear.filter((p) => run([say(p.text), wait(6000)]).of('log_drink').length === 1);
    const asked = clear.filter((p) => run([say(p.text)]).last.reply.outcome === 'ask');
    expect(logged.length + asked.length).toBe(clear.length);
    expect(logged.length).toBeGreaterThanOrEqual(DIRECT_LOG_FLOOR);
  });
});

describe('one breath · "seal it" before the plan is complete', () => {
  it('asks the open question again and saves nothing', async () => {
    const { run, say } = await import('./drive');
    const r = run([say('Lift tomorrow'), say('seal it')]);
    expect(r.last.reply.outcome).toBe('ask');
    expect(r.last.reply.text).toBe(r.turns[0].reply.text);
    expect(r.effects).toEqual([]);
    expect(r.last.state.pendingPlan).toBeTruthy();
  });
});

/**
 * A correction said while One Breath is still asking for the day or the time
 * belongs to the plan being made. It used to start a second plan: the name
 * became "No" and the first plan was lost (found 2026-12-16).
 */
describe('one breath · a correction before the plan is complete', () => {
  it('"No, Saturday" while asking the time moves the day and keeps the name', () => {
    const r = run([say('Lift tomorrow'), say('No, Saturday'), say('7 AM')]);
    expect(r.turns[1].reply).toMatchObject({ outcome: 'ask', text: ONE_BREATH_LINES.askTime });
    expect(r.last.reply.outcome).toBe('read_back');
    expect(r.last.state.pendingPlan).toMatchObject({ title: 'Morning lift', day: 'Sat, Nov 21', time: '7:00 AM' });
    expect(r.last.state.pendingPlan?.heard).toEqual(['Lift tomorrow', 'No, Saturday', '7 AM']);
    expect(writes(r.effects)).toEqual([]);
  });

  it('keeps the goal through the correction', () => {
    const r = run([say('I want to lift tomorrow, legs need to be fresh'), say('No, Saturday'), say('7 AM')]);
    expect(r.last.state.pendingPlan?.title).toBe('Morning lift');
    expect(r.last.state.pendingPlan?.goal).toMatch(/legs fresh/i);
  });

  it('asks the same question again, with its choices', () => {
    const r = run([say('Lift at 6:30'), say('No, Saturday'), say('6:30 AM')]);
    expect(r.turns[1].reply.question).toBe(r.turns[0].reply.question);
    expect(r.turns[1].reply.choices).toEqual(['6:30 AM', '6:30 PM']);
    expect(r.last.state.pendingPlan).toMatchObject({ title: 'Morning lift', day: 'Sat, Nov 21', time: '6:30 AM' });
  });

  it('a new time while asking the day changes the time and still asks the day', () => {
    const r = run([say('Lift at 6:30'), say('6:30 AM'), say('Can I go at 7 instead?'), say('Tomorrow')]);
    expect(r.turns[2].reply).toMatchObject({ outcome: 'ask', text: ONE_BREATH_LINES.askDay });
    expect(r.last.state.pendingPlan).toMatchObject({ title: 'Morning lift', day: 'Fri, Nov 20', time: '7:00 AM' });
  });

  it('a new time with no AM or PM asks which, and guesses nothing', () => {
    const r = run([say('Lift at 6:30'), say('Can I go at 7 instead?')]);
    expect(r.last.reply.choices).toEqual(['7:00 AM', '7:00 PM']);
    expect(r.last.state.pendingPlan?.time).toBeUndefined();
    expect(r.last.state.pendingPlan?.title).toBe('Lift');
  });

  it('a day it cannot place is asked for, never kept as the old one', () => {
    const r = run([say('Lift tomorrow'), say('No, next Saturday'), say('7 AM')]);
    expect(r.last.reply.text).toBe(ONE_BREATH_LINES.askDay);
    expect(r.last.state.pendingPlan).toMatchObject({ title: 'Morning lift', time: '7:00 AM' });
    expect(r.last.state.pendingPlan?.day).toBeUndefined();
  });

  it('a calendar date answers the day and is never read as a clock time', () => {
    const r = run([say('Lift at 6:30 AM'), say('No, November 28')]);
    expect(r.last.state.pendingPlan).toMatchObject({ title: 'Morning lift', day: 'Sat, Nov 28', time: '6:30 AM' });
    const may = run([say('Lift at 6:30 AM'), say('May I go at 7 instead?'), say('No, 7')]);
    expect(may.last.state.pendingPlan).toMatchObject({ title: 'Morning lift', time: '7:00 AM' });
  });

  it('a health mention in the correction stays out of the plan, and the clinician line is said', () => {
    const r = run([say('Lift tomorrow'), say('No, Saturday, I had knee surgery'), say('7 AM')]);
    expect(r.turns[1].reply.text).toBe(`${ONE_BREATH_LINES.safety} ${ONE_BREATH_LINES.askTime}`);
    expect(r.last.state.pendingPlan).toMatchObject({ title: 'Morning lift', day: 'Sat, Nov 21', time: '7:00 AM' });
    expect(JSON.stringify(r.last.state.pendingPlan)).not.toMatch(/surgery|knee/i);
  });

  it('once corrected, it seals one plan', () => {
    const r = run([say('Lift tomorrow'), say('No, Saturday'), say('7 AM'), say('seal it'), say('seal it')]);
    expect(r.of('save_moment')).toHaveLength(1);
    expect(r.of('save_moment')[0].plan.title).toBe('Morning lift');
  });

  it('other requests and new plans are still answered as themselves', () => {
    const upcoming = run([say('Lift tomorrow'), say("What's coming up this week?")]);
    expect(upcoming.last.reply.request).toBe('upcoming');
    expect(upcoming.last.state.pendingPlan?.title).toBe('Lift');
    const drink = run([say('Lift at 6:30 AM'), say('No, log 8 oz of water')]);
    expect(drink.last.reply.request).toBe('log_drink');
    expect(drink.last.state.pendingPlan?.time).toBe('6:30 AM');
    const other = run([say('Lift tomorrow'), say('Dinner Saturday at 7 PM')]);
    expect(other.last.reply.outcome).toBe('read_back');
  });
});

/**
 * An answer or a correction can carry both a day and a time. The last one said
 * is the one kept: the old one is never read back in its place (2026-12-16).
 */
describe('one breath · a day and a time in one answer', () => {
  const plan = (...lines: string[]) => run(lines.map((l) => say(l)));

  it('asked the day, "Saturday at 7" moves the time as well', () => {
    const r = plan('Lift at 6:30 AM', 'Saturday at 7');
    expect(r.last.reply.outcome).toBe('read_back');
    expect(r.last.state.pendingPlan).toMatchObject({ day: 'Sat, Nov 21', time: '7:00 AM', title: 'Morning lift' });
    expect(plan('Lift at 6:30 AM', 'Saturday at 5 PM').last.state.pendingPlan).toMatchObject({ time: '5:00 PM', title: 'Evening lift' });
    expect(plan('Lift at 6:30 AM', 'Saturday').last.state.pendingPlan).toMatchObject({ day: 'Sat, Nov 21', time: '6:30 AM' });
  });

  it('a time that could be either is asked, and the old one is not kept', () => {
    const r = plan('Lift at 6:30 AM', 'Saturday at 12');
    expect(r.last.reply.choices).toEqual(['12:00 AM', '12:00 PM']);
    expect(r.last.state.pendingPlan).toMatchObject({ day: 'Sat, Nov 21' });
    expect(r.last.state.pendingPlan?.time).toBeUndefined();
  });

  it('asked the time, "Saturday at 7 AM" moves the day as well', () => {
    expect(plan('Lift tomorrow', 'Saturday at 7 AM').last.state.pendingPlan).toMatchObject({ day: 'Sat, Nov 21', time: '7:00 AM' });
    expect(plan('Lift tomorrow', '7 AM').last.state.pendingPlan).toMatchObject({ day: 'Fri, Nov 20', time: '7:00 AM' });
  });

  it('asked the time, a day on its own moves the day and never names the plan', () => {
    for (const day of ['Saturday', 'on Saturday', 'November 21']) {
      const r = plan('Lift tomorrow', day, '7 AM');
      expect(r.turns[1].reply.text, day).toBe(ONE_BREATH_LINES.askTime);
      expect(r.last.state.pendingPlan, day).toMatchObject({ title: 'Morning lift', day: 'Sat, Nov 21', time: '7:00 AM' });
    }
  });
});

describe('one breath · a calendar date in a correction', () => {
  const LIFT = 'Lift tomorrow at 6:30 AM';
  const after = (words: string) => run([say(LIFT), say(words)]);

  it('moves the day and leaves the time alone', () => {
    for (const words of ['No, November 28', 'Make it Nov 28', 'No, November 28th', 'Move it to the 28th of November', 'No, Saturday, November 28th']) {
      const r = after(words);
      expect(r.last.reply.outcome, words).toBe('read_back');
      expect(r.last.state.pendingPlan, words).toMatchObject({ day: 'Sat, Nov 28', time: '6:30 AM' });
    }
  });

  it('moves both when both are said', () => {
    expect(after('No, November 28 at 7').last.state.pendingPlan).toMatchObject({ day: 'Sat, Nov 28', time: '7:00 AM' });
    expect(after('No, 7 PM on November 28').last.state.pendingPlan).toMatchObject({ day: 'Sat, Nov 28', time: '7:00 PM' });
  });

  it('a date in another year is read back with its year', () => {
    expect(after('No, January 4').last.reply.text).toContain('Mon, Jan 4, 2027 at 6:30 AM');
    expect(after('No, November 28').last.reply.text).toContain('Sat, Nov 28 at 6:30 AM');
  });

  it('a date it cannot place is asked about; the plan is unchanged', () => {
    for (const words of ['No, 11/28', 'Move it to 11/28', 'No, 11/28 at 7', 'No, 2026-11-28', 'No, November 31', 'No, Friday November 28', 'No, November 28 or November 29']) {
      const r = after(words);
      expect(r.last.reply.text, words).toBe(ONE_BREATH_LINES.askChange);
      expect(r.last.state.pendingPlan, words).toMatchObject({ day: 'Fri, Nov 20', time: '6:30 AM' });
      expect(writes(r.effects), words).toEqual([]);
    }
  });
});
