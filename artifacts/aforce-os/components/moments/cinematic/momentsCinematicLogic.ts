/**
 * Moments tab (cinematic) — the words on the screen, as pure functions.
 *
 * Reference: the approved prototype's Moments tab — a hero for the next (or
 * live) Moment, the status line, "Plan a Moment · say it", then Upcoming and
 * Done as hairline rows. Real Moments only; nothing from the sample data.
 */
import type { Moment } from '@/types/moments';
import { homeClock, isMomentSealed } from '@/components/home/cinematic/homeCinematicLogic';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Today · 7:30 PM", "Tomorrow · 10:00 AM", "Sat · 3:00 PM", "Dec 4 · 9:00 AM". */
export function momentWhenShort(startAtIso: string, now: Date): string {
  const start = new Date(startAtIso);
  if (Number.isNaN(start.getTime())) return '';
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round(
    (new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime() - dayStart.getTime()) / 86400000,
  );
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const day = sameDay(start, now)
    ? 'Today'
    : sameDay(start, tomorrow)
      ? 'Tomorrow'
      : days > -7 && days < 7
        ? WEEKDAY_SHORT[start.getDay()]
        : `${MONTH_SHORT[start.getMonth()]} ${start.getDate()}`;
  return `${day} · ${homeClock(start)}`;
}

/** A Moment is done once the member has returned from it or cancelled it. */
export function isMomentDone(moment: Pick<Moment, 'preparation'>): boolean {
  const p = moment.preparation;
  return Boolean(p && (p.returnedAtIso || p.cancelledAtIso));
}

/** A sealed Moment whose start has passed and that is not yet done is live. */
export function isMomentLive(moment: Pick<Moment, 'preparation' | 'startAtIso'>, now: Date): boolean {
  return isMomentSealed(moment) && !isMomentDone(moment) && Date.parse(moment.startAtIso) <= now.getTime();
}

/**
 * The Moments tab's list: every Moment from the start of today onward, soonest
 * first, cancelled ones left out. There is no far limit, so a Moment planned
 * for Saturday is on the tab on Tuesday (founder ruling 2026-12-13, Brandon).
 * Display only: recommendations and reminders keep their own 24-hour horizon.
 */
export function listedMoments(moments: readonly Moment[], nowIso: string): Moment[] {
  const dayStart = new Date(nowIso);
  if (Number.isNaN(dayStart.getTime())) return [];
  dayStart.setHours(0, 0, 0, 0);
  return [...moments]
    .filter((m) => {
      const t = Date.parse(m.startAtIso);
      return !m.preparation?.cancelledAtIso && Number.isFinite(t) && t >= dayStart.getTime();
    })
    .sort((a, b) => Date.parse(a.startAtIso) - Date.parse(b.startAtIso));
}

export interface MomentRowModel {
  id: string;
  title: string;
  sub: string;
  pill: 'Sealed' | 'Plan' | 'Done' | null;
  /** v7.1 (S5): drawn as the red sealed dot. */
  sealed?: boolean;
}

export interface MomentsModel {
  hero: { eyebrow: string; title: string; sub: string } | null;
  /** Sealed Moments that have started and are not finished: shown first, as "Now". */
  live: MomentRowModel[];
  upcoming: MomentRowModel[];
  done: MomentRowModel[];
}

export const MOMENTS_EMPTY_HERO = {
  eyebrow: 'Life happens in Moments',
  title: 'Your first Moment',
  sub: 'One breath to plan it.',
};

function title(m: Moment, privateLabel: string): string {
  return m.masked ? privateLabel : m.title;
}

export function momentsModel(moments: readonly Moment[], now: Date, privateLabel: string): MomentsModel {
  const sorted = [...moments].sort((a, b) => Date.parse(a.startAtIso) - Date.parse(b.startAtIso));
  const nowMs = now.getTime();
  const done = sorted.filter((m) => isMomentDone(m));
  const live = sorted.filter((m) => isMomentLive(m, now));
  const upcoming = sorted.filter((m) => !isMomentDone(m) && Date.parse(m.startAtIso) > nowMs);
  const lead = live[0] ?? upcoming[0] ?? null;

  const hero = lead
    ? {
        eyebrow: `${live[0] ? 'Now' : 'Next'} · ${momentWhenShort(lead.startAtIso, now)}`,
        title: title(lead, privateLabel),
        sub: isMomentSealed(lead) ? 'Sealed' : 'Not prepared yet',
      }
    : null;

  return {
    hero,
    live: live.map((m) => ({
      id: m.id,
      title: title(m, privateLabel),
      // What the store holds, in the Quiet screen's own words: locked in, or sealed and waiting.
      sub: `Started ${homeClock(new Date(m.startAtIso))} · ${m.preparation?.lockedInAtIso ? 'Locked in' : 'Sealed'}`,
      pill: 'Sealed' as const,
      sealed: true,
    })),
    upcoming: upcoming.map((m) => {
      const sealed = isMomentSealed(m);
      return {
        id: m.id,
        title: title(m, privateLabel),
        // v7.1 (S5): the demo's rows — when, and "· Sealed" once sealed.
        sub: sealed ? `${momentWhenShort(m.startAtIso, now)} · Sealed` : momentWhenShort(m.startAtIso, now),
        pill: sealed ? 'Sealed' : 'Plan',
        sealed,
      };
    }),
    done: done
      .slice()
      .reverse()
      .map((m) => {
        const p = m.preparation!;
        const skipped = p.replay === 'skipped';
        const replayed = p.replay != null && !skipped;
        const state = p.cancelledAtIso
          ? 'Cancelled'
          : skipped
            ? 'Replay skipped'
            : replayed
              ? 'Replay done'
              : 'Replay ready';
        return {
          id: m.id,
          title: title(m, privateLabel),
          sub: `${momentWhenShort(m.startAtIso, now)} · ${state}`,
          pill: replayed ? 'Done' : null,
        };
      }),
  };
}
