/**
 * Sprint 006 — the "updated" time on Home and Hydration tells the truth.
 *
 * Build 245 showed "0 of 96 oz · updated 10:27 PM" at noon: last night's log
 * time printed as a bare clock beside today's empty total, with no date. These
 * tests hold every such line to the newest confirmed log's own time, dated
 * whenever it is not from today, and silent when it cannot be trusted.
 *
 * Offline and synthetic: fixed clocks, made-up events, no network, no store.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  STAMP_FUTURE_TOLERANCE_MS,
  homeBodySource,
  homeIntakeNote,
  homeSourceLine,
  homeStamp,
  isStampToday,
  lastLoggedPhrase,
  latestLoggedAt,
} from '@/components/home/cinematic/homeCinematicLogic';
import { hydrationHero } from '../cinematic/hydrationCinematicLogic';
import { hydroStateCard, todayRows } from '../hydrationV71Logic';

/** Local wall-clock constructor: month is 1-based. */
const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi);

const NOON = at(2026, 12, 28, 12, 0);
const LAST_NIGHT = at(2026, 12, 27, 22, 27);
const THIS_MORNING = at(2026, 12, 28, 9, 5);

const card = (lastLoggedAt: Date | null, now: Date) =>
  hydroStateCard({ evidence: 'established', level: 'BALANCED', lastLoggedAt, hasConnectedSignals: false, now }).sourceLine;

describe('the build 245 report: last night\u2019s log at noon with zero today', () => {
  it('Home never prints last night\u2019s time as a bare "updated" clock', () => {
    const note = homeIntakeNote(0, 96, LAST_NIGHT, NOON);
    expect(note).toBe('0 of 96 oz · last logged yesterday, 10:27 PM');
    expect(note).not.toMatch(/updated/);
  });
  it('the Hydration HydroState card says the same thing', () => {
    expect(card(LAST_NIGHT, NOON)).toBe(
      "From your confirmed logs and AFORCE's rules · last logged yesterday, 10:27 PM. An estimate, not a medical measure.",
    );
  });
  it('the Hydration target hero does not offer it as today\u2019s estimate', () => {
    expect(hydrationHero(0, 96, LAST_NIGHT, false, NOON).sourceLine).toBe(
      'Nothing logged yet today · last logged yesterday, 10:27 PM',
    );
  });
  it('Home and Hydration give the same words for the same log', () => {
    const phrase = lastLoggedPhrase(LAST_NIGHT, NOON)!;
    expect(homeIntakeNote(0, 96, LAST_NIGHT, NOON)).toContain(phrase);
    expect(card(LAST_NIGHT, NOON)).toContain(phrase);
    expect(hydrationHero(0, 96, LAST_NIGHT, false, NOON).sourceLine).toContain(phrase);
  });
});

describe('a log from today keeps the plain clock', () => {
  it('reads "updated" with the time on all three lines', () => {
    expect(homeIntakeNote(18, 96, THIS_MORNING, NOON)).toBe('18 of 96 oz · updated 9:05 AM');
    expect(card(THIS_MORNING, NOON)).toContain('· updated 9:05 AM.');
    expect(hydrationHero(18, 96, THIS_MORNING, false, NOON).sourceLine).toBe('Estimated from what you logged · 9:05 AM');
  });
  it('holds from the first minute of the day to the last', () => {
    expect(homeStamp(at(2026, 12, 28, 0, 0), at(2026, 12, 28, 23, 59))).toBe('12:00 AM');
    expect(isStampToday(at(2026, 12, 28, 0, 0), at(2026, 12, 28, 23, 59))).toBe(true);
  });
});

describe('previous days', () => {
  it('one minute across midnight is already yesterday', () => {
    expect(homeStamp(at(2026, 12, 27, 23, 59), at(2026, 12, 28, 0, 0))).toBe('yesterday, 11:59 PM');
    expect(isStampToday(at(2026, 12, 27, 23, 59), at(2026, 12, 28, 0, 0))).toBe(false);
  });
  it('older than yesterday gives the date, not a clock that could be any day', () => {
    expect(homeStamp(at(2026, 12, 26, 22, 27), NOON)).toBe('Dec 26');
    expect(homeIntakeNote(0, 96, at(2026, 12, 20, 8, 0), NOON)).toBe('0 of 96 oz · last logged Dec 20');
    expect(card(at(2026, 12, 20, 8, 0), NOON)).toContain('· last logged Dec 20.');
  });
  it('a different year is named', () => {
    expect(homeStamp(at(2025, 12, 30, 8, 0), at(2026, 1, 3, 12, 0))).toBe('Dec 30, 2025');
  });
  it('yesterday across a month and a year boundary is still yesterday', () => {
    expect(homeStamp(at(2026, 12, 31, 21, 0), at(2027, 1, 1, 7, 0))).toBe('yesterday, 9:00 PM');
  });
  it('a total the server still counts today, with an older newest log, is dated too', () => {
    expect(hydrationHero(24, 96, LAST_NIGHT, false, NOON).sourceLine).toBe(
      'Estimated from what you logged · last logged yesterday, 10:27 PM',
    );
    expect(homeIntakeNote(24, 96, LAST_NIGHT, NOON)).toBe('24 of 96 oz · last logged yesterday, 10:27 PM');
  });
});

describe('future times are never shown', () => {
  const ahead = (ms: number) => new Date(NOON.getTime() + ms);
  it('a time well ahead of the clock gives no time at all', () => {
    for (const future of [ahead(STAMP_FUTURE_TOLERANCE_MS + 1), ahead(3 * 60 * 60 * 1000), at(2026, 12, 29, 9, 0), at(2031, 1, 1)]) {
      expect(homeStamp(future, NOON)).toBeNull();
      expect(lastLoggedPhrase(future, NOON)).toBeNull();
      expect(homeIntakeNote(12, 96, future, NOON)).toBe('12 of 96 oz');
      expect(card(future, NOON)).toBe("From your confirmed logs and AFORCE's rules. An estimate, not a medical measure.");
      expect(hydrationHero(12, 96, future, false, NOON).sourceLine).toBe('Estimated from what you logged');
      expect(hydrationHero(0, 96, future, false, NOON).sourceLine).toBe('Nothing logged yet today.');
    }
  });
  it('a log seconds ahead of a lagging screen clock is today, with its own time', () => {
    const justNow = ahead(45 * 1000);
    expect(homeStamp(justNow, NOON)).toBe('12:00 PM');
    expect(lastLoggedPhrase(justNow, NOON)).toBe('updated 12:00 PM');
  });
  it('skew just before midnight does not turn a new log into "tomorrow"', () => {
    const now = at(2026, 12, 28, 23, 59);
    const overMidnight = new Date(now.getTime() + 90 * 1000);
    expect(isStampToday(overMidnight, now)).toBe(true);
    expect(homeStamp(overMidnight, now)).toBe('12:00 AM');
  });
  it('a future newest log is not replaced by an older one', () => {
    const newest = latestLoggedAt([{ loggedAt: THIS_MORNING }, { loggedAt: ahead(5 * 60 * 60 * 1000) }]);
    expect(homeIntakeNote(12, 96, newest, NOON)).toBe('12 of 96 oz');
  });
});

describe('absent and unreadable times', () => {
  it('no time, no claim', () => {
    for (const none of [null, undefined, new Date(Number.NaN), new Date(0), new Date(-5)]) {
      expect(homeStamp(none, NOON)).toBeNull();
      expect(isStampToday(none, NOON)).toBe(false);
      expect(lastLoggedPhrase(none, NOON)).toBeNull();
    }
    expect(homeIntakeNote(0, 96, null, NOON)).toBe('0 of 96 oz');
    expect(homeIntakeNote(0, 96, new Date(Number.NaN), NOON)).toBe('0 of 96 oz');
    expect(card(null, NOON)).toBe("From your confirmed logs and AFORCE's rules. An estimate, not a medical measure.");
    expect(hydrationHero(0, 96, null, false, NOON).sourceLine).toBe('Nothing logged yet today.');
  });
  it('an amount with no usable time is not called "nothing logged"', () => {
    expect(hydrationHero(42, 96, null, false, NOON).sourceLine).toBe('Estimated from what you logged');
  });
  it('an unreadable clock gives no time either', () => {
    expect(homeStamp(THIS_MORNING, new Date(Number.NaN))).toBeNull();
  });
});

describe('the source is the newest confirmed log itself', () => {
  it('takes the newest readable log, whatever order they arrive in', () => {
    const newest = latestLoggedAt([
      { loggedAt: LAST_NIGHT },
      { loggedAt: THIS_MORNING.toISOString() },
      { loggedAt: at(2026, 12, 26, 8, 0).getTime() },
    ]);
    expect(newest?.getTime()).toBe(THIS_MORNING.getTime());
  });
  it('nothing logged, or nothing readable, is null', () => {
    expect(latestLoggedAt([])).toBeNull();
    expect(latestLoggedAt(null)).toBeNull();
    expect(latestLoggedAt(undefined)).toBeNull();
    expect(latestLoggedAt([{ loggedAt: 'not a date' }, { loggedAt: null }, { loggedAt: 0 }, { loggedAt: new Date(Number.NaN) }])).toBeNull();
  });
  it('unreadable entries do not hide a real one', () => {
    expect(latestLoggedAt([{ loggedAt: 'not a date' }, { loggedAt: LAST_NIGHT }])?.getTime()).toBe(LAST_NIGHT.getTime());
  });
  it('both screens read it from the logs, not from the scoring field that defaults to now', () => {
    const read = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');
    const home = read('editorial/home/EditorialHomeScreen.tsx');
    const hydration = read('hydration/HydrationScreenV2.tsx');
    expect(home).toContain('lastLoggedAt={latestLoggedAt(userState.intakeEvents)}');
    expect(hydration).toContain('const lastLoggedAt = latestLoggedAt(intakeEvents);');
    expect(home).not.toMatch(/lastLoggedAt=\{[^}]*lastIntakeTime/);
    expect(hydration).not.toMatch(/new Date\(userState\.lastIntakeTime\)/);
  });
  it('agrees with the Today list: a log dated yesterday is not in today\u2019s rows', () => {
    const events = [{ id: 'e1', oz: 16, loggedAt: LAST_NIGHT, title: 'Water' }];
    expect(todayRows({ water: events, saved: [], now: NOON })).toEqual([]);
    expect(isStampToday(latestLoggedAt(events), NOON)).toBe(false);
  });
});

describe('stale connected-source times on Home', () => {
  const sync = (y: number, mo: number, d: number, h: number, mi: number) => at(y, mo, d, h, mi).getTime();
  it('today keeps the clock', () => {
    expect(homeBodySource('Apple Health', sync(2026, 12, 28, 6, 42), NOON)).toBe('Apple Health · synced 6:42 AM');
    expect(homeSourceLine('Apple Health', sync(2026, 12, 28, 6, 42), NOON)).toBe('Apple Health · 6:42 AM');
  });
  it('an older sync is dated', () => {
    expect(homeBodySource('Apple Health', sync(2026, 12, 27, 6, 42), NOON)).toBe('Apple Health · synced yesterday, 6:42 AM');
    expect(homeBodySource('Apple Health', sync(2026, 12, 9, 6, 42), NOON)).toBe('Apple Health · synced Dec 9');
    expect(homeSourceLine('Apple Health', sync(2026, 12, 27, 6, 42), NOON)).toBe('Apple Health · yesterday, 6:42 AM');
    expect(homeSourceLine('Apple Health', sync(2026, 12, 9, 6, 42), NOON)).toBe('Apple Health · Dec 9');
  });
  it('absent, zero and future sync times leave only the source name', () => {
    for (const bad of [null, undefined, 0, Number.NaN, sync(2026, 12, 29, 6, 42)]) {
      expect(homeBodySource('Apple Health', bad, NOON)).toBe('Apple Health');
      expect(homeSourceLine('Apple Health', bad, NOON)).toBe('Apple Health');
    }
    expect(homeBodySource(undefined, sync(2026, 12, 28, 6, 42), NOON)).toBe('');
    expect(homeSourceLine(undefined, sync(2026, 12, 28, 6, 42), NOON)).toBeUndefined();
  });
});

describe('days are the member\u2019s own, not UTC', () => {
  const original = process.env.TZ;
  afterEach(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });
  // 03:27 UTC on Dec 28 is still Dec 27 in New York and Los Angeles, and
  // already Dec 28 everywhere east of Greenwich.
  const LOGGED = '2026-12-28T03:27:00Z';

  it('New York: same UTC date, but last night locally', () => {
    process.env.TZ = 'America/New_York';
    const now = new Date('2026-12-28T17:00:00Z'); // noon
    expect(homeIntakeNote(0, 96, new Date(LOGGED), now)).toBe('0 of 96 oz · last logged yesterday, 10:27 PM');
  });
  it('Los Angeles: the same instant reads 7:27 PM yesterday', () => {
    process.env.TZ = 'America/Los_Angeles';
    const now = new Date('2026-12-28T20:00:00Z'); // noon
    expect(homeIntakeNote(0, 96, new Date(LOGGED), now)).toBe('0 of 96 oz · last logged yesterday, 7:27 PM');
  });
  it('London: the same instant is early this morning', () => {
    process.env.TZ = 'Europe/London';
    const now = new Date('2026-12-28T12:00:00Z');
    expect(homeIntakeNote(16, 96, new Date(LOGGED), now)).toBe('16 of 96 oz · updated 3:27 AM');
  });
  it('Tokyo: an earlier UTC date that is already today locally', () => {
    process.env.TZ = 'Asia/Tokyo';
    const now = new Date('2026-12-28T03:00:00Z'); // noon Dec 28
    expect(homeIntakeNote(16, 96, new Date('2026-12-27T23:30:00Z'), now)).toBe('16 of 96 oz · updated 8:30 AM');
  });
  it('a travelled member sees the log in the zone the phone is in now', () => {
    process.env.TZ = 'Pacific/Honolulu';
    const now = new Date('2026-12-28T22:00:00Z'); // noon
    expect(homeIntakeNote(0, 96, new Date(LOGGED), now)).toBe('0 of 96 oz · last logged yesterday, 5:27 PM');
  });
  it('the short and long days around a clock change are still one day each', () => {
    process.env.TZ = 'America/New_York';
    // Spring forward, Mar 14 2027 (23-hour day); fall back, Nov 7 2027 (25-hour day).
    expect(homeStamp(new Date(2027, 2, 13, 22, 27), new Date(2027, 2, 14, 12, 0))).toBe('yesterday, 10:27 PM');
    expect(homeStamp(new Date(2027, 2, 14, 9, 0), new Date(2027, 2, 14, 23, 30))).toBe('9:00 AM');
    expect(homeStamp(new Date(2027, 10, 6, 22, 27), new Date(2027, 10, 7, 12, 0))).toBe('yesterday, 10:27 PM');
    expect(homeStamp(new Date(2027, 10, 5, 22, 27), new Date(2027, 10, 7, 12, 0))).toBe('Nov 5');
  });
});
