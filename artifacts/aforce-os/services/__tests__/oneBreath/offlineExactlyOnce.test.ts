/**
 * One Breath with no connection, or a poor one: a drink is saved exactly once
 * (Sprint 004). Synthetic and offline.
 *
 * The conversation controller is run against the app's real write functions,
 * `postRecordedDrink` and `postIntakeLog`, and `fetch` is a local stand-in for
 * the server that behaves like the real routes: one row per (member, client
 * event id), and a repeat is answered with the row stored the first time. No
 * request leaves this process.
 *
 * Water goes through `postIntakeLog` directly here. In the app the store's
 * `logIntake` sits between the two and is not exercised by this file.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../../data/products', () => ({ PRODUCTS: { water: { fluidType: 'water', ozPerServing: 12 } } }));
vi.mock('../../../data/mockData', () => ({
  defaultUserState: {
    unitsConsumedToday: 0, ozConsumedToday: 0, aforceUnitsToday: 0,
    lastIntakeTime: new Date(), lastIntakeType: 'water',
    symptomState: 'none', symptoms: [], urineSignal: 3, energyState: 'steady',
    heatLoad: 4, sweatRate: 3, activityLevel: 5, complianceStreak: 0,
    dailyTarget: 8, ozTarget: 96, isSnoozed: false, snoozeUntil: null,
    bodyWeightLbs: 180, isAwake: true, wakeTime: null, overnightLossOz: 0,
    hasSeenMorningCommand: false, weatherTempC: null, weatherHumidity: null,
    weatherCity: null, weatherFetchedAt: null, language: 'en',
    intakeEvents: [],
  },
}));
vi.mock('../../../utils/scoringEngine', () => ({
  calculateScore: vi.fn(() => ({
    score: 50,
    performanceState: { level: 'BALANCED', label: 'Balanced', score: 50 },
    riskTimer: { minutes: 30, seconds: 0, urgency: 'moderate' },
    contributions: [], reasons: [], command: null, decayPerMinute: 0.5,
    minutesSinceLastIntake: 0, prediction: null, recoverySignal: null,
    pulseConfig: { stateName: 'balanced', primary: '#fff', secondary: '#fff', waveBehavior: 'breathing', colorMode: 'static', durationMs: 4000 },
  })),
}));
vi.mock('../../authToken', () => ({
  getAuthHeaders: async () => ({}),
  getAuthToken: async () => null,
}));

import { postIntakeLog, postRecordedDrink } from '../../realApi';
import { defaultUserState } from '../../../data/mockData';
import { createOneBreathConversation, type ConversationHost } from '@/services/oneBreath/conversationController';
import type { OneBreathOwners } from '@/services/oneBreath/effects';
import { ageRestrictedDrinksAvailable } from '@/utils/hydration/drinkAvailability';
import { conversationView } from '@/utils/oneBreath/conversation';
import type { OneBreathContext, OneBreathInput } from '@/utils/oneBreath/session';
import type { UserState } from '../../../types';

const NOW = new Date(2026, 11, 28, 10, 0, 0).getTime();
const say = (words: string): OneBreathInput => ({ kind: 'say', words, via: 'typed' });
const tap = (control: string): OneBreathInput => ({ kind: 'tap', control });
const BEER = { name: 'Regular Beer', categoryId: 'alcohol', packageOz: 12 };

type Mode = 'ok' | 'store_then_drop_reply' | 'unreachable' | 'error_500';

/** Stands in for `POST /drinks` and `POST /intake`: an id is stored once, and a repeat is replayed. */
function fakeServer() {
  const drinks = new Map<string, { id: number; categoryId: string; displayName: string; ozAmount: number; recordedAt: string }>();
  const water = new Map<string, { id: number; oz: number }>();
  const requests: { path: string; key: string }[] = [];
  let mode: Mode = 'ok';
  const handler = vi.fn(async (url: unknown, init?: { body?: string }) => {
    const path = String(url).replace(/^.*\/aforce/, '');
    const body = JSON.parse(init?.body ?? '{}') as { clientEventId: string; categoryId: string; displayName: string; ozAmount: number; fluidType?: string; event?: unknown };
    requests.push({ path, key: body.clientEventId });
    if (mode === 'unreachable') throw new TypeError('Network request failed');
    if (mode === 'error_500') return new Response('{"error":"write_failed"}', { status: 500 });
    if (path === '/drinks') {
      const replayed = drinks.has(body.clientEventId);
      if (!replayed) drinks.set(body.clientEventId, { id: drinks.size + 1, categoryId: body.categoryId, displayName: body.displayName, ozAmount: body.ozAmount, recordedAt: '2026-12-28T10:00:00Z' });
      if (mode === 'store_then_drop_reply') throw new TypeError('Network request failed');
      return new Response(JSON.stringify({ drink: drinks.get(body.clientEventId), replayed }), { status: replayed ? 200 : 201 });
    }
    if (path === '/intake') {
      if (!water.has(body.clientEventId)) water.set(body.clientEventId, { id: water.size + 1, oz: body.ozAmount });
      if (mode === 'store_then_drop_reply') throw new TypeError('Network request failed');
      const ounces = [...water.values()].reduce((sum, row) => sum + row.oz, 0);
      return new Response(
        JSON.stringify({
          userState: { ...defaultUserState, unitsConsumedToday: water.size, ozConsumedToday: ounces, lastIntakeTime: new Date().toISOString(), intakeEvents: [] },
          log: { id: water.get(body.clientEventId)!.id, loggedAt: new Date().toISOString() },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response('{}', { status: 404 });
  });
  return {
    drinks,
    water,
    requests,
    handler,
    set: (m: Mode) => { mode = m; },
    /** Ounces the scored rail has counted: what HydroState would be computed from. */
    ouncesCounted: () => [...water.values()].reduce((sum, row) => sum + row.oz, 0),
  };
}

function setup(ctx: Partial<OneBreathContext> = {}) {
  const owners: OneBreathOwners = {
    commitMoment: vi.fn(async (m) => m),
    lockIn: vi.fn(async (commit) => commit()) as OneBreathOwners['lockIn'],
    // As the screen does: an id only when the write landed, nothing when it did not.
    logWater: async (oz) => {
      try {
        const saved = await postIntakeLog(defaultUserState as unknown as UserState, { fluidType: 'water', ozAmount: oz, entrySource: 'manual' });
        return `intake-${saved.log.id}`;
      } catch {
        return null;
      }
    },
    undoWater: vi.fn(async () => true),
    recordDrink: postRecordedDrink,
    moments: () => [],
    command: () => ({ id: 'cmd-1', action: 'Drink 12 oz of water.' }),
    now: () => Date.now(),
  };
  const host: ConversationHost = {
    context: () => ({ nowIso: new Date(Date.now()).toISOString(), social: false, momentInWindow: false, learningOn: false, interpreterReachable: true, networkUp: true, ...ctx }),
    owners,
    openScreen: () => true,
  };
  const c = createOneBreathConversation(host);
  const view = () => {
    const s = c.getSnapshot();
    return conversationView(s.entries, s, { state: s.session });
  };
  const steps = () => view().items.flatMap((i) => (i.kind === 'step' ? [i.line.label] : []));
  const shown = () => JSON.stringify(view().items);
  /** Says it, lets the six seconds pass, and waits for the owner's answer. */
  const log = async (words: string) => {
    c.send(say(words));
    await vi.advanceTimersByTimeAsync(6_100);
    await c.settled();
  };
  return { c, steps, shown, log };
}

let server: ReturnType<typeof fakeServer>;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  server = fakeServer();
  vi.stubGlobal('fetch', server.handler);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('a drink that is not water (the drink log, which cannot move HydroState)', () => {
  it('the server stored it but the reply was lost: saying it again saves nothing new', async () => {
    const t = setup();
    server.set('store_then_drop_reply');
    await t.log('Log a 12 oz coffee');
    expect(t.steps()).toEqual(['Not confirmed']);
    expect(t.shown()).toContain('It may not have saved.');
    expect(t.shown()).not.toMatch(/Saved once|Nothing was saved/);
    expect(server.drinks.size).toBe(1);

    server.set('ok');
    await t.log('Log a 12 oz coffee');
    expect(t.steps()).toEqual(['Not confirmed', 'Logged']);
    expect(server.drinks.size).toBe(1);
    expect(server.requests.map((r) => r.key)).toEqual([server.requests[0]!.key, server.requests[0]!.key]);
  });

  it('no connection, a server error, a lost reply, then a connection: still one row', async () => {
    const t = setup();
    for (const mode of ['unreachable', 'error_500', 'store_then_drop_reply', 'unreachable'] as const) {
      server.set(mode);
      await t.log('Had a 12 oz Celsius');
    }
    expect(t.steps()).toEqual(['Not confirmed', 'Not confirmed', 'Not confirmed', 'Not confirmed']);
    server.set('ok');
    await t.log('Had a 12 oz Celsius');
    expect(t.steps().slice(-1)).toEqual(['Logged']);
    expect(server.drinks.size).toBe(1);
    expect(new Set(server.requests.map((r) => r.key)).size).toBe(1);
    expect(server.water.size).toBe(0);
  });

  it('it never reached the server: it is saved once when the connection is back', async () => {
    const t = setup();
    server.set('unreachable');
    await t.log('Drank a 20 oz Gatorade');
    expect(server.drinks.size).toBe(0);
    server.set('ok');
    await t.log('Drank a 20 oz Gatorade');
    expect(server.drinks.size).toBe(1);
  });

  it('two drinks really drunk, each answered, are two rows', async () => {
    const t = setup();
    await t.log('Log a 12 oz coffee');
    await t.log('Log a 12 oz coffee');
    expect(t.steps()).toEqual(['Logged', 'Logged']);
    expect(server.drinks.size).toBe(2);
  });

  it('an unanswered drink never holds up or doubles a different one', async () => {
    const t = setup();
    server.set('store_then_drop_reply');
    await t.log('Log a 12 oz coffee');
    server.set('ok');
    await t.log('Drank a 20 oz Gatorade');
    await t.log('Log a 12 oz coffee');
    expect(server.drinks.size).toBe(2);
    expect([...server.drinks.values()].map((d) => d.categoryId).sort()).toEqual(['coffee', 'sports_drink']);
  });
});

describe('water (the scored rail: the only drink that can move HydroState)', () => {
  const water = { undoAfterLog: (categoryId: string) => categoryId === 'water' };
  const logWater = async (t: ReturnType<typeof setup>) => {
    t.c.send(say('Log 16 oz of water'));
    await t.c.settled();
  };

  it('the server counted it but the reply was lost: saying it again counts nothing more', async () => {
    const t = setup(water);
    server.set('store_then_drop_reply');
    await logWater(t);
    expect(t.steps()).toEqual(['Not logged']);
    expect(server.ouncesCounted()).toBe(16);

    server.set('ok');
    await logWater(t);
    expect(t.steps()).toEqual(['Not logged', 'Logged']);
    expect(server.water.size).toBe(1);
    expect(server.ouncesCounted()).toBe(16);
    expect(server.requests[1]!.key).toBe(server.requests[0]!.key);
    expect(server.requests[0]!.key).toMatch(/^cid-/);
  });

  it('three attempts with no usable answer, then one that lands: counted once', async () => {
    const t = setup(water);
    for (const mode of ['unreachable', 'error_500', 'store_then_drop_reply'] as const) {
      server.set(mode);
      await logWater(t);
    }
    server.set('ok');
    await logWater(t);
    expect(server.ouncesCounted()).toBe(16);
    expect(new Set(server.requests.map((r) => r.key)).size).toBe(1);
    expect(t.steps().filter((s) => s === 'Logged')).toHaveLength(1);
  });

  it('two glasses really drunk, each answered, count twice', async () => {
    const t = setup(water);
    await logWater(t);
    await logWater(t);
    expect(server.ouncesCounted()).toBe(32);
  });

  it('a different amount after an unanswered one is its own drink', async () => {
    const t = setup(water);
    server.set('store_then_drop_reply');
    await logWater(t);
    server.set('ok');
    t.c.send(say('Log 8 oz of water'));
    await t.c.settled();
    expect(server.ouncesCounted()).toBe(24);
  });
});

describe('alcohol stays refused, with or without a connection', () => {
  it('this test process is a store-like build', () => {
    expect(ageRestrictedDrinksAvailable()).toBe(false);
  });

  it.each(['ok', 'unreachable', 'store_then_drop_reply', 'error_500'] as const)(
    'server %s: a scanned alcohol product is refused before any request, every time it is tried',
    async (mode) => {
      const t = setup();
      server.set(mode);
      for (let attempt = 0; attempt < 3; attempt += 1) {
        t.c.send({ kind: 'scan', barcode: '0001', product: BEER });
        t.c.send(tap('log'));
        await vi.advanceTimersByTimeAsync(6_100);
        await t.c.settled();
      }
      expect(server.requests).toEqual([]);
      expect(server.drinks.size).toBe(0);
      expect(server.water.size).toBe(0);
      // Refused outright, so it is plainly "Not logged", never "may not have saved".
      expect(t.steps()).toEqual(['Not logged', 'Not logged', 'Not logged']);
      expect(t.shown()).toContain('Nothing was saved.');
      expect(t.shown()).not.toMatch(/may not have saved|Saved once|"Logged"/);
    },
  );

  it('saying it is still "not counted", with nothing sent and nothing logged', async () => {
    const t = setup({ socialAvailable: false });
    server.set('unreachable');
    await t.log('Had two beers');
    server.set('ok');
    await t.log('Had two beers');
    expect(server.requests).toEqual([]);
    expect(t.steps()).toEqual([]);
    expect(t.shown()).toContain('Alcohol isn’t counted toward HydroState, so nothing was logged.');
    expect(t.shown()).not.toMatch(/Social/);
  });

  it('a refused alcohol entry does not disturb a real drink logged after it', async () => {
    const t = setup();
    t.c.send({ kind: 'scan', barcode: '0001', product: BEER });
    t.c.send(tap('log'));
    await vi.advanceTimersByTimeAsync(6_100);
    await t.log('Log a 12 oz coffee');
    expect(t.steps()).toEqual(['Not logged', 'Logged']);
    expect([...server.drinks.values()].map((d) => d.categoryId)).toEqual(['coffee']);
  });
});

describe('a message in Social One Breath has no owner yet, so it is never shown as sent', () => {
  const social = { social: true };

  it('after "send it" and the five seconds the step reads "Not sent", and nothing was requested', async () => {
    const t = setup(social);
    t.c.send(say("Let Annette know I'm heading home"));
    t.c.send(say('send it'));
    await vi.advanceTimersByTimeAsync(5_100);
    await t.c.settled();
    expect(t.steps()).toEqual(['Not sent']);
    expect(t.shown()).toContain('Nothing was sent.');
    expect(t.shown()).not.toMatch(/"Sent"|Sent once|Sent to/);
    expect(server.requests).toEqual([]);
    expect(t.c.getSnapshot().session.outbox[0]).toMatchObject({ state: 'unknown', attempted: true });
  });

  it('Retry asks again and is refused again: still not sent, still no request', async () => {
    const t = setup(social);
    t.c.send(say("Let Annette know I'm heading home"));
    t.c.send(say('send it'));
    await vi.advanceTimersByTimeAsync(5_100);
    await t.c.settled();
    t.c.send(tap('retry'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Not sent', 'Not sent']);
    expect(server.requests).toEqual([]);
  });

  it('Undo inside the five seconds: no step at all, because nothing was asked of anyone', async () => {
    const t = setup(social);
    t.c.send(say("Let Annette know I'm heading home"));
    t.c.send(say('send it'));
    expect(t.c.getSnapshot().session.outbox[0]!.state).toBe('pending');
    await vi.advanceTimersByTimeAsync(1_500);
    t.c.send(tap('undo'));
    await vi.advanceTimersByTimeAsync(10_000);
    await t.c.settled();
    expect(t.steps()).toEqual([]);
    expect(t.c.getSnapshot().session.outbox[0]!.state).toBe('cancelled');
  });

  it('a share is refused the same way and reads "Not shared"', async () => {
    const t = setup(social);
    t.c.send(say("Share tonight's plan with Brandon"));
    t.c.send(say('share it'));
    await t.c.settled();
    expect(t.steps()).toEqual(['Not shared']);
    expect(t.shown()).not.toMatch(/"Shared"|Shared once|Shared the plan/);
    expect(t.c.getSnapshot().session.shared).toEqual([]);
  });
});
