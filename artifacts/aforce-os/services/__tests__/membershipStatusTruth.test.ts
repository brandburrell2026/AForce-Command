/**
 * Sprint 006 — what the app says about a member's plan, and when an
 * entitlement answer may be applied.
 *
 * Offline and synthetic: no network, no database, no real account. Every
 * subscription here is built from the cold-start seed plus a hand-written
 * server answer.
 *
 * The defect: the server answers `status: "none"` for an account that has
 * never had a subscription, the client turned every status it did not
 * recognise into `canceled`, and Profile printed "AForce Core · CANCELED"
 * for a member who had cancelled nothing.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { defaultSubscription } from '@/services/subscriptionService';
import {
  __resetEntitlementSyncForTests,
  applyEntitlement,
  cachedSubscriptionMayHydrate,
  createEntitlementRequestLedger,
  normalizeStatus,
  noteServerEntitlementApplied,
  sameEntitlement,
  type EntitlementResponse,
} from '@/services/entitlementSync';
import { MEMBERSHIP_BADGE_KEY, membershipDisplay } from '@/services/membershipDisplay';
import { advanceAuthSessionEpoch, getAuthSessionEpoch } from '@/services/authSessionEpoch';
import { gate, hasFeature } from '@/featureFlags/subscriptionGate';

const PAID_FEATURE = 'metabolic_readiness'; // needs 'athlete'
const PERIOD_END = '2027-03-01T00:00:00.000Z';
const ROOT = join(__dirname, '..', '..');

function answer(over: Partial<EntitlementResponse>): EntitlementResponse {
  return { planId: 'core', status: 'none', currentPeriodEnd: null, stripeCustomerId: null, ...over };
}
const seed = () => defaultSubscription(false);

describe('a member with no subscription is not shown as canceled', () => {
  it('server "none" stays "none"', () => {
    expect(normalizeStatus('none')).toBe('none');
    expect(applyEntitlement(seed(), answer({})).status).toBe('none');
  });

  it('a status the client does not know is "none", never "canceled"', () => {
    for (const raw of ['incomplete', 'inactive', 'unpaid', '', 'CANCELED', null, undefined, 7]) {
      expect(normalizeStatus(raw)).toBe('none');
    }
  });

  it('free tier with no subscription reads FREE', () => {
    const shown = membershipDisplay(applyEntitlement(seed(), answer({})));
    expect(shown.badge).toBe('free');
    expect(shown.note).toBe('free');
    expect(shown.periodEndIso).toBeNull();
    expect(MEMBERSHIP_BADGE_KEY[shown.badge]).toBe('profile.v2.status_free');
  });

  it('the cold-start seed reads FREE too, so the label does not change when the answer lands', () => {
    expect(membershipDisplay(seed()).badge).toBe('free');
  });

  it('the free tier is never labelled ACTIVE or CANCELED, whatever the status', () => {
    for (const status of ['active', 'trialing', 'past_due', 'paused', 'canceled', 'none'] as const) {
      const shown = membershipDisplay({ ...seed(), status });
      expect(shown.badge).toBe('free');
      expect(shown.periodEndIso).toBeNull();
    }
  });
});

describe('a real cancellation is still reported', () => {
  it('server "canceled" is carried through unchanged', () => {
    expect(applyEntitlement(seed(), answer({ status: 'canceled' })).status).toBe('canceled');
  });

  it('downgraded to free after a cancellation: FREE, with the reason said plainly', () => {
    const shown = membershipDisplay(applyEntitlement(seed(), answer({ status: 'canceled' })));
    expect(shown.badge).toBe('free');
    expect(shown.note).toBe('paid_plan_ended');
  });

  it('a canceled paid plan reads CANCELED, shows no renewal date and unlocks nothing', () => {
    const sub = applyEntitlement(
      seed(),
      answer({ planId: 'athlete', status: 'canceled', currentPeriodEnd: PERIOD_END }),
    );
    const shown = membershipDisplay(sub);
    expect(shown.badge).toBe('canceled');
    expect(shown.tone).toBe('critical');
    expect(shown.periodEndIso).toBeNull();
    expect(gate(sub, PAID_FEATURE).allowed).toBe(false);
  });
});

describe('paid plans: label, date and access agree', () => {
  it('active: ACTIVE, the server period end, and access', () => {
    const sub = applyEntitlement(
      seed(),
      answer({ planId: 'athlete', status: 'active', currentPeriodEnd: PERIOD_END }),
    );
    const shown = membershipDisplay(sub);
    expect(shown.badge).toBe('active');
    expect(shown.periodEndIso).toBe(PERIOD_END);
    expect(gate(sub, PAID_FEATURE).allowed).toBe(true);
  });

  it('past due keeps access through the grace period and says PAST DUE', () => {
    const sub = applyEntitlement(
      seed(),
      answer({ planId: 'athlete', status: 'past_due', currentPeriodEnd: PERIOD_END }),
    );
    expect(membershipDisplay(sub).badge).toBe('past_due');
    expect(membershipDisplay(sub).periodEndIso).toBe(PERIOD_END);
    expect(gate(sub, PAID_FEATURE).allowed).toBe(true);
  });

  it('trialing reads TRIAL; paused reads PAUSED and shows no date', () => {
    const trial = applyEntitlement(seed(), answer({ planId: 'athlete', status: 'trialing' }));
    expect(membershipDisplay(trial).badge).toBe('trial');
    const paused = applyEntitlement(
      seed(),
      answer({ planId: 'athlete', status: 'paused', currentPeriodEnd: PERIOD_END }),
    );
    expect(membershipDisplay(paused).badge).toBe('paused');
    expect(membershipDisplay(paused).periodEndIso).toBeNull();
  });

  it('a paid plan id with no live subscription reads INACTIVE and unlocks nothing', () => {
    const sub = applyEntitlement(seed(), answer({ planId: 'athlete', status: 'none' }));
    expect(membershipDisplay(sub).badge).toBe('inactive');
    expect(gate(sub, PAID_FEATURE).allowed).toBe(false);
  });
});

describe('nothing here grants access', () => {
  it('"none" entitles no plan, including the top tier', () => {
    const elite = { ...defaultSubscription(true), status: 'none' as const };
    expect(elite.planId).toBe('elite');
    expect(hasFeature(elite, PAID_FEATURE)).toBe(false);
    expect(gate(elite, 'recovery_mode_enabled').allowed).toBe(false);
  });

  it('an unknown plan id falls to the free tier, never a paid one', () => {
    const sub = applyEntitlement(seed(), answer({ planId: 'founder_unlimited', status: 'active' }));
    expect(sub.planId).toBe('core');
    expect(gate(sub, PAID_FEATURE).allowed).toBe(false);
  });

  it('free tier with no subscription: paid features stay locked', () => {
    const sub = applyEntitlement(seed(), answer({}));
    expect(gate(sub, PAID_FEATURE).allowed).toBe(false);
    expect(gate(sub, 'recovery_mode_enabled').allowed).toBe(false);
  });
});

describe('no billing fact is shown that the server did not report', () => {
  it('the free cold-start seed has no renewal date and no last charge', () => {
    expect(seed().billing.nextRenewalAt).toBeUndefined();
    expect(seed().billing.lastChargeAmount).toBeUndefined();
  });

  it('a sync drops a stale renewal date and a seeded last charge', () => {
    const stale = {
      ...seed(),
      planId: 'athlete' as const,
      status: 'active' as const,
      billing: { provider: 'stripe' as const, nextRenewalAt: PERIOD_END, lastChargeAmount: 19 },
    };
    const next = applyEntitlement(stale, answer({}));
    expect(next.billing.nextRenewalAt).toBeUndefined();
    expect(next.billing.lastChargeAmount).toBeUndefined();
    expect(sameEntitlement(stale, next)).toBe(false);
  });

  it('an unreadable period end is not shown as a date', () => {
    const sub = applyEntitlement(
      seed(),
      answer({ planId: 'athlete', status: 'active', currentPeriodEnd: 'soon' }),
    );
    expect(sub.billing.nextRenewalAt).toBeUndefined();
    expect(membershipDisplay(sub).periodEndIso).toBeNull();
  });

  it('an unchanged answer is recognised as unchanged', () => {
    const once = applyEntitlement(seed(), answer({ planId: 'athlete', status: 'active', currentPeriodEnd: PERIOD_END }));
    const twice = applyEntitlement(once, answer({ planId: 'athlete', status: 'active', currentPeriodEnd: PERIOD_END }));
    expect(sameEntitlement(once, twice)).toBe(true);
  });
});

describe('account races', () => {
  it("an answer that outlives its session is dropped (member A's plan never lands on member B)", () => {
    const ledger = createEntitlementRequestLedger();
    const sentAsA = ledger.begin();
    advanceAuthSessionEpoch(); // A signs out, B signs in
    expect(ledger.settle(sentAsA)).toBe('stale_session');
    expect(ledger.settle(ledger.begin())).toBe('apply');
  });

  it('signing out and back in as the same member also invalidates the answer', () => {
    const ledger = createEntitlementRequestLedger();
    const ticket = ledger.begin();
    advanceAuthSessionEpoch();
    advanceAuthSessionEpoch();
    expect(ledger.settle(ticket)).toBe('stale_session');
  });

  it('an older answer cannot overwrite a newer one that already landed', () => {
    const ledger = createEntitlementRequestLedger();
    const older = ledger.begin();
    const newer = ledger.begin();
    expect(ledger.settle(newer)).toBe('apply');
    expect(ledger.settle(older)).toBe('superseded');
  });

  it('answers that land in the order they were sent are both applied', () => {
    const ledger = createEntitlementRequestLedger();
    const older = ledger.begin();
    const newer = ledger.begin();
    expect(ledger.settle(older)).toBe('apply');
    expect(ledger.settle(newer)).toBe('apply');
  });

  it('a newer request that never answers does not discard the older answer', () => {
    const ledger = createEntitlementRequestLedger();
    const older = ledger.begin();
    ledger.begin(); // sent, then failed: never settles
    expect(ledger.settle(older)).toBe('apply');
  });

  describe('cached subscription vs. the server answer', () => {
    beforeEach(() => __resetEntitlementSyncForTests());

    it('the cache may show until the server answers, and not after', () => {
      expect(cachedSubscriptionMayHydrate()).toBe(true);
      noteServerEntitlementApplied();
      expect(cachedSubscriptionMayHydrate()).toBe(false);
    });

    it("a new session starts from its own cache again", () => {
      noteServerEntitlementApplied();
      advanceAuthSessionEpoch();
      expect(cachedSubscriptionMayHydrate()).toBe(true);
    });

    it('an answer recorded for an earlier session does not block the current one', () => {
      const earlier = getAuthSessionEpoch();
      advanceAuthSessionEpoch();
      noteServerEntitlementApplied(earlier);
      expect(cachedSubscriptionMayHydrate()).toBe(true);
    });
  });
});

describe('wiring', () => {
  const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
  const surfaces = [
    'components/profile/profileKit.tsx',
    'components/subscription/ManageSubscriptionScreenV2.tsx',
    'screens/ManageSubscriptionScreen.tsx',
  ];

  it.each(surfaces)('%s takes its label from membershipDisplay and prints no raw status', (rel) => {
    const src = read(rel);
    expect(src).toContain('membershipDisplay(sub)');
    expect(src).not.toContain('sub.status.toUpperCase()');
    expect(src).not.toMatch(/sub\.status === '/);
    expect(src).not.toContain('formatDate(sub.billing.nextRenewalAt)');
  });

  it('useEntitlement asks only with a token, and checks the session before applying', () => {
    const src = read('hooks/useEntitlement.ts');
    expect(src).toContain("if (!headers['Authorization']) return false;");
    expect(src).toContain("if (verdict === 'stale_session') return false;");
    expect(src).not.toContain(": 'canceled'");
    expect(src.indexOf('ledgerRef.current.settle(ticket)')).toBeLessThan(src.indexOf('setSubscription(next)'));
  });

  it('the store does not hydrate a cached subscription over a server answer', () => {
    const src = read('store/useAppStore.tsx');
    const hydrate = src.slice(src.indexOf("scopedStorage.getItem('aforce.subscription')"));
    expect(hydrate.indexOf('cachedSubscriptionMayHydrate()')).toBeGreaterThan(-1);
    expect(hydrate.indexOf('cachedSubscriptionMayHydrate()')).toBeLessThan(hydrate.indexOf("type: 'SET_SUBSCRIPTION'"));
  });

  it('every locale carries the new labels', () => {
    const dir = join(ROOT, 'locales');
    const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThanOrEqual(11);
    for (const file of files) {
      const v2 = JSON.parse(readFileSync(join(dir, file), 'utf8')).profile.v2;
      for (const key of ['status_free', 'status_inactive', 'tier_desc_free', 'tier_desc_plan_ended']) {
        expect(typeof v2[key], `${file} profile.v2.${key}`).toBe('string');
        expect(v2[key].length, `${file} profile.v2.${key}`).toBeGreaterThan(0);
      }
      for (const key of Object.values(MEMBERSHIP_BADGE_KEY)) {
        expect(typeof v2[key.replace('profile.v2.', '')], `${file} ${key}`).toBe('string');
      }
    }
  });
});
