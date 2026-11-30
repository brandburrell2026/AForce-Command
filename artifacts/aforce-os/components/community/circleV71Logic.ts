/**
 * Circles tab, Founder demo v7.1 layout (slice S6, docs/visual-parity/v7-1),
 * as pure functions.
 *
 * Decisions (Brandon, 2026-11-29):
 * - The tab leads with the Moments your Circle members shared with you. A
 *   share carries only a title and a start time (`CircleMomentShare`), so a
 *   card says exactly that and who shared it: no venue, no "at the table"
 *   counts, no Accept/Decline (members join with a code).
 * - The sharing line is the true one: a share never carries "Made it back".
 */
import type { CircleMomentShare } from '@/services/circleMomentSharingService';
import { momentWhenShort } from '@/components/moments/cinematic/momentsCinematicLogic';

export interface SharedMomentCard {
  id: string;
  title: string;
  /** "Today · 7:30 PM · from Jordan" */
  sub: string;
}

/** Shares from today on, soonest first. A share from someone no longer in the Circle is not shown. */
export function sharedMomentCards(
  shares: readonly CircleMomentShare[],
  members: ReadonlyArray<{ userId: string; name: string }>,
  now: Date,
): SharedMomentCard[] {
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const names = new Map(members.map((m) => [m.userId, m.name]));
  return shares
    .filter((s) => names.has(s.sourceUserId))
    .filter((s) => {
      const at = Date.parse(s.startsAt);
      return Number.isFinite(at) && at >= dayStart;
    })
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .map((s) => ({ id: s.id, title: s.title, sub: `${momentWhenShort(s.startsAt, now)} · from ${names.get(s.sourceUserId)}` }));
}

export const CIRCLES_TITLE = 'Circles';
export const CIRCLES_LINE = 'Prepare together. Make it back together.';
// The sharing line lives on the screen (CircleScreenV4), word for word.
