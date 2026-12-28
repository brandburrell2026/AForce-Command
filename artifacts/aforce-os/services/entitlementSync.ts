/**
 * entitlementSync — turns a `/api/entitlement` answer into the client's
 * subscription record, and decides whether an answer may be applied at all.
 *
 * Pure (no React, no network) so every rule here is testable offline.
 *
 * What this module never does: grant anything. The plan id and status come
 * from the server; an unknown plan id falls to `core`, an unknown status
 * falls to `none`, and neither `none` nor `canceled` entitles (see
 * featureFlags/subscriptionGate). Access is decided there, not here.
 */

import type {
  SubscriptionPlanId,
  SubscriptionStatus,
  UserSubscription,
} from '../types/subscription';
import { PLAN_BY_ID, getEffectiveFeatures } from '../data/subscriptionPlans';
import { getAuthSessionEpoch } from './authSessionEpoch';

export interface EntitlementResponse {
  planId: string;
  status: string;
  currentPeriodEnd: string | null;
  stripeCustomerId: string | null;
}

/** Statuses the server reports that the client carries through unchanged. */
const KNOWN_STATUSES: readonly SubscriptionStatus[] = [
  'active', 'trialing', 'past_due', 'canceled', 'paused', 'none',
];

/**
 * The server's status, or `none` when it is not one the client knows.
 *
 * This used to fall back to `canceled`, which put the word CANCELED on the
 * profile of a member who never had a subscription to cancel (the server
 * writes `none` for every new account). `canceled` now means only that the
 * server said so. `none` blocks paid features exactly as `canceled` does.
 */
export function normalizeStatus(raw: unknown): SubscriptionStatus {
  return KNOWN_STATUSES.includes(raw as SubscriptionStatus)
    ? (raw as SubscriptionStatus)
    : 'none';
}

export function applyEntitlement(
  current: UserSubscription,
  data: EntitlementResponse,
): UserSubscription {
  // Validate the planId against the local catalog. A webhook can in theory
  // write any string; an unknown plan is the free tier, never a paid one.
  const planId: SubscriptionPlanId = PLAN_BY_ID[data.planId as SubscriptionPlanId]
    ? (data.planId as SubscriptionPlanId)
    : 'core';
  // The server reports the period end and nothing else about billing. A
  // renewal date or a last charge left over from the cold-start seed or an
  // earlier plan is not something that happened, so neither survives a sync.
  const {
    nextRenewalAt: _staleRenewal,
    lastChargeAmount: _seedCharge,
    ...billing
  } = current.billing;
  const periodEnd = validIso(data.currentPeriodEnd);
  return {
    ...current,
    planId,
    status: normalizeStatus(data.status),
    unlockedFlags: getEffectiveFeatures(planId).map((f) => f.id),
    billing: periodEnd ? { ...billing, nextRenewalAt: periodEnd } : billing,
  };
}

/** True when applying `next` over `prev` would change nothing a member sees. */
export function sameEntitlement(prev: UserSubscription, next: UserSubscription): boolean {
  return (
    prev.planId === next.planId &&
    prev.status === next.status &&
    (prev.billing?.nextRenewalAt ?? null) === (next.billing?.nextRenewalAt ?? null) &&
    (prev.billing?.lastChargeAmount ?? null) === (next.billing?.lastChargeAmount ?? null)
  );
}

function validIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  return Number.isFinite(Date.parse(value)) ? value : null;
}

/**
 * Tracks one entitlement request from send to answer, so the hook can tell
 * whether the answer still belongs to the session that asked for it and
 * whether a later answer has already been applied.
 */
export interface EntitlementRequestLedger {
  /** Call when a request is about to be sent. */
  begin(): EntitlementRequestTicket;
  /**
   * Call when the answer arrives. `apply` = use it; `superseded` = a request
   * started later has already been applied, so the store is fresher than this
   * answer; `stale_session` = the member signed out or changed while the
   * request was away, so the answer is somebody else's and must be dropped.
   */
  settle(ticket: EntitlementRequestTicket): 'apply' | 'superseded' | 'stale_session';
}

export interface EntitlementRequestTicket {
  readonly id: number;
  readonly epoch: number;
}

export function createEntitlementRequestLedger(
  readEpoch: () => number = getAuthSessionEpoch,
): EntitlementRequestLedger {
  let nextId = 0;
  let lastAppliedId = 0;
  return {
    begin() {
      nextId += 1;
      return { id: nextId, epoch: readEpoch() };
    },
    settle(ticket) {
      if (ticket.epoch !== readEpoch()) return 'stale_session';
      // Ordered by which request was SENT later, judged when an answer
      // LANDS. An older answer is dropped only once a newer one has actually
      // been applied; a newer request that is still away, or that failed,
      // does not make this answer worthless.
      if (ticket.id < lastAppliedId) return 'superseded';
      lastAppliedId = ticket.id;
      return 'apply';
    },
  };
}

// ── Server answer vs. the cold-start cache ─────────────────────────────────
//
// The store reads last session's subscription from device storage on mount.
// That read is asynchronous and can finish AFTER the first entitlement
// answer, in which case the cached record replaced the server's and stayed
// on screen until the next poll changed something. Once the server has
// answered for the current session, the cache has nothing left to add.

let serverAnsweredEpoch: number | null = null;

/** Record that the server's entitlement was applied for the current session. */
export function noteServerEntitlementApplied(epoch: number = getAuthSessionEpoch()): void {
  serverAnsweredEpoch = epoch;
}

/** True when a cached subscription may still be shown for the current session. */
export function cachedSubscriptionMayHydrate(epoch: number = getAuthSessionEpoch()): boolean {
  return serverAnsweredEpoch !== epoch;
}

/** Test seam. */
export function __resetEntitlementSyncForTests(): void {
  serverAnsweredEpoch = null;
}
