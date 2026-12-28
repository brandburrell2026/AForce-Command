/**
 * clutchRevalidation — a stored Clutch flag is a record, not a grant.
 *
 * `aforce_user_state.clutch_active` says a member once turned Clutch on.
 * Since SS-02 (Sprint 003) turning it on needs a server-resolved Clutch
 * plan, but a row that was already on, or a plan that has since been
 * canceled, paused or downgraded, kept its Clutch effects for as long as
 * the row said so. This module is the read-side check: every time the
 * stored flag would be used (the `/confirm` decay boost, and the
 * `clutchActive` the client's engine reads from the state the server
 * sends), the plan is resolved again.
 *
 * Posture, the same as `requireEntitlement`:
 *   - stored flag off                      → no lookup, nothing changes
 *   - plan still grants `clutch_grid`      → Clutch stays in effect
 *   - plan does not grant it any more      → no Clutch effects
 *   - lookup throws                        → no Clutch effects (fail closed)
 *   - no signed-in member                  → no Clutch effects, no lookup
 *   - development server without Clerk     → stored flag trusted, as the
 *                                            turn-on gate does there
 *
 * RECORDS ARE PRESERVED. Nothing here writes. The stored row keeps
 * `clutch_active` exactly as it was, so a member whose plan comes back
 * resumes without doing anything, and the history is not rewritten. Only
 * the copy handed to a caller is changed. A failed lookup never fails the
 * member's request: they get their ordinary, non-Clutch answer.
 *
 * ISOLATION. Members whose stored flag is off never reach the resolver, so
 * this adds no query, no failure mode and no change for any other plan.
 */

import { incCounter } from "../observability/metrics";
import { DEFAULT_USER_ID } from "./aforceState";
import { resolveEntitlement } from "./entitlementResolver";
import { planGrantsFeature } from "./featureEntitlements";
import { logger } from "./logger";
import { serializeError } from "./serializeError";

/** The feature a plan must grant for Clutch state to count. Same id the turn-on gate uses. */
export const CLUTCH_STATE_FEATURE = "clutch_grid";

export type ClutchRevalidation =
  /** The stored flag is off. Nothing to check. */
  | "not_stored"
  /** Stored on, and the plan still grants Clutch. */
  | "entitled"
  /** Stored on, but the plan no longer grants Clutch. */
  | "revoked"
  /** Stored on, but the plan could not be read. Treated as not entitled. */
  | "unavailable"
  /** Stored on, but there is no signed-in member to check. */
  | "no_member";

function enforcementBypassed(): boolean {
  // Same switch as requireAuth / requireEntitlement: no Clerk outside
  // production is the single-user demo flow, where the gate is open.
  return process.env["NODE_ENV"] !== "production" && !process.env["CLERK_SECRET_KEY"];
}

/**
 * Decide whether a stored Clutch flag may take effect right now.
 * Never throws and never writes.
 */
export async function revalidateStoredClutch(
  userId: string | undefined,
  storedActive: unknown,
): Promise<ClutchRevalidation> {
  if (storedActive !== true) return "not_stored";
  if (enforcementBypassed()) return "entitled";
  if (!userId || userId === DEFAULT_USER_ID) {
    incCounter("clutch_revalidation.no_member");
    return "no_member";
  }
  try {
    const resolved = await resolveEntitlement(userId);
    if (planGrantsFeature(resolved.planId, resolved.status, CLUTCH_STATE_FEATURE)) {
      return "entitled";
    }
    incCounter("clutch_revalidation.revoked");
    return "revoked";
  } catch (err) {
    // A lookup failure NEVER falls open, and never fails the request.
    logger.error(
      { err: serializeError(err) },
      "clutchRevalidation: lookup failed; withholding Clutch effects",
    );
    incCounter("clutch_revalidation.unavailable");
    return "unavailable";
  }
}

/** Clutch effects apply only when the plan was read and still grants them. */
export function clutchInEffect(outcome: ClutchRevalidation): boolean {
  return outcome === "entitled";
}

interface ClutchStateFields {
  clutchActive?: unknown;
  clutchDecayBoostUntil?: unknown;
}

// Rows already checked in this process, so one request that both
// broadcasts and responds resolves the plan once.
const checked = new WeakSet<object>();

/**
 * Apply a revalidation outcome to the copy of the state about to leave the
 * server. The stored row is not touched. When Clutch is not in effect the
 * copy carries `clutchActive: false` and no pending Clutch decay boost.
 */
export function applyClutchRevalidation<T extends object>(row: T, outcome: ClutchRevalidation): T {
  if (outcome === "not_stored" || outcome === "entitled") {
    checked.add(row);
    return row;
  }
  const out = { ...row, clutchActive: false } as T & ClutchStateFields;
  if ("clutchDecayBoostUntil" in row) out.clutchDecayBoostUntil = null;
  checked.add(out);
  return out;
}

/**
 * The state a client may see: the stored row, with Clutch revalidated.
 * Every `userState` the aforce routes return or broadcast goes through
 * this. Never throws.
 */
export async function presentUserState<T>(userId: string | undefined, row: T): Promise<T> {
  if (typeof row !== "object" || row === null) return row;
  if (checked.has(row)) return row;
  const outcome = await revalidateStoredClutch(userId, (row as ClutchStateFields).clutchActive);
  return applyClutchRevalidation(row, outcome);
}
