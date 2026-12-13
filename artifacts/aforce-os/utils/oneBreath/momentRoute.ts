/**
 * Where tapping a Moment goes (pure).
 *
 * A Moment the member has sealed has a plan, and everything that follows a
 * sealed plan lives in One Breath: the plan itself, Lock In, Quiet, "Made it
 * back" and the one-question Replay. Opened by id, One Breath shows the
 * screen that Moment is at. So a sealed Moment, whether it is waiting, live
 * or the member is back from it, opens there.
 *
 * A Moment that is not sealed keeps its own screen, as does every Moment in a
 * build without One Breath planning. A cancelled Moment has nothing to open
 * in One Breath; its route redirects.
 *
 * Decides nothing about the Moment and writes nothing.
 */
import type { Moment } from '@/types/moments';

export type MomentHref = `/moment/${string}` | { pathname: '/one-breath'; params: { momentId: string } };

type Routed = Pick<Moment, 'preparation'>;

export function momentOpensInOneBreath(
  moment: Routed | null | undefined,
  /** `preparationPreviewEnabled()`: the build has One Breath planning and its Moment screens. */
  oneBreathPlanning: boolean,
): boolean {
  const p = moment?.preparation;
  return oneBreathPlanning && !!p && !!p.sealedAtIso && !p.cancelledAtIso;
}

export function momentHref(id: string, moment: Routed | null | undefined, oneBreathPlanning: boolean): MomentHref {
  return momentOpensInOneBreath(moment, oneBreathPlanning) ? { pathname: '/one-breath', params: { momentId: id } } : `/moment/${id}`;
}
