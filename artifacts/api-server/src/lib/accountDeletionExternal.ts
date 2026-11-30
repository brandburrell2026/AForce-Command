/**
 * Full account deletion, stage 3 (SS-04): the two steps that leave this
 * server. One cancels the member's Stripe subscription, the other deletes
 * the Clerk sign-in user.
 *
 * Decisions (Brandon, 2026-11-29):
 *   D2  An active Stripe subscription is cancelled immediately, with no
 *       automatic refund. Support handles any refund request. Cancellation
 *       sends `invoice_now: false, prorate: false`, so nothing is charged
 *       and nothing is credited.
 *   D3  Shopify subscriptions are not cancelled here; nothing in this server
 *       can. The preview reports one so the app can tell the member to
 *       cancel it at Shopify before they confirm.
 *
 * Kept on purpose: the Stripe customer and its invoices (billing records,
 * founder decision 2), the synced `stripe.*` schema, and
 * `aforce_web_entitlements`. Neither step logs an email or a Stripe id.
 *
 * Both steps are safe to repeat. A subscription that is already cancelled is
 * not listed again, and if a concurrent request cancels it first, a re-read
 * that shows it cancelled counts as success. A Clerk user that is already
 * gone (404) counts as deleted.
 */

import type Stripe from "stripe";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

/** Subscription states that can still charge the member. */
export const CANCELLABLE_STRIPE_STATUSES: ReadonlySet<string> = new Set([
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "incomplete",
]);

export interface BillingSummary {
  /** The member has at least one Stripe subscription that can still charge. */
  readonly stripeActive: boolean;
  /** The member has an active subscription bought through Shopify. */
  readonly shopifyActive: boolean;
}

/** Thrown when cancellation stops partway. `cancelled` counts what did go. */
export class SubscriptionCancelError extends Error {
  readonly cancelled: number;
  constructor(cancelled: number, cause?: unknown) {
    super("stripe subscription cancellation failed");
    this.name = "SubscriptionCancelError";
    this.cancelled = cancelled;
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}

export interface AccountDeletionBilling {
  /** Read before anything changes. Must not write. */
  describe(userId: string): Promise<BillingSummary>;
  /**
   * Cancel every Stripe subscription that can still charge the member, now.
   * Returns how many this call cancelled (0 when there were none). Throws
   * `SubscriptionCancelError` on failure.
   */
  cancelStripeSubscriptions(userId: string): Promise<{ cancelled: number }>;
}

export interface AccountDeletionSignIn {
  /** Delete the sign-in user. "already_gone" for a user that does not exist. */
  deleteUser(userId: string): Promise<"deleted" | "already_gone">;
}

/** The narrow piece of the Stripe SDK this file uses, so tests can fake it. */
export interface StripeSubscriptionsApi {
  list(params: Stripe.SubscriptionListParams): Promise<{ data: Array<Pick<Stripe.Subscription, "id" | "status">> }>;
  cancel(
    id: string,
    params: Stripe.SubscriptionCancelParams,
    options: { idempotencyKey: string },
  ): Promise<Pick<Stripe.Subscription, "id" | "status">>;
  retrieve(id: string): Promise<Pick<Stripe.Subscription, "id" | "status">>;
}

type Rows = { rows?: Array<Record<string, unknown>> };

async function readAccount(
  db: Pick<NodePgDatabase<Record<string, unknown>>, "execute">,
  userId: string,
): Promise<{ customerId: string | null; email: string | null }> {
  const found = (await db.execute(
    sql`select stripe_customer_id, email from aforce_users where id = ${userId}`,
  )) as Rows;
  const row = found.rows?.[0];
  const customer = row?.["stripe_customer_id"];
  const email = row?.["email"];
  return {
    customerId: typeof customer === "string" && customer !== "" ? customer : null,
    email: typeof email === "string" && email.trim() !== "" ? email : null,
  };
}

async function liveSubscriptions(
  subs: StripeSubscriptionsApi,
  customerId: string,
): Promise<string[]> {
  const ids: string[] = [];
  // `status: "all"` includes every state; filter to the ones that can charge.
  const page = await subs.list({ customer: customerId, status: "all", limit: 100 });
  for (const s of page.data) if (CANCELLABLE_STRIPE_STATUSES.has(s.status)) ids.push(s.id);
  return ids;
}

export function createAccountDeletionBilling(deps: {
  db: Pick<NodePgDatabase<Record<string, unknown>>, "execute">;
  /** Resolved lazily: a member with no Stripe customer never needs Stripe. */
  stripeSubscriptions: () => Promise<StripeSubscriptionsApi>;
}): AccountDeletionBilling {
  return {
    async describe(userId) {
      const { customerId, email } = await readAccount(deps.db, userId);
      let stripeActive = false;
      if (customerId) {
        const subs = await deps.stripeSubscriptions();
        stripeActive = (await liveSubscriptions(subs, customerId)).length > 0;
      }
      // user_id is back-filled on first match; before that only the email links them.
      const shopify = (await deps.db.execute(sql`
        select 1 from aforce_web_entitlements
        where source = 'shopify' and status = 'active'
          and (user_id = ${userId} or (${email}::text is not null and lower(email) = lower(${email}::text)))
        limit 1
      `)) as Rows;
      return { stripeActive, shopifyActive: (shopify.rows?.length ?? 0) > 0 };
    },

    async cancelStripeSubscriptions(userId) {
      let cancelled = 0;
      try {
        const { customerId } = await readAccount(deps.db, userId);
        if (!customerId) return { cancelled };
        const subs = await deps.stripeSubscriptions();
        for (const id of await liveSubscriptions(subs, customerId)) {
          try {
            await subs.cancel(
              id,
              { invoice_now: false, prorate: false },
              { idempotencyKey: `account-delete:${id}` },
            );
          } catch (err) {
            // A concurrent request may have cancelled it first.
            const now = await subs.retrieve(id);
            if (now.status !== "canceled") throw err;
            continue;
          }
          cancelled += 1;
        }
        return { cancelled };
      } catch (err) {
        throw new SubscriptionCancelError(cancelled, err);
      }
    },
  };
}

/** The narrow piece of the Clerk SDK this file uses. */
export interface ClerkUsersApi {
  deleteUser(userId: string): Promise<unknown>;
}

export function createAccountDeletionSignIn(users: () => ClerkUsersApi): AccountDeletionSignIn {
  return {
    async deleteUser(userId) {
      try {
        await users().deleteUser(userId);
        return "deleted";
      } catch (err) {
        const status = (err as { status?: unknown } | null)?.status;
        if (status === 404) return "already_gone";
        throw err;
      }
    },
  };
}
