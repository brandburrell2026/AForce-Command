/**
 * Home (cinematic) — the words on the screen, as pure functions.
 *
 * Reference: App Spec v1.8.2, Part 2 · Home ("Home (cinematic, Nov 6)") and
 * Appendix G §3 · Home, with the layout taken from the "Every tab, one system."
 * prototype, restyled to Founder demo v7.1 (docs/visual-parity/v7-1, slice S1).
 * Every value here comes from the member's real data. Nothing is taken from
 * either prototype's sample data.
 */
import type { Moment } from '@/types/moments';
import { afSky } from '@/theme/afTokens';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Wed · Nov 4" — the small date line above the greeting. */
export function homeDateLine(now: Date): string {
  return `${WEEKDAY_SHORT[now.getDay()]} · ${MONTH_SHORT[now.getMonth()]} ${now.getDate()}`;
}

/** "Good morning" before noon, "Good afternoon" until 5 PM, then "Good evening". */
export function homeGreetingWord(now: Date): 'Good morning' | 'Good afternoon' | 'Good evening' {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** "Good evening, Brandon." — or "Good evening." when the name is unknown. */
export function homeGreeting(now: Date, firstName?: string | null): string {
  const name = (firstName ?? '').trim();
  return name ? `${homeGreetingWord(now)}, ${name}.` : `${homeGreetingWord(now)}.`;
}

/** "10:00 AM" in the member's own time zone. */
export function homeClock(d: Date): string {
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h % 12 === 0 ? 12 : h % 12}:${m < 10 ? `0${m}` : m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Device-versus-server clock skew allowed before a stamp counts as the future. */
export const STAMP_FUTURE_TOLERANCE_MS = 2 * 60 * 1000;

/**
 * When something happened, said so it cannot be mistaken for today:
 * "6:12 PM" today, "yesterday, 10:27 PM", "Dec 26" before that (with the year
 * once it differs). Days are the member's own calendar days on this device,
 * never UTC days. Null (say nothing) when the time is absent, unreadable or
 * ahead of the clock: a time that has not happened yet is never shown.
 */
export function homeStamp(at: Date | null | undefined, now: Date): string | null {
  const days = stampDaysAgo(at, now);
  if (days == null || !at) return null;
  if (days === 0) return homeClock(at);
  if (days === 1) return `yesterday, ${homeClock(at)}`;
  const monthDay = `${MONTH_SHORT[at.getMonth()]} ${at.getDate()}`;
  return at.getFullYear() === now.getFullYear() ? monthDay : `${monthDay}, ${at.getFullYear()}`;
}

/**
 * Whole calendar days, on this device, between `at` and today: 0 is today.
 * Null when `at` is absent, unreadable or further ahead of the clock than
 * skew allows. A time inside the skew allowance has just happened, so it
 * counts as today and keeps its own reading.
 */
function stampDaysAgo(at: Date | null | undefined, now: Date): number | null {
  if (!(at instanceof Date)) return null;
  const t = at.getTime();
  const n = now.getTime();
  if (!Number.isFinite(t) || t <= 0 || !Number.isFinite(n)) return null;
  if (t - n > STAMP_FUTURE_TOLERANCE_MS) return null;
  const days = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()) /
      86400000,
  );
  return Math.max(0, days);
}

/** True when `at` is a real time on the member's current calendar day. */
export function isStampToday(at: Date | null | undefined, now: Date): boolean {
  return stampDaysAgo(at, now) === 0;
}

/**
 * "updated 6:12 PM" only when the last log is from today. An older one reads
 * "last logged yesterday, 10:27 PM" / "last logged Dec 26", so yesterday's
 * time never sits beside today's total as if it were today's. Null when there
 * is no honest time to give.
 */
export function lastLoggedPhrase(lastLoggedAt: Date | null | undefined, now: Date): string | null {
  const stamp = homeStamp(lastLoggedAt, now);
  if (stamp == null) return null;
  return isStampToday(lastLoggedAt, now) ? `updated ${stamp}` : `last logged ${stamp}`;
}

/**
 * The newest confirmed log's own time: the source for every "updated" line.
 * Read from the events themselves, not `lastIntakeTime`, which is filled with
 * the current time when the server has none. Unreadable times are skipped.
 * Null when nothing is logged.
 */
export function latestLoggedAt(
  events: ReadonlyArray<{ loggedAt: Date | string | number | null | undefined }> | null | undefined,
): Date | null {
  let newest: number | null = null;
  for (const e of events ?? []) {
    if (e?.loggedAt == null) continue;
    const t = new Date(e.loggedAt).getTime();
    if (!Number.isFinite(t) || t <= 0) continue;
    if (newest == null || t > newest) newest = t;
  }
  return newest == null ? null : new Date(newest);
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Today · 6:30 PM", "Tomorrow · 10:00 AM", "Thursday · 10:00 AM", "Nov 21 · 9:00 AM". */
export function homeMomentWhen(startAtIso: string, now: Date): string {
  const start = new Date(startAtIso);
  if (Number.isNaN(start.getTime())) return '';
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime() - dayStart.getTime()) / 86400000);
  const day = sameDay(start, now)
    ? 'Today'
    : sameDay(start, tomorrow)
      ? 'Tomorrow'
      : days > 1 && days < 7
        ? WEEKDAY_LONG[start.getDay()]
        : `${MONTH_SHORT[start.getMonth()]} ${start.getDate()}`;
  return `${day} · ${homeClock(start)}`;
}

/** A Moment is sealed once the member has sealed its plan and not cancelled it. */
export function isMomentSealed(moment: Pick<Moment, 'preparation'>): boolean {
  const p = moment.preparation;
  return Boolean(p && p.sealedAtIso && !p.cancelledAtIso);
}

export interface HomeMomentHeroModel {
  /** "Today · 2:00 PM · 8 min" — when, and how long when the Moment has an end. */
  eyebrow: string;
  title: string;
  status: string;
  /** The one button under the hero. Names what it really opens. */
  actionLabel: string;
  /** Where the button goes: the Moment's own screen, or One Breath to plan the first one. */
  target: 'moment' | 'one-breath';
  momentId?: string;
}

/** Copy for the first-run / nothing-planned hero (spec Part 2 · Home). */
export const HOME_EMPTY_HERO: HomeMomentHeroModel = {
  eyebrow: 'Welcome to AFORCE',
  title: 'Ready when you are.',
  status: 'Your first plan takes one breath.',
  actionLabel: 'Plan a Moment',
  target: 'one-breath',
};

/** "8 min", "1 hr", "1 hr 30 min". Empty when there is no end, or it is not after the start, or it runs past a day. */
export function homeMomentLength(startAtIso: string, endAtIso?: string): string {
  if (!endAtIso) return '';
  const ms = new Date(endAtIso).getTime() - new Date(startAtIso).getTime();
  if (!Number.isFinite(ms) || ms <= 0 || ms > 86400000) return '';
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return rest ? `${h} hr ${rest} min` : `${h} hr`;
}

export function homeMomentHero(
  moment: Moment | null | undefined,
  now: Date,
  privateLabel: string,
): HomeMomentHeroModel {
  if (!moment) return HOME_EMPTY_HERO;
  const sealed = isMomentSealed(moment);
  const length = homeMomentLength(moment.startAtIso, moment.endAtIso);
  const when = homeMomentWhen(moment.startAtIso, now);
  return {
    eyebrow: length ? `${when} · ${length}` : when,
    title: moment.masked ? privateLabel : moment.title,
    status: sealed ? 'Sealed' : 'Not prepared yet',
    actionLabel: sealed ? 'See my plan' : 'Prepare it',
    target: 'moment',
    momentId: moment.id,
  };
}

export interface HomeStatusLine {
  left: string;
  right: string;
}

/**
 * The one status line at the top of the next-move panel. Hidden when there is
 * nothing planned (the prototype hides it for a new member).
 */
export function homeStatusLine(
  upcoming: readonly Pick<Moment, 'preparation' | 'startAtIso'>[],
  next: Pick<Moment, 'preparation' | 'startAtIso'> | null | undefined,
): HomeStatusLine | null {
  if (!next) return null;
  const toPlan = upcoming.filter((m) => !isMomentSealed(m)).length;
  if (isMomentSealed(next)) {
    return { left: 'Plan sealed', right: `Next · ${homeClock(new Date(next.startAtIso))}` };
  }
  return { left: `${toPlan || 1} ${(toPlan || 1) === 1 ? 'Moment' : 'Moments'} to plan`, right: 'Not sealed' };
}

/**
 * "42 of 96 oz · updated 6:12 PM", or "0 of 96 oz · last logged yesterday,
 * 10:27 PM" when the last log is not from today. The time is dropped when
 * nothing is logged or the time cannot be trusted.
 */
export function homeIntakeNote(consumedOz: number, targetOz: number, lastLoggedAt: Date | null, now: Date): string {
  const consumed = Number.isFinite(consumedOz) ? Math.max(0, Math.round(consumedOz)) : 0;
  const base = `${consumed} of ${targetOz} oz`;
  const phrase = lastLoggedPhrase(lastLoggedAt, now);
  return phrase ? `${base} · ${phrase}` : base;
}

export type HomeEvidence = 'pending' | 'building' | 'ready';

export interface HomeRingModel {
  /** 0–1 arc. */
  progress: number;
  /** Centre text: the number, or an em dash while collecting. */
  value: string;
  /** Small label under it; empty draws none (the v7.1 intake ring). */
  label: 'HydroState' | 'Collecting' | '';
}

/**
 * The ring shows the member's HydroState (0–100) from the scoring engine. With
 * limited evidence it shows "Collecting" and no number — never a red 0
 * (Appendix G §3 · Home). The score itself is not computed or changed here.
 */
export function homeRing(evidence: HomeEvidence, score: number): HomeRingModel {
  if (evidence !== 'ready' || !Number.isFinite(score)) {
    return { progress: 0, value: '—', label: 'Collecting' };
  }
  const s = Math.max(0, Math.min(100, Math.round(score)));
  return { progress: s / 100, value: String(s), label: 'HydroState' };
}

/**
 * D1 (docs/visual-parity/v7-1 §5): which number the Home ring shows. Founder
 * demo v7.1 shows today's intake as a percentage of the target; the HydroState
 * word lives on the Hydration tab. This is the one place to flip it back.
 */
export type HomeRingSource = 'intake' | 'hydrostate';
export const HOME_RING_SOURCE: HomeRingSource = 'intake';

/**
 * Today's intake as a share of today's target: "44%". The arc stops at full;
 * the number does not (a member past their target sees "112%"). With no usable
 * target it shows an em dash, never a made-up percentage.
 */
export function homeIntakeRing(consumedOz: number, targetOz: number): HomeRingModel {
  if (!Number.isFinite(targetOz) || targetOz <= 0) return { progress: 0, value: '—', label: '' };
  const consumed = Number.isFinite(consumedOz) ? Math.max(0, consumedOz) : 0;
  const pct = Math.round((consumed / targetOz) * 100);
  return { progress: Math.min(1, consumed / targetOz), value: `${pct}%`, label: '' };
}

/** What VoiceOver reads for the ring. */
export function homeRingA11yLabel(source: HomeRingSource, ring: HomeRingModel): string {
  if (source === 'intake') return ring.value === '—' ? "Today's water. No target yet." : `Today's water, ${ring.value} of your target`;
  return ring.label === 'Collecting' ? 'HydroState. Collecting.' : `HydroState ${ring.value} out of 100`;
}

/** "Wednesday · Travel" from the itinerary's own departure date (YYYY-MM-DD), against the member's calendar today. */
export function homeTravelEyebrow(departureDate: string, now: Date): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(departureDate);
  if (!m) return 'Travel';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((d.getTime() - today.getTime()) / 86400000);
  const day =
    days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days > 1 && days < 7 ? WEEKDAY_LONG[d.getDay()] : `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`;
  return `${day} · Travel`;
}

/** "09:40" (24-hour, the itinerary's local time) → "9:40 AM". Unchanged if it is not HH:MM. */
export function homeTravelClock(hhmm: string): string {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) return hhmm;
  const h = Number(m[1]);
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Sat · Dec 13 · 6:45 AM" — the date and clock line above the greeting. */
export function homeDateClockLine(now: Date): string {
  return `${homeDateLine(now)} · ${homeClock(now)}`;
}

export type HomeTempUnit = 'F' | 'C';

/** The reading Home needs from the city climate service; nothing else is shown. */
export interface HomeWeatherReading {
  city: string;
  tempF: number;
  condition: 'clear' | 'cloudy' | 'rain' | 'humid' | 'dry' | 'storm';
  source: 'live' | 'mock';
}

export interface HomeWeatherModel {
  /** "74°F" or "23°C". */
  temp: string;
  /** "Fort Lauderdale · Clear", or just "Clear" when the city is not known. */
  rest: string;
  /** True only when the reading is the demo-build sample, never a live one. */
  sample: boolean;
}

const CONDITION_WORD: Record<HomeWeatherReading['condition'], string> = {
  clear: 'Clear',
  cloudy: 'Cloudy',
  rain: 'Rain',
  humid: 'Humid',
  dry: 'Dry',
  storm: 'Storms',
};

/** The service's stand-in when the place has no name; not a city, so it is not shown. */
const UNNAMED_PLACE = 'Your area';

/**
 * The weather pill. Null when there is no reading (location not allowed, no
 * network): Home then shows no weather at all rather than a guess.
 */
export function homeWeather(reading: HomeWeatherReading | null | undefined, unit: HomeTempUnit): HomeWeatherModel | null {
  if (!reading || !Number.isFinite(reading.tempF)) return null;
  const temp = unit === 'C' ? `${Math.round(((reading.tempF - 32) * 5) / 9)}°C` : `${Math.round(reading.tempF)}°F`;
  const city = reading.city && reading.city !== UNNAMED_PLACE ? reading.city : '';
  const word = CONDITION_WORD[reading.condition] ?? '';
  return { temp, rest: [city, word].filter(Boolean).join(' · '), sample: reading.source === 'mock' };
}

/** How many of the member's Moments start on the member's calendar today. */
export function homeMomentsToday(moments: readonly Pick<Moment, 'startAtIso'>[], now: Date): number {
  return moments.filter((m) => {
    const start = new Date(m.startAtIso);
    return !Number.isNaN(start.getTime()) && sameDay(start, now);
  }).length;
}

export interface HomeRevealModel {
  /** Quiet lines, in order. Each is a fact the app holds; a missing fact has no line. */
  lines: string[];
  /** The closing line. */
  closing: string;
}

/**
 * The opening reveal: the weather where it is known, how many Moments start
 * today, and one closing line. With nothing planned today it says so plainly.
 */
export function homeReveal(weather: HomeWeatherModel | null, momentsToday: number): HomeRevealModel {
  const lines: string[] = [];
  if (weather) lines.push([weather.rest, weather.temp].filter(Boolean).join(' · '));
  if (momentsToday > 0) lines.push(momentsToday === 1 ? '1 Moment today' : `${momentsToday} Moments today`);
  return { lines, closing: momentsToday > 0 ? 'Your day is ready' : 'Ready when you are' };
}

// ── The second Home slice (app prototype, approved 2026-12-13) ──────────────

/** What the sky over the hero photograph is doing. */
export type HomeSkyMode = 'sun' | 'heat' | 'rain' | 'dusk' | 'night' | 'cloud';

/**
 * The sky follows facts only: a real rain or cloud reading, a real hot
 * reading at midday, and otherwise the member's own clock. With no weather
 * reading it is the time of day alone.
 */
export function homeSkyMode(now: Date, reading?: Pick<HomeWeatherReading, 'condition' | 'tempF'> | null): HomeSkyMode {
  const h = now.getHours();
  if (reading && (reading.condition === 'rain' || reading.condition === 'storm')) return 'rain';
  if (h >= 20 || h < 5) return 'night';
  if (h >= 17) return 'dusk';
  if (reading?.condition === 'cloudy') return 'cloud';
  if (reading && Number.isFinite(reading.tempF) && reading.tempF >= 90 && h >= 10) return 'heat';
  return 'sun';
}

/** The colour wash over the photograph, from the sky tokens: [top colour, clear colour, where it clears (0–1)]. */
export const HOME_SKY_TINT: Record<HomeSkyMode, readonly [string, string, number]> = afSky.tint;

export interface HomeBodyInput {
  /** Hours asleep last night, from the connected source. */
  sleepHours?: number | null;
  restingHeartRate?: number | null;
  hrvMs?: number | null;
  stepsToday?: number | null;
}

export interface HomeBodyRow {
  key: 'sleep' | 'heart' | 'hrv' | 'steps';
  name: string;
  value: string;
}

const positive = (n: number | null | undefined): n is number => n != null && Number.isFinite(n) && n > 0;

/**
 * The readings on "Your body · now": only the ones the connected source
 * really reported. No reading, no row; no rows, no card. Nothing is compared
 * with a "usual", because the app holds no personal baseline.
 */
export function homeBodyRows(input: HomeBodyInput): HomeBodyRow[] {
  const rows: HomeBodyRow[] = [];
  if (positive(input.sleepHours)) {
    const total = Math.round(input.sleepHours * 60);
    rows.push({ key: 'sleep', name: 'Sleep last night', value: `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, '0')}m` });
  }
  if (positive(input.restingHeartRate)) rows.push({ key: 'heart', name: 'Resting heart rate', value: `${Math.round(input.restingHeartRate)} bpm` });
  if (positive(input.hrvMs)) rows.push({ key: 'hrv', name: 'Heart rate variability', value: `${Math.round(input.hrvMs)} ms` });
  if (positive(input.stepsToday)) rows.push({ key: 'steps', name: 'Steps today', value: Math.round(input.stepsToday).toLocaleString('en-US') });
  return rows;
}

/** "Apple Health · synced 6:42 AM" (or "synced yesterday, 6:42 AM" / "synced Dec 9"), or just the source, or nothing. */
export function homeBodySource(label: string | undefined, fetchedAtMs: number | null | undefined, now: Date): string {
  if (!label) return '';
  const stamp = fetchedAtMs ? homeStamp(new Date(fetchedAtMs), now) : null;
  return stamp ? `${label} · synced ${stamp}` : label;
}

/** The next-move panel's source line: "Apple Health · 6:42 AM", dated when it is not from today. */
export function homeSourceLine(label: string | undefined, fetchedAtMs: number | null | undefined, now: Date): string | undefined {
  if (!label) return label;
  const stamp = fetchedAtMs ? homeStamp(new Date(fetchedAtMs), now) : null;
  return stamp ? `${label} · ${stamp}` : label;
}

export interface HomeScanTile {
  key: 'scan' | 'skin';
  title: string;
  detail: string;
  icon: string;
  route: '/scan' | '/skinia';
}

/** The Scan row: only scans this build really has. */
export function homeScanTiles(opts: { skin: boolean }): HomeScanTile[] {
  const tiles: HomeScanTile[] = [{ key: 'scan', title: 'HydroScan', detail: 'Scan a drink', icon: 'camera', route: '/scan' }];
  if (opts.skin) tiles.unshift({ key: 'skin', title: 'Skin check', detail: 'Skin Intelligence', icon: 'smile', route: '/skinia' });
  return tiles;
}

/** The weekly card. It opens the weekly report; it is not a slideshow and does not say it is. */
export const HOME_WEEK_CARD = {
  eyebrow: 'Your week',
  title: 'Your week, in one report.',
  detail: 'What improved, what needs attention, next week',
} as const;
