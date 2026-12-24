/**
 * The One Breath conversation, connected: a seal saves through the Moments
 * commit, a drink goes down the right rail after six seconds, Lock In goes
 * through the one owner of Quiet, and nothing is shown that did not happen.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createOneBreathConversation, PLAN_NO_COMMAND_NOTE, type ConversationHost } from '@/services/oneBreath/conversationController';
import type { OneBreathOwners } from '@/services/oneBreath/effects';
import type { Moment } from '@/types/moments';
import { conversationView } from '@/utils/oneBreath/conversation';
import type { OneBreathContext } from '@/utils/oneBreath/session';

const NOW = new Date(2026, 10, 19, 10, 0, 0).getTime();
const say = (words: string, via: 'typed' | 'spoken' = 'typed') => ({ kind: 'say' as const, words, via });
const tap = (control: string) => ({ kind: 'tap' as const, control });
const LIFT = ['I want to lift tomorrow, legs need to be fresh', '6:30 in the morning'];

function setup(over: Partial<OneBreathOwners> = {}, ctx: Partial<OneBreathContext> = {}) {
  let moments: Moment[] = [];
  const commitMoment = vi.fn(async (moment: Moment, expected?: Moment, current?: () => boolean) => {
    const stored = moments.find((m) => m.id === moment.id);
    if (JSON.stringify(stored) !== JSON.stringify(expected)) throw new Error('changed');
    if (current && !current()) throw new Error('stale');
    moments = [...moments.filter((m) => m.id !== moment.id), moment];
    return moment;
  });
  const owners: OneBreathOwners = {
    commitMoment,
    lockIn: vi.fn(async (commit) => commit()) as OneBreathOwners['lockIn'],
    logWater: vi.fn(async () => 'intake-1'),
    undoWater: vi.fn(async () => true),
    recordDrink: vi.fn(async () => ({})),
    moments: () => moments,
    command: () => ({ id: 'cmd-1', action: 'Drink 12 oz of water.' }),
    now: () => Date.now(),
    ...over,
  };
  const opened: string[] = [];
  const carried: { label: string; msLeft: number; undo: () => Promise<boolean> }[] = [];
  const host: ConversationHost = {
    context: () => ({ nowIso: new Date(Date.now()).toISOString(), social: false, momentInWindow: false, learningOn: false, interpreterReachable: true, networkUp: true, ...ctx }),
    owners,
    carryUndo: (c) => { carried.push(c); },
    openScreen: (screen) => (opened.push(screen), screen !== 'nowhere'),
    clock: (iso) => new Date(iso).toISOString().slice(11, 16),
  };
  const c = createOneBreathConversation(host);
  const view = () => {
    const s = c.getSnapshot();
    return conversationView(s.entries, s, { state: s.session, planRows: s.planRows, planNote: s.planNote, planError: s.planError });
  };
  const steps = () => view().items.flatMap((i) => (i.kind === 'step' ? [i.line.label] : []));
  return { c, owners, commitMoment, view, steps, opened, carried, stored: () => moments, setMoments: (m: Moment[]) => { moments = m; } };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('sealing a plan', () => {
  it('shows the plan steps before the seal, and saves exactly those through the Moments commit', async () => {
    const t = setup();
    LIFT.forEach((w) => t.c.send(say(w)));
    const plan = t.view().items.find((i) => i.kind === 'plan');
    expect(plan).toBeTruthy();
    expect(t.view().awaitingSeal).toBe(true);
    expect(t.commitMoment).not.toHaveBeenCalled();

    t.c.send(say('seal it'));
    expect(t.steps()).toEqual(['Sealing']);
    await t.c.settled();
    expect(t.steps()).toEqual(['Sealed']);
    expect(t.commitMoment).toHaveBeenCalledTimes(1);
    const saved = t.stored()[0]!;
    expect(saved.title).toBe('Morning lift');
    expect(saved.preparation?.context).toBe('one_breath');
    expect(saved.preparation?.sealedAtIso).not.toBe('');
    expect(saved.preparation?.sealedBy).toEqual({ method: 'typed' });
    expect(saved.preparation?.lockedInAtIso).toBeUndefined();
    if (plan?.kind === 'plan') expect(saved.preparation?.steps.map((s) => s.action)).toEqual(plan.rows.map((r) => r.text));
  });

  it('a held seal is recorded as a hold and offers no Undo; a spoken one is recorded as voice', async () => {
    const held = setup();
    LIFT.forEach((w) => held.c.send(say(w)));
    held.c.send(tap('seal'));
    await held.c.settled();
    expect(held.stored()[0]!.preparation?.sealedBy).toEqual({ method: 'hold' });
    expect(held.view().items.some((i) => i.kind === 'undo')).toBe(false);

    const spoken = setup();
    LIFT.forEach((w) => spoken.c.send(say(w, 'spoken')));
    spoken.c.send(say('seal it', 'spoken'));
    await spoken.c.settled();
    expect(spoken.stored()[0]!.preparation?.sealedBy).toEqual({ method: 'voice' });
  });

  it('"seal it" twice saves once', async () => {
    const t = setup();
    LIFT.forEach((w) => t.c.send(say(w)));
    t.c.send(say('seal it'));
    t.c.send(say('seal it'));
    await t.c.settled();
    expect(t.commitMoment).toHaveBeenCalledTimes(1);
    expect(t.stored()).toHaveLength(1);
  });

  it('a save that fails says so, saves nothing, and the plan waits to be sealed again', async () => {
    let fail = true;
    const t = setup();
    t.commitMoment.mockImplementationOnce(async () => { if (fail) throw new Error('storage'); return {} as Moment; });
    LIFT.forEach((w) => t.c.send(say(w)));
    t.c.send(say('seal it'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Not sealed']);
    expect(t.stored()).toHaveLength(0);
    expect(t.view().awaitingSeal).toBe(true);
    expect(t.view().items.some((i) => i.kind === 'undo')).toBe(false);

    fail = false;
    t.c.send(tap('seal'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Not sealed', 'Sealed']);
    expect(t.stored()).toHaveLength(1);
  });

  it('a review older than its five minutes is refused, not silently refreshed', async () => {
    const t = setup();
    LIFT.forEach((w) => t.c.send(say(w)));
    vi.setSystemTime(NOW + 6 * 60_000);
    // The screen was left as it was: the seal bar is still the old review's.
    t.c.send(tap('seal'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Not sealed']);
    expect(t.stored()).toHaveLength(0);
    expect(t.view().awaitingSeal).toBe(true);
  });

  it('a time already past is not offered for sealing', () => {
    const t = setup();
    t.c.send(say('Lift today at 6:30 AM'));
    const v = t.view();
    if (t.c.getSnapshot().session.pendingPlan?.date) {
      expect(v.awaitingSeal).toBe(false);
      expect(v.items.at(-1)).toMatchObject({ kind: 'ai', text: 'Choose a time in the future.' });
    }
    t.c.send(tap('seal'));
    expect(t.commitMoment).not.toHaveBeenCalled();
  });

  it('says so when no step carries current guidance', () => {
    const t = setup();
    LIFT.forEach((w) => t.c.send(say(w)));
    const plan = t.view().items.find((i) => i.kind === 'plan');
    // Tomorrow's lift is outside its preparation window: today's command is never frozen into it.
    expect(plan).toMatchObject({ note: PLAN_NO_COMMAND_NOTE });
  });
});

describe('Undo of a seal', () => {
  it('unseals the same Moment, and sealing again updates it instead of saving a second', async () => {
    const t = setup();
    LIFT.forEach((w) => t.c.send(say(w)));
    t.c.send(say('seal it'));
    await t.c.settled();
    expect(t.view().items.some((i) => i.kind === 'undo')).toBe(true);
    const id = t.stored()[0]!.id;

    t.c.send(tap('undo'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Sealed', 'Seal undone']);
    expect(t.stored()).toHaveLength(1);
    expect(t.stored()[0]!.preparation?.sealedAtIso).toBe('');
    expect(t.stored()[0]!.preparation?.sealedBy).toBeUndefined();
    expect(t.view().awaitingSeal).toBe(true);

    t.c.send(say('seal it'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Sealed', 'Seal undone', 'Sealed']);
    expect(t.stored()).toHaveLength(1);
    expect(t.stored()[0]!.id).toBe(id);
    expect(t.stored()[0]!.preparation?.sealedAtIso).not.toBe('');
  });

  it('is gone once its window ends, and a late Undo changes nothing', async () => {
    const t = setup();
    LIFT.forEach((w) => t.c.send(say(w)));
    t.c.send(say('seal it'));
    await t.c.settled();
    await vi.advanceTimersByTimeAsync(5_100);
    expect(t.view().items.some((i) => i.kind === 'undo')).toBe(false);
    t.c.send(tap('undo'));
    await t.c.settled();
    expect(t.commitMoment).toHaveBeenCalledTimes(1);
    expect(t.stored()[0]!.preparation?.sealedAtIso).not.toBe('');
  });
});

describe('logging a drink the log cannot take back (anything but water)', () => {
  it('holds six seconds, then goes to the drink log once, which cannot move HydroState', async () => {
    const t = setup();
    t.c.send(say('Log a 12 oz coffee'));
    expect(t.owners.recordDrink).not.toHaveBeenCalled();
    expect(t.view().items.some((i) => i.kind === 'undo')).toBe(true);
    await vi.advanceTimersByTimeAsync(6_100);
    await t.c.settled();
    expect(t.owners.logWater).not.toHaveBeenCalled();
    expect(t.owners.recordDrink).toHaveBeenCalledTimes(1);
    expect(t.owners.recordDrink).toHaveBeenCalledWith(expect.objectContaining({ categoryId: 'coffee', ozAmount: 12, entrySource: 'manual' }));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(t.owners.recordDrink).toHaveBeenCalledTimes(1);
  });

  it('Undo inside the window logs nothing', async () => {
    const t = setup();
    t.c.send(say('Log a 12 oz coffee'));
    await vi.advanceTimersByTimeAsync(3_000);
    t.c.send(tap('undo'));
    await vi.advanceTimersByTimeAsync(20_000);
    await t.c.settled();
    expect(t.owners.recordDrink).not.toHaveBeenCalled();
    expect(t.view().items.at(-1)).toMatchObject({ kind: 'ai', text: 'Not logged.' });
  });

  it('closing the screen saves it once', async () => {
    const t = setup();
    t.c.send(say('Log a 12 oz coffee'));
    t.c.close();
    t.c.close();
    await vi.advanceTimersByTimeAsync(20_000);
    await t.c.settled();
    expect(t.owners.recordDrink).toHaveBeenCalledTimes(1);
    expect(t.carried).toHaveLength(0);
  });
});

describe('logging water: saved at once, Undo for six seconds', () => {
  const water = { undoAfterLog: (categoryId: string) => categoryId === 'water' };

  it('logs immediately through the scored rail, once', async () => {
    const t = setup({}, water);
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
    expect(t.owners.logWater).toHaveBeenCalledTimes(1);
    expect(t.owners.logWater).toHaveBeenCalledWith(16);
    expect(t.owners.recordDrink).not.toHaveBeenCalled();
    expect(t.steps()).toEqual(['Logged']);
    expect(t.view().items.some((i) => i.kind === 'undo')).toBe(true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(t.owners.logWater).toHaveBeenCalledTimes(1);
  });

  it('Undo takes it back through the hydration log\'s own undo', async () => {
    const t = setup({}, water);
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
    t.c.send(tap('undo'));
    t.c.send(tap('undo'));
    await t.c.settled();
    expect(t.owners.undoWater).toHaveBeenCalledTimes(1);
    expect(t.owners.undoWater).toHaveBeenCalledWith('intake-1');
    expect(t.steps()).toEqual(['Logged', 'Removed']);
    expect(t.view().items.some((i) => i.kind === 'undo')).toBe(false);
  });

  it('Undo is gone after six seconds and a late Undo changes nothing', async () => {
    const t = setup({}, water);
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
    await vi.advanceTimersByTimeAsync(6_100);
    expect(t.view().items.some((i) => i.kind === 'undo')).toBe(false);
    t.c.send(tap('undo'));
    await t.c.settled();
    expect(t.owners.undoWater).not.toHaveBeenCalled();
  });

  it('an Undo that fails says the drink is still logged', async () => {
    const t = setup({ undoWater: vi.fn(async () => false) }, water);
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
    t.c.send(tap('undo'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Logged', 'Still logged']);
  });

  it('shows a durably queued water entry honestly, without a server-only Undo', async () => {
    const t = setup({ logWater: vi.fn(async () => ({ pending: true as const })) }, water);
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Saved on device']);
    expect(JSON.stringify(t.view())).toContain('Waiting to sync when you reconnect.');
    expect(t.view().items.some(i => i.kind === 'undo')).toBe(false);
    t.c.close();
    expect(t.carried).toHaveLength(0);
    expect(t.owners.logWater).toHaveBeenCalledTimes(1);
  });

  it('a log that did not land is never shown as logged and offers no Undo', async () => {
    const t = setup({ logWater: vi.fn(async () => null) }, water);
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Not logged']);
    expect(t.view().items.some((i) => i.kind === 'undo')).toBe(false);
  });

  it('a log the existing undo cannot reference offers no Undo', async () => {
    const t = setup({ logWater: vi.fn(async () => 'queued-abc') }, water);
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Logged']);
    expect(t.view().items.some((i) => i.kind === 'undo')).toBe(false);
  });

  it('closing keeps the log and carries Undo to the next screen for the time left', async () => {
    const t = setup({}, water);
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
    await vi.advanceTimersByTimeAsync(2_000);
    t.c.close();
    t.c.close();
    expect(t.owners.logWater).toHaveBeenCalledTimes(1);
    expect(t.carried).toHaveLength(1);
    expect(t.carried[0]!.label).toBe('16 oz water');
    expect(t.carried[0]!.msLeft).toBeGreaterThan(3_000);
    expect(t.carried[0]!.msLeft).toBeLessThanOrEqual(4_000);
    expect(await t.carried[0]!.undo()).toBe(true);
    expect(t.owners.undoWater).toHaveBeenCalledWith('intake-1');
    expect(await t.carried[0]!.undo()).toBe(false);
    expect(t.owners.undoWater).toHaveBeenCalledTimes(1);
  });

  it('closing while One Breath is still asking how much saves nothing', async () => {
    const t = setup({}, water);
    t.c.send(say('I drank some water'));
    t.c.close();
    await vi.advanceTimersByTimeAsync(20_000);
    await t.c.settled();
    expect(t.owners.logWater).not.toHaveBeenCalled();
    expect(t.owners.recordDrink).not.toHaveBeenCalled();
    expect(t.carried).toHaveLength(0);
  });

  it('closing after the six seconds carries nothing', async () => {
    const t = setup({}, water);
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
    await vi.advanceTimersByTimeAsync(7_000);
    t.c.close();
    expect(t.carried).toHaveLength(0);
  });
});

describe('no connection, or a poor one', () => {
  const water = { undoAfterLog: (categoryId: string) => categoryId === 'water' };
  const offline = () => Promise.reject(new TypeError('Network request failed'));

  it('a plan seals with nothing reachable: the save is on the phone', async () => {
    const t = setup({ recordDrink: vi.fn(offline), logWater: vi.fn(async () => null), undoWater: vi.fn(async () => false) });
    LIFT.forEach((w) => t.c.send(say(w)));
    t.c.send(say('seal it'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Sealed']);
    expect(t.stored()).toHaveLength(1);
  });

  it('a drink the server never answered for is not shown as logged, and is not called "not saved" either', async () => {
    const t = setup({ recordDrink: vi.fn(offline) });
    t.c.send(say('Log a 12 oz coffee'));
    await vi.advanceTimersByTimeAsync(6_100);
    await t.c.settled();
    expect(t.steps()).toEqual(['Not confirmed']);
    const shown = JSON.stringify(t.view().items);
    expect(shown).toContain('It may not have saved.');
    expect(shown).not.toMatch(/Nothing was saved|Saved once|"Logged"/);
    expect(t.view().items.some((i) => i.kind === 'undo')).toBe(false);
    expect(t.owners.recordDrink).toHaveBeenCalledTimes(1);
  });

  it('a drink the server refused is plainly not logged', async () => {
    const t = setup({ recordDrink: vi.fn(() => Promise.reject(new Error('POST /drinks → 422'))) });
    t.c.send(say('Log a 12 oz coffee'));
    await vi.advanceTimersByTimeAsync(6_100);
    await t.c.settled();
    expect(t.steps()).toEqual(['Not logged']);
    expect(JSON.stringify(t.view().items)).toContain('Nothing was saved.');
  });

  it('saying it again after the connection is back logs it, as its own step', async () => {
    const recordDrink = vi.fn<OneBreathOwners['recordDrink']>(offline);
    const t = setup({ recordDrink });
    t.c.send(say('Log a 12 oz coffee'));
    await vi.advanceTimersByTimeAsync(6_100);
    await t.c.settled();
    recordDrink.mockImplementation(async () => ({ id: 7 }));
    t.c.send(say('Log a 12 oz coffee'));
    await vi.advanceTimersByTimeAsync(6_100);
    await t.c.settled();
    expect(t.steps()).toEqual(['Not confirmed', 'Logged']);
    expect(recordDrink).toHaveBeenCalledTimes(2);
    // The same drink both times, so the drink log's own once-only id covers the retry.
    expect(recordDrink.mock.calls[1]![0]).toEqual(recordDrink.mock.calls[0]![0]);
  });

  it('water that could not be saved or queued is not logged, and nothing is offered to undo', async () => {
    const t = setup({ logWater: vi.fn(async () => null) }, water);
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Not logged']);
    expect(JSON.stringify(t.view().items)).toContain('Nothing was saved.');
    t.c.close();
    expect(t.carried).toHaveLength(0);
  });

  it('taking back a drink with no connection leaves it logged and says so', async () => {
    const t = setup({ recordDrink: vi.fn(async () => ({ id: 7 })), removeDrink: vi.fn(offline) as unknown as OneBreathOwners['removeDrink'] }, { undoAfterLog: () => true });
    t.c.send(say('Log a 12 oz coffee'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Logged']);
    t.c.send(tap('undo'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Logged', 'Still logged']);
  });

  it('a failed drink log does not hold up a seal asked for after it', async () => {
    const t = setup({ recordDrink: vi.fn(offline) });
    t.c.send(say('Log a 12 oz coffee'));
    await vi.advanceTimersByTimeAsync(6_100);
    LIFT.forEach((w) => t.c.send(say(w)));
    t.c.send(say('seal it'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Not confirmed', 'Sealed']);
    expect(t.stored()).toHaveLength(1);
  });
});

describe('Lock In', () => {
  const sealedMoment = (): Moment => ({
    id: 'm1', source: 'manual', title: 'Morning lift', type: 'training', importance: 'high',
    startAtIso: new Date(NOW + 5 * 60_000).toISOString(), createdAtIso: new Date(NOW).toISOString(),
    preparation: { version: 1, context: 'one_breath', transactionId: 't', reviewedAtIso: new Date(NOW).toISOString(), sealedAtIso: new Date(NOW).toISOString(), returnMethod: 'none', destination: '', emergencyNumber: '911', steps: [], policyVersion: 'social-v0.4-phase-a' },
  } as Moment);

  it('goes through the owner of Quiet, once, for the Moment in its window', async () => {
    const t = setup({}, { momentInWindow: true, currentMomentId: 'm1' });
    t.setMoments([sealedMoment()]);
    t.c.send(say('Lock me in'));
    t.c.send(say('Lock me in'));
    await t.c.settled();
    expect(t.owners.lockIn).toHaveBeenCalledTimes(1);
    expect(t.stored()[0]!.preparation?.lockedInAtIso).toBeTruthy();
    expect(t.steps()).toEqual(['Locked in']);
  });

  it('with no Moment in its window nothing is written', async () => {
    const t = setup();
    t.c.send(say('Lock me in'));
    await t.c.settled();
    expect(t.owners.lockIn).not.toHaveBeenCalled();
    expect(t.commitMoment).not.toHaveBeenCalled();
  });

  it('a Lock In that fails is not shown as locked in, and can be asked for again', async () => {
    const t = setup({ lockIn: vi.fn(async () => { throw new Error('reminders'); }) as OneBreathOwners['lockIn'] }, { momentInWindow: true, currentMomentId: 'm1' });
    t.setMoments([sealedMoment()]);
    t.c.send(say('Lock me in'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Not locked in']);
    expect(t.c.getSnapshot().session.lockedIn).toBe(false);
  });
});

describe('everything else', () => {
  it('reading and opening a screen write nothing', async () => {
    const t = setup({}, { hydroState: { value: 51, word: 'Depleted', estimated: true, source: 'what you’ve logged' } });
    t.c.send(say('How am I doing?'));
    t.c.send(say('Open Moments'));
    await t.c.settled();
    expect(t.opened).toEqual(['moments']);
    expect(t.commitMoment).not.toHaveBeenCalled();
    expect(t.owners.logWater).not.toHaveBeenCalled();
    expect(t.view().items.some((i) => i.kind === 'result')).toBe(true);
  });

  it('a request it cannot carry out gets the honest limit line, never silence', () => {
    const t = setup();
    t.c.send(say('What should I eat for dinner?'));
    const last = t.view().items.at(-1);
    expect(last?.kind).toBe('ai');
    if (last?.kind === 'ai') expect(last.text).toMatch(/won’t guess/);
  });

  it('after dispose nothing more is sent or scheduled', async () => {
    const t = setup();
    t.c.send(say('Log 16 oz of water'));
    t.c.dispose();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(t.owners.logWater).not.toHaveBeenCalled();
  });
});
