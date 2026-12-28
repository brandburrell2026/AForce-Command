import { MOMENT_OPEN_PLAN_STALE_AFTER_HOURS } from "@/config/hydroStateModel";
import type { Moment, MomentPreparation } from "@/types/moments";

/** Terminal outcomes on the existing Moment. Cancellation is not a return,
 * completion, check-in, or permission to resume expired advice. */
export function preparationClosed(
  preparation: MomentPreparation | undefined,
): boolean {
  return !!(preparation?.returnedAtIso || preparation?.cancelledAtIso);
}

/** Only a known, valid end closes an unconfirmed candidate. Never guess an
 * event length, end Quiet on a clock, or manufacture a Return/check-in. */
export function unconfirmedPreparationExpired(
  moment: Pick<Moment, "startAtIso" | "endAtIso" | "preparation">,
  nowMs: number,
): boolean {
  const start = Date.parse(moment.startAtIso);
  const end = Date.parse(moment.endAtIso ?? "");
  return (
    !moment.preparation?.sealedAtIso &&
    Number.isFinite(nowMs) &&
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    end > start &&
    end <= nowMs
  );
}

const OPEN_PLAN_STALE_MS = MOMENT_OPEN_PLAN_STALE_AFTER_HOURS * 3_600_000;

/**
 * When an open plan that was never closed stops being shown as open: a full
 * day after the latest of its start, a known valid end, and Lock In. NaN when
 * none of those can be read, so a plan with no readable time is never dropped.
 */
export function openPlanStaleAtMs(
  moment: Pick<Moment, "startAtIso" | "endAtIso" | "preparation">,
): number {
  const start = Date.parse(moment.startAtIso);
  const end = Date.parse(moment.endAtIso ?? "");
  const lockedIn = Date.parse(moment.preparation?.lockedInAtIso ?? "");
  const anchors = [
    start,
    Number.isFinite(start) && end > start ? end : NaN,
    lockedIn,
  ].filter(Number.isFinite);
  return anchors.length ? Math.max(...anchors) + OPEN_PLAN_STALE_MS : NaN;
}

/**
 * True for a plan left open long after its Moment: never returned from, never
 * cancelled, and more than a day past. A screen stops showing it as the open
 * plan. This reads the saved Moment and a clock and writes nothing: no Return,
 * no cancellation and no check-in is recorded, and the Moment stays in the
 * store exactly as it was saved. A Moment that runs overnight is not stale.
 * An unreadable clock or time is never stale.
 */
export function openPlanStale(
  moment: Pick<Moment, "startAtIso" | "endAtIso" | "preparation">,
  nowMs: number,
): boolean {
  if (preparationClosed(moment.preparation)) return false;
  const staleAt = openPlanStaleAtMs(moment);
  return Number.isFinite(nowMs) && Number.isFinite(staleAt) && nowMs >= staleAt;
}

/** A closed preparation keeps its original terminal outcome. Private Replay
 * feedback can change without reopening Quiet or fabricating another outcome. */
export function preparationTransitionAllowed(
  before: MomentPreparation | undefined,
  after: MomentPreparation | undefined,
): boolean {
  if (after?.returnedAtIso && after.cancelledAtIso) return false;
  if (!preparationClosed(before)) return true;
  return (
    !!after &&
    after.returnedAtIso === before?.returnedAtIso &&
    after.cancelledAtIso === before?.cancelledAtIso
  );
}
