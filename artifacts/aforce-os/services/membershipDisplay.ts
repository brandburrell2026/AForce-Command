/**
 * membershipDisplay — what the app may SAY about a member's plan.
 *
 * One pure function behind every membership label (Profile panel, Manage
 * Plan), so the surfaces cannot disagree and none of them prints a raw
 * status. It reads the subscription record and decides nothing about access:
 * gating stays in featureFlags/subscriptionGate.
 *
 * Rules:
 *   - The free tier has no subscription. It is labelled FREE, never ACTIVE
 *     and never CANCELED, and it has no renewal date.
 *   - CANCELED appears only when the server reported a cancellation. On the
 *     free tier that is said as a sentence (the paid plan ended), since the
 *     free plan itself was not canceled.
 *   - A date is shown only for a paid plan the server reports as live, and
 *     only the date the server supplied.
 */

import type { UserSubscription } from '../types/subscription';
import { PLAN_BY_ID } from '../data/subscriptionPlans';

export type MembershipBadge =
  | 'free'
  | 'active'
  | 'trial'
  | 'past_due'
  | 'paused'
  | 'canceled'
  | 'inactive';

export type MembershipTone = 'positive' | 'info' | 'warning' | 'critical' | 'neutral';

/** `free` = on the free plan; `paid_plan_ended` = free because a paid plan ended. */
export type MembershipNote = 'free' | 'paid_plan_ended' | null;

export interface MembershipDisplay {
  badge: MembershipBadge;
  tone: MembershipTone;
  note: MembershipNote;
  /** End of the current paid period as the server reported it, else null. */
  periodEndIso: string | null;
  /** True when the plan costs nothing, so billing rows have nothing to show. */
  isFreePlan: boolean;
}

export function isFreePlan(sub: Pick<UserSubscription, 'planId'>): boolean {
  const plan = PLAN_BY_ID[sub.planId];
  // An id the catalog does not know grants nothing, so it reads as free.
  return !plan || !(plan.priceMonthly > 0);
}

export function membershipDisplay(sub: UserSubscription): MembershipDisplay {
  if (isFreePlan(sub)) {
    return {
      badge: 'free',
      tone: 'neutral',
      note: sub.status === 'canceled' ? 'paid_plan_ended' : 'free',
      periodEndIso: null,
      isFreePlan: true,
    };
  }
  const live = { note: null, isFreePlan: false, periodEndIso: periodEnd(sub) } as const;
  const ended = { note: null, isFreePlan: false, periodEndIso: null } as const;
  switch (sub.status) {
    case 'active':   return { badge: 'active',   tone: 'positive', ...live };
    case 'trialing': return { badge: 'trial',    tone: 'info',     ...live };
    case 'past_due': return { badge: 'past_due', tone: 'warning',  ...live };
    case 'paused':   return { badge: 'paused',   tone: 'warning',  ...ended };
    case 'canceled': return { badge: 'canceled', tone: 'critical', ...ended };
    default:         return { badge: 'inactive', tone: 'neutral',  ...ended };
  }
}

function periodEnd(sub: UserSubscription): string | null {
  const iso = sub.billing?.nextRenewalAt;
  return typeof iso === 'string' && Number.isFinite(Date.parse(iso)) ? iso : null;
}

/** i18n key (under `profile.v2`) for each badge. */
export const MEMBERSHIP_BADGE_KEY: Record<MembershipBadge, string> = {
  free: 'profile.v2.status_free',
  active: 'profile.v2.status_active',
  trial: 'profile.v2.status_trial',
  past_due: 'profile.v2.status_past_due',
  paused: 'profile.v2.status_paused',
  canceled: 'profile.v2.status_canceled',
  inactive: 'profile.v2.status_inactive',
};
