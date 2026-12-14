/** Hydration · History bars. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  HISTORY_SEGMENTS,
  dayKey,
  historyBars,
  historyDates,
  historyLitCells,
  historyReadout,
  historySpoken,
  historyTargetLine,
} from '../cinematic/hydrationHistoryLogic';

// Wednesday 18 Nov 2026; its calendar week is Sun 15 – Sat 21.
const today = new Date(2026, 10, 18, 19, 0);
const days = [
  { date: '2026-11-14', oz: 70 },
  { date: '2026-11-15', oz: 98 },
  { date: '2026-11-16', oz: 102 },
  { date: '2026-11-17', oz: 91 },
  { date: '2026-11-18', oz: 10 },
];

describe('history bars — week', () => {
  const bars = historyBars(days, 96, today, 42, 'Week', new Set(['2026-11-16', '2026-11-18', '2026-11-20']));

  it('is the calendar week, Sunday to Saturday, with the days still to come', () => {
    expect(bars.map((b) => b.label).join('')).toBe('SMTWTFS');
    expect(bars.map((b) => b.date)).toEqual(historyDates(today, 'Week').map(dayKey));
    expect(bars[0]!.date).toBe('2026-11-15');
    expect(bars[6]!.date).toBe('2026-11-21');
  });

  it("today uses the live total, not the server's last snapshot", () => {
    expect(bars[3]).toMatchObject({ isToday: true, oz: 42 });
  });

  it('days still to come are empty, never filled from data', () => {
    const future = historyBars([...days, { date: '2026-11-19', oz: 500 }], 96, today, 42, 'Week');
    expect(future.slice(4).every((b) => b.oz === null && b.height === 0)).toBe(true);
  });

  it('marks the days that reached the starting target', () => {
    expect(bars.map((b) => b.metTarget)).toEqual([true, true, false, false, false, false, false]);
  });

  it('marks the days that have a Moment, including ones still to come', () => {
    expect(bars.map((b) => b.hasMoment)).toEqual([false, true, false, true, false, true, false]);
  });

  it('still draws the whole week when past totals are unavailable', () => {
    const none = historyBars([], 96, today, 42, 'Week');
    expect(none).toHaveLength(7);
    expect(none[3]).toMatchObject({ isToday: true, oz: 42 });
    expect(none.filter((b) => b.oz !== null)).toHaveLength(1);
  });

  it('bars never exceed the chart, even far above the target', () => {
    const tall = historyBars([], 96, today, 262, 'Week');
    expect(tall[3]!.height).toBeLessThanOrEqual(1);
    expect(historyTargetLine(tall, 96)).toBeLessThan(0.5);
  });
});

describe('history bars — month', () => {
  it('is the last 30 days ending today, with no letters', () => {
    const m = historyBars(days, 96, today, 42, 'Month');
    expect(m).toHaveLength(30);
    expect(m[29]).toMatchObject({ date: '2026-11-18', isToday: true, oz: 42 });
    expect(m[25]).toMatchObject({ date: '2026-11-14', oz: 70 });
    expect(m.every((b) => b.label === '')).toBe(true);
  });
});

describe('the History section', () => {
  const src = readFileSync(join(__dirname, '..', 'cinematic', 'HydrationHistory.tsx'), 'utf8');
  const screen = readFileSync(join(__dirname, '..', 'HydrationScreenV2.tsx'), 'utf8');
  it('only reads, and never hides itself', () => {
    expect(src).toContain('fetchJournalRollups(30)');
    expect(src).not.toMatch(/postJson|logIntake|putJson|deleteJson/);
    expect(src).not.toContain('return null;');
  });
  it('the Hydration tab always offers the way to history, under no setting', () => {
    // D10 (2026-11-29) took the chart off the tab; the 2026-12-13 ruling
    // (Brandon) brought it back. The row to the full history never left.
    const block = screen.slice(screen.indexOf('<HydrationV71'), screen.indexOf('</AFScreen>'));
    expect(block).toContain('<HydrationHistory targetOz={userState.ozTarget} todayOz={confirmedOz} momentDays={momentDays} />');
    expect(block).toContain("onHistory={() => router.push('/performance-signal')}");
    expect(block).not.toMatch(/pauseStreakDisplay|gentleHydrationMode/);
  });
  it('red is used only for the Moment mark; missed days are not flagged', () => {
    expect(src.match(/af\.red\b/g) ?? []).toHaveLength(1);
    expect(src).toContain('momentMark');
    expect(src).not.toContain('af.redText');
  });
  it('carries the demo footnote', () => {
    expect(src).toContain("Red marks are Moments. Missed days aren't flagged.");
  });
});

describe('the read-out for the day the member tapped', () => {
  const week = historyBars(days, 96, today, 42, 'Week', new Set(['2026-11-16', '2026-11-18', '2026-11-20']));
  const month = historyBars(days, 96, today, 42, 'Month');
  it('today: weekday, ounces, percent of the starting target, and its Moment', () => {
    expect(historyReadout(week[3]!, 96, today, 'Week')).toBe('WED · 042 OZ · 044% · MOMENT');
  });
  it('a past day over the target reads its true percent', () => {
    expect(historyReadout(week[1]!, 96, today, 'Week')).toBe('MON · 102 OZ · 106% · MOMENT');
    expect(historyReadout(week[0]!, 96, today, 'Week')).toBe('SUN · 098 OZ · 102%');
  });
  it('a day still to come has no data yet; it is never called missed', () => {
    expect(historyReadout(week[4]!, 96, today, 'Week')).toBe('THU · NO DATA YET');
    expect(historyReadout(week[5]!, 96, today, 'Week')).toBe('FRI · NO DATA YET · MOMENT');
  });
  it('a past day with nothing on the books says only that', () => {
    const empty = month.find((b) => b.date === '2026-11-10')!;
    expect(historyReadout(empty, 96, today, 'Month')).toBe('NOV 10 · NOTHING RECORDED');
    expect(historyReadout(empty, 96, today, 'Month')).not.toMatch(/miss|behind|fail/i);
  });
  it('the month names the date', () => {
    expect(historyReadout(month[29]!, 96, today, 'Month')).toBe('NOV 18 · 042 OZ · 044%');
  });
  it('with no target there is no percent', () => {
    expect(historyReadout(week[3]!, 0, today, 'Week')).toBe('WED · 042 OZ · MOMENT');
  });
  it('is spoken in full words', () => {
    expect(historySpoken(week[3]!, today)).toBe('Wed, Nov 18, 42 ounces, a Moment');
    expect(historySpoken(week[4]!, today)).toBe('Thu, Nov 19, no data yet');
  });
});

describe('column cells', () => {
  const week = historyBars(days, 96, today, 42, 'Week');
  it('an empty day lights none; any recorded amount lights at least one; never more than the column holds', () => {
    expect(historyLitCells(week[4]!)).toBe(0);
    expect(historyLitCells(historyBars([], 96, today, 1, 'Week')[3]!)).toBe(1);
    for (const b of historyBars(days, 96, today, 900, 'Week')) expect(historyLitCells(b)).toBeLessThanOrEqual(HISTORY_SEGMENTS);
  });
  it('a bigger day lights more cells', () => {
    expect(historyLitCells(week[1]!)).toBeGreaterThan(historyLitCells(week[3]!));
  });
});

describe('the chart is tapped by day, with no red but the Moment mark', () => {
  const src = readFileSync(join(__dirname, '..', 'cinematic', 'HydrationHistory.tsx'), 'utf8');
  it('each column selects its own day and the read-out announces it', () => {
    expect(src).toContain('onPress={() => onSelect(b.date)}');
    expect(src).toContain('accessibilityLiveRegion="polite"');
    expect(src).toContain('historyReadout(shown, targetOz, now, range)');
  });
  it('today is read out until another day on the chart is tapped', () => {
    expect(src).toContain('bars.find((b) => b.date === picked) ?? bars.find((b) => b.isToday)');
  });
});
