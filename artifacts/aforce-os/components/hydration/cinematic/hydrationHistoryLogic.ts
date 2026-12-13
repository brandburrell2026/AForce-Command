/**
 * Hydration · History bars (prototype: Week / Month). Pure functions.
 *
 * Week is the calendar week that holds today, Sunday to Saturday, so the days
 * still to come are on the chart as empty slots, as in the prototype. Month is
 * the last 30 days. A day with nothing recorded draws a short empty stub and is
 * not flagged as missed. Nothing here changes intake, the target or a score.
 */
export type HistoryRange = 'Week' | 'Month';

export interface HistoryDayInput {
  /** YYYY-MM-DD, the server's day key. */
  date: string;
  /** Ounces at the end of that day; null when nothing was recorded. */
  oz: number | null;
}

export interface HistoryBar {
  date: string;
  /** Narrow weekday letter for the Week view; '' in the Month view. */
  label: string;
  oz: number | null;
  /** 0–1 of the chart height. */
  height: number;
  isToday: boolean;
  metTarget: boolean;
  /** A Moment falls on this day. */
  hasMoment: boolean;
}

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function dayKey(d: Date): string {
  const p = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The dates the chart covers, oldest first. */
export function historyDates(today: Date, range: HistoryRange): Date[] {
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (range === 'Week') {
    const sunday = new Date(base.getFullYear(), base.getMonth(), base.getDate() - base.getDay());
    return Array.from({ length: 7 }, (_, i) => new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i));
  }
  return Array.from({ length: 30 }, (_, i) => new Date(base.getFullYear(), base.getMonth(), base.getDate() - 29 + i));
}

export function historyBars(
  days: readonly HistoryDayInput[],
  targetOz: number,
  today: Date,
  todayOz: number,
  range: HistoryRange,
  momentDays: ReadonlySet<string> = new Set(),
): HistoryBar[] {
  const byDate = new Map(days.map((d) => [d.date, d.oz] as const));
  const todayKey = dayKey(today);
  const dates = historyDates(today, range);
  const values = dates.map((d) => {
    const key = dayKey(d);
    if (key === todayKey) return todayOz;
    if (key > todayKey) return null; // still to come
    return byDate.get(key) ?? null;
  });
  const target = Number.isFinite(targetOz) && targetOz > 0 ? targetOz : 0;
  // The tallest bar or the target line, whichever is higher, fills the chart.
  const top = Math.max(target * 1.15, ...values.map((v) => (v != null && Number.isFinite(v) ? v : 0)), 1);
  return dates.map((d, i) => {
    const key = dayKey(d);
    const raw = values[i];
    const oz = raw != null && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
    return {
      date: key,
      label: range === 'Week' ? LETTERS[d.getDay()]! : '',
      oz,
      height: oz == null ? 0 : Math.max(0.04, Math.min(1, oz / top)),
      isToday: key === todayKey,
      metTarget: oz != null && target > 0 && oz >= target,
      hasMoment: momentDays.has(key),
    };
  });
}

/** Where the dashed target line sits, 0–1 from the bottom. */
export function historyTargetLine(bars: readonly HistoryBar[], targetOz: number): number {
  const top = Math.max(targetOz * 1.15, ...bars.map((b) => b.oz ?? 0), 1);
  return targetOz > 0 ? Math.min(1, targetOz / top) : 0;
}

/** Cells in one History column (prototype: 16). */
export const HISTORY_SEGMENTS = 16;

/** How many of a column's cells are lit. A day with anything recorded lights at least one. */
export function historyLitCells(bar: HistoryBar): number {
  if (bar.oz == null) return 0;
  return Math.max(1, Math.min(HISTORY_SEGMENTS, Math.round(bar.height * HISTORY_SEGMENTS)));
}

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const pad3 = (n: number): string => String(n).padStart(3, '0');

function parseDayKey(key: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/**
 * The one line above the chart for the day the member tapped (prototype:
 * "WED · 042 OZ · 044% · MOMENT"). A day still to come reads "NO DATA YET"; a
 * past day with nothing on the books says so plainly and is not called missed.
 */
export function historyReadout(bar: HistoryBar, targetOz: number, today: Date, range: HistoryRange): string {
  const d = parseDayKey(bar.date);
  const day = d == null ? bar.date : range === 'Week' ? WEEKDAYS[d.getDay()]! : `${MONTHS[d.getMonth()]!} ${d.getDate()}`;
  const parts = [day];
  if (bar.oz == null) {
    parts.push(bar.date > dayKey(today) ? 'NO DATA YET' : 'NOTHING RECORDED');
  } else {
    parts.push(`${pad3(bar.oz)} OZ`);
    if (Number.isFinite(targetOz) && targetOz > 0) parts.push(`${pad3(Math.round((bar.oz / targetOz) * 100))}%`);
  }
  if (bar.hasMoment) parts.push('MOMENT');
  return parts.join(' \u00b7 ');
}

/** The same day in full words, for a screen reader. */
export function historySpoken(bar: HistoryBar, today: Date): string {
  const d = parseDayKey(bar.date);
  const day = d == null ? bar.date : `${WEEKDAYS[d.getDay()]!.charAt(0)}${WEEKDAYS[d.getDay()]!.slice(1).toLowerCase()}, ${MONTHS[d.getMonth()]!.charAt(0)}${MONTHS[d.getMonth()]!.slice(1).toLowerCase()} ${d.getDate()}`;
  const amount = bar.oz == null ? (bar.date > dayKey(today) ? 'no data yet' : 'nothing recorded') : `${bar.oz} ounces`;
  return `${day}, ${amount}${bar.hasMoment ? ', a Moment' : ''}`;
}
