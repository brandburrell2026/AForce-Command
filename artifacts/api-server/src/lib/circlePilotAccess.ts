/**
 * Circle internal-pilot containment (AForce OS Sprint 006).
 *
 * Circle membership, invitations and sharing are an internal pilot. The app
 * hides them outside an internal build, but a hidden screen is not a
 * boundary: any signed-in account could call `/api/circle/*` directly. This
 * module is the server half. A request reaches a Circle route only when its
 * verified account id is on the explicit pilot list.
 *
 * The list is `CIRCLE_PILOT_MEMBER_IDS`: comma-separated Clerk user ids.
 * It is closed by default. Unset, empty, or a caller that is not on it all
 * mean "not in the pilot". There is no role, email, build or environment
 * shortcut, and no development fallback: the demo identity is never a pilot
 * member.
 *
 * One exception, on purpose: DELETE. Every DELETE under `/api/circle`
 * withdraws something of the caller's own (a connection, a pending
 * invitation, a Moment share, a sharing grant, a block). None can create a
 * connection or disclose anything. An account that connected or shared
 * before this gate existed must still be able to take that back, so
 * withdrawal is never held behind the pilot list. Those routes keep their
 * own real-account checks.
 */
import type { Request, RequestHandler } from "express";
import { resolveRealUserId } from "../middlewares/requireRealAuth";

export type CirclePilotDecision =
  | { allowed: true; reason: "PILOT_MEMBER" }
  | {
      allowed: false;
      reason: "NO_VERIFIED_ACCOUNT" | "PILOT_LIST_EMPTY" | "NOT_A_PILOT_MEMBER";
    };

/** Wire code for every denial. It never says who is on the list. */
export const CIRCLE_PILOT_DENIED = "circle_pilot_only";

/** A Clerk user id: `user_` and an opaque token. Anything else is dropped. */
const CLERK_USER_ID = /^user_[A-Za-z0-9]{1,128}$/;

/**
 * Parse the pilot list. Entries that are not a Clerk user id (a wildcard, an
 * email, the demo id, a typo) are dropped rather than trusted, so a malformed
 * list can only ever admit fewer accounts.
 */
export function parseCirclePilotMemberIds(
  raw: string | undefined,
): ReadonlySet<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter((value) => CLERK_USER_ID.test(value)),
  );
}

export function resolveCirclePilotDecision(input: {
  userId: string | null | undefined;
  pilotMemberIds: ReadonlySet<string>;
}): CirclePilotDecision {
  if (!input.userId) return { allowed: false, reason: "NO_VERIFIED_ACCOUNT" };
  if (input.pilotMemberIds.size === 0)
    return { allowed: false, reason: "PILOT_LIST_EMPTY" };
  if (!input.pilotMemberIds.has(input.userId))
    return { allowed: false, reason: "NOT_A_PILOT_MEMBER" };
  return { allowed: true, reason: "PILOT_MEMBER" };
}

/**
 * The verified account behind a request, or `null`. The id `requireAuth`
 * attached and the id Clerk verifies must agree; a development fallback
 * identity, or any disagreement between the two, is no account at all.
 */
export function circlePilotAccountId(req: Request): string | null {
  if (!process.env["CLERK_SECRET_KEY"]) return null;
  const verified = resolveRealUserId(req);
  if (!verified || req.userId !== verified) return null;
  return verified;
}

/** Read per request so the list can change without a restart. */
export function circlePilotDecisionFor(req: Request): CirclePilotDecision {
  return resolveCirclePilotDecision({
    userId: circlePilotAccountId(req),
    pilotMemberIds: parseCirclePilotMemberIds(
      process.env["CIRCLE_PILOT_MEMBER_IDS"],
    ),
  });
}

/**
 * Mount after `requireAuth` and before every Circle route. Denials are
 * answered before any handler or database read runs.
 */
export const requireCirclePilot: RequestHandler = (req, res, next) => {
  // A denial must not outlive a later change to the pilot list in a cache.
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method === "DELETE") {
    next();
    return;
  }
  const decision = circlePilotDecisionFor(req);
  if (decision.allowed) {
    next();
    return;
  }
  if (decision.reason === "NO_VERIFIED_ACCOUNT") {
    // Not signed in with a real account (or auth is not configured here).
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  res.status(403).json({ error: CIRCLE_PILOT_DENIED });
};
