/**
 * SS-04 stage 3: `POST /account/delete` cancels Stripe, deletes the data and
 * deletes the Clerk user, in that order. `GET /account/delete` previews it.
 *
 * Proves: one request runs every step; a retry after success, or after any
 * partial failure, is safe; each partial failure is reported honestly and
 * runs nothing after it. Also proves the Stripe and Clerk adapters in
 * `lib/accountDeletionExternal.ts` against fakes (no network, no real data).
 */
import "../../lib/__tests__/_f5Env";
import { describe, it, expect, vi, beforeEach } from "vitest";
import express, { type RequestHandler } from "express";
import http from "node:http";
import type { AccountDeletionResult } from "@workspace/db";

vi.mock("@clerk/express", () => ({
  getAuth: () => ({ userId: null, sessionClaims: null }),
}));

import {
  buildAccountDeletionRouter,
  FULL_DELETION_CONFIRMATION,
  type AccountDeletionDeps,
} from "../accountDeletion";
import {
  createAccountDeletionBilling,
  createAccountDeletionSignIn,
  SubscriptionCancelError,
  type StripeSubscriptionsApi,
} from "../../lib/accountDeletionExternal";

process.env["NODE_ENV"] = "test";

const USER_A = "user_2aAaAaAaAaAaAaAaAaAaAaAa";
const CONFIRM = { confirm: FULL_DELETION_CONFIRMATION };

const authAs =
  (userId: string): RequestHandler =>
  (req, _res, next) => {
    req.userId = userId;
    next();
  };

/** A member's whole server-side footprint, in memory. */
function world() {
  return {
    subscriptions: [{ id: "sub_1", status: "active" }] as Array<{ id: string; status: string }>,
    shopifyActive: false,
    dataRows: 7,
    clerkUserExists: true,
    calls: [] as string[],
    fail: { describe: false, cancel: false, data: false, clerk: false },
  };
}
type World = ReturnType<typeof world>;

function depsFor(w: World): AccountDeletionDeps {
  const never = () => {
    throw new Error("health-data cascade must not run from /delete");
  };
  return {
    whoopTokenStoreFor: never,
    garminTokenStoreFor: never,
    ouraTokenStoreFor: never,
    stravaTokenStoreFor: never,
    authStateDb: {
      deleteWhoopAuthStates: never,
      deleteGarminAuthStates: never,
      deleteOuraAuthStates: never,
      deleteStravaAuthStates: never,
      clearBiometrics: never,
    },
    healthRecordsRepo: { purgeUser: never },
    fullDeletionEnabled: () => true,
    destructiveAuth: authAs(USER_A),
    destructiveRateLimit: { limit: 50 },
    billing: {
      describe: async () => {
        w.calls.push("describe");
        if (w.fail.describe) throw new Error("stripe down");
        return {
          stripeActive: w.subscriptions.some((s) => s.status === "active"),
          shopifyActive: w.shopifyActive,
        };
      },
      cancelStripeSubscriptions: async () => {
        w.calls.push("cancel");
        if (w.fail.cancel) throw new SubscriptionCancelError(0, new Error("stripe down"));
        let cancelled = 0;
        for (const s of w.subscriptions) {
          if (s.status === "active") {
            s.status = "canceled";
            cancelled += 1;
          }
        }
        return { cancelled };
      },
    },
    runFullDeletionInTransaction: async (): Promise<AccountDeletionResult> => {
      w.calls.push("data");
      if (w.fail.data) throw new Error("tx failed");
      const had = w.dataRows;
      w.dataRows = 0;
      return {
        purged: had > 0 ? { aforce_users: 1, aforce_intake_logs: had - 1 } : {},
        anonymised: {},
        skippedTables: [],
        unresolvedTables: [],
        heldForReview: {},
        retained: {},
        // A repeat run cannot check email-keyed tables: the account row is gone.
        uncheckedTables: had > 0 ? [] : ["early_access_signups"],
        complete: had > 0,
        accountRowDeleted: had > 0,
      };
    },
    signIn: {
      deleteUser: async () => {
        w.calls.push("clerk");
        if (w.fail.clerk) throw new Error("clerk down");
        const existed = w.clerkUserExists;
        w.clerkUserExists = false;
        return existed ? "deleted" : "already_gone";
      },
    },
  };
}

async function serve(deps: AccountDeletionDeps) {
  const app = express();
  app.use(express.json());
  app.use("/account", buildAccountDeletionRouter(deps));
  const server: http.Server = app.listen(0);
  await new Promise<void>((r) => server.once("listening", () => r()));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const url = `http://127.0.0.1:${port}/account/delete`;
  return {
    post: async (body: unknown = CONFIRM) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    },
    get: async () => {
      const res = await fetch(url);
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    },
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

describe("POST /account/delete: one request deletes everything", () => {
  it("cancels Stripe, deletes the data, then deletes the sign-in, in that order", async () => {
    const w = world();
    const s = await serve(depsFor(w));
    try {
      const res = await s.post();
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        ok: true,
        status: "deleted",
        complete: true,
        recordsHeldForReview: false,
        heldRowCount: 0,
        unresolvedTableCount: 0,
        uncheckedTableCount: 0,
        accountRowDeleted: true,
        dataDeleted: true,
        signInAccountDeleted: true,
        subscriptionCancelled: true,
        shopifySubscriptionActive: false,
      });
      expect(w.calls).toEqual(["describe", "cancel", "data", "clerk"]);
      expect(w.subscriptions[0]?.status).toBe("canceled");
      expect(w.dataRows).toBe(0);
      expect(w.clerkUserExists).toBe(false);
    } finally {
      await s.close();
    }
  });

  it("reports a Shopify subscription it did not cancel", async () => {
    const w = world();
    w.shopifyActive = true;
    const s = await serve(depsFor(w));
    try {
      expect((await s.post()).body["shopifySubscriptionActive"]).toBe(true);
    } finally {
      await s.close();
    }
  });

  it("a retry after success is safe and claims nothing new", async () => {
    const w = world();
    const s = await serve(depsFor(w));
    try {
      await s.post();
      const again = await s.post();
      expect(again.status).toBe(200);
      expect(again.body["subscriptionCancelled"]).toBe(false);
      expect(again.body["accountRowDeleted"]).toBe(false);
      expect(again.body["signInAccountDeleted"]).toBe(true);
    } finally {
      await s.close();
    }
  });
});

describe("POST /account/delete: partial failures are reported honestly", () => {
  it("Stripe fails: 502, nothing deleted, nothing after it runs", async () => {
    const w = world();
    w.fail.cancel = true;
    const s = await serve(depsFor(w));
    try {
      const res = await s.post();
      expect(res.status).toBe(502);
      expect(res.body).toEqual({
        error: "subscription_cancel_failed",
        subscriptionCancelled: false,
        dataDeleted: false,
        signInAccountDeleted: false,
      });
      expect(w.calls).toEqual(["describe", "cancel"]);
      expect(w.dataRows).toBe(7);
      expect(w.clerkUserExists).toBe(true);
    } finally {
      await s.close();
    }
  });

  it("the billing read fails: 502, nothing touched", async () => {
    const w = world();
    w.fail.describe = true;
    const s = await serve(depsFor(w));
    try {
      const res = await s.post();
      expect(res.status).toBe(502);
      expect(res.body["dataDeleted"]).toBe(false);
      expect(w.calls).toEqual(["describe"]);
      expect(w.subscriptions[0]?.status).toBe("active");
    } finally {
      await s.close();
    }
  });

  it("says when Stripe cancelled some subscriptions before failing", async () => {
    const w = world();
    const deps = depsFor(w);
    deps.billing = {
      describe: async () => ({ stripeActive: true, shopifyActive: false }),
      cancelStripeSubscriptions: async () => {
        throw new SubscriptionCancelError(1, new Error("second one failed"));
      },
    };
    const s = await serve(deps);
    try {
      const res = await s.post();
      expect(res.status).toBe(502);
      expect(res.body["subscriptionCancelled"]).toBe(true);
      expect(res.body["dataDeleted"]).toBe(false);
    } finally {
      await s.close();
    }
  });

  it("the data step fails: 500, says the subscription was cancelled, sign-in kept; a retry finishes", async () => {
    const w = world();
    w.fail.data = true;
    const s = await serve(depsFor(w));
    try {
      const res = await s.post();
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        error: "account_delete_failed",
        subscriptionCancelled: true,
        dataDeleted: false,
        signInAccountDeleted: false,
      });
      expect(w.calls).not.toContain("clerk");
      expect(w.clerkUserExists).toBe(true);

      w.fail.data = false;
      w.calls.length = 0;
      const retry = await s.post();
      expect(retry.status).toBe(200);
      expect(retry.body["dataDeleted"]).toBe(true);
      expect(retry.body["signInAccountDeleted"]).toBe(true);
      // Already cancelled on the first try: not claimed again.
      expect(retry.body["subscriptionCancelled"]).toBe(false);
      expect(w.dataRows).toBe(0);
      expect(w.clerkUserExists).toBe(false);
    } finally {
      await s.close();
    }
  });

  it("Clerk fails: 502, says the data is deleted and the sign-in is not; a retry finishes", async () => {
    const w = world();
    w.fail.clerk = true;
    const s = await serve(depsFor(w));
    try {
      const res = await s.post();
      expect(res.status).toBe(502);
      expect(res.body).toEqual({
        error: "sign_in_delete_failed",
        subscriptionCancelled: true,
        dataDeleted: true,
        signInAccountDeleted: false,
        shopifySubscriptionActive: false,
        complete: true,
        recordsHeldForReview: false,
        heldRowCount: 0,
        unresolvedTableCount: 0,
        uncheckedTableCount: 0,
      });
      expect(w.dataRows).toBe(0);
      expect(w.clerkUserExists).toBe(true);

      w.fail.clerk = false;
      w.calls.length = 0;
      const retry = await s.post();
      expect(retry.status).toBe(200);
      expect(retry.body["signInAccountDeleted"]).toBe(true);
      // Sprint 005: the retry found no account row, so it could not look for
      // email-keyed rows. It finishes the deletion and does not call it complete.
      expect(retry.body["status"]).toBe("deleted_pending_review");
      expect(retry.body["complete"]).toBe(false);
      expect(retry.body["uncheckedTableCount"]).toBe(1);
      expect(w.calls).toEqual(["describe", "cancel", "data", "clerk"]);
      expect(w.clerkUserExists).toBe(false);
    } finally {
      await s.close();
    }
  });

  it("503s and runs nothing when the billing or sign-in step is not wired", async () => {
    for (const missing of ["billing", "signIn"] as const) {
      const w = world();
      const deps = depsFor(w);
      delete deps[missing];
      const s = await serve(deps);
      try {
        expect((await s.post()).status, missing).toBe(503);
        expect(w.calls, missing).toEqual([]);
      } finally {
        await s.close();
      }
    }
  });
});

describe("GET /account/delete (preview)", () => {
  it("says unavailable, and reads nothing, while the switch is off", async () => {
    const w = world();
    const deps = depsFor(w);
    deps.fullDeletionEnabled = () => false;
    const s = await serve(deps);
    try {
      const res = await s.get();
      expect(res).toEqual({ status: 200, body: { available: false } });
      expect(w.calls).toEqual([]);
    } finally {
      await s.close();
    }
  });

  it("reports what deletion will do to billing, and changes nothing", async () => {
    const w = world();
    w.shopifyActive = true;
    const s = await serve(depsFor(w));
    try {
      const res = await s.get();
      expect(res).toEqual({
        status: 200,
        body: { available: true, stripeSubscriptionActive: true, shopifySubscriptionActive: true },
      });
      expect(w.calls).toEqual(["describe"]);
      expect(w.subscriptions[0]?.status).toBe("active");
    } finally {
      await s.close();
    }
  });

  it("401s without an authenticated member", async () => {
    const deps = depsFor(world());
    deps.destructiveAuth = (_req, _res, next) => next();
    const s = await serve(deps);
    try {
      expect((await s.get()).status).toBe(401);
    } finally {
      await s.close();
    }
  });
});

// ── Adapters ────────────────────────────────────────────────────────────────

function fakeDb(account: { stripe_customer_id: string | null; email: string | null } | null, shopify = false) {
  const queries: string[] = [];
  return {
    queries,
    db: {
      execute: async (q: unknown) => {
        const chunks = (q as { queryChunks?: unknown[] }).queryChunks ?? [];
        const text = chunks
          .map((c) => (c && typeof c === "object" && "value" in c ? String((c as { value: unknown }).value) : ""))
          .join("");
        queries.push(text);
        if (text.includes("from aforce_users")) return { rows: account ? [account] : [] };
        if (text.includes("aforce_web_entitlements")) return { rows: shopify ? [{ "?column?": 1 }] : [] };
        throw new Error(`unexpected query: ${text}`);
      },
    } as never,
  };
}

function fakeStripe(subs: Array<{ id: string; status: string }>, opts: { cancelThrows?: Set<string> } = {}) {
  const cancelled: Array<{ id: string; params: unknown; key: string }> = [];
  const api: StripeSubscriptionsApi = {
    list: async () => ({ data: subs.map((s) => ({ ...s })) as never }),
    cancel: async (id, params, options) => {
      if (opts.cancelThrows?.has(id)) throw new Error("stripe 500");
      cancelled.push({ id, params, key: options.idempotencyKey });
      const s = subs.find((x) => x.id === id);
      if (s) s.status = "canceled";
      return { id, status: "canceled" } as never;
    },
    retrieve: async (id) => ({ id, status: subs.find((x) => x.id === id)?.status ?? "canceled" }) as never,
  };
  return { api, cancelled };
}

describe("Stripe adapter", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("cancels every live subscription now, with no proration or final invoice, and skips ended ones", async () => {
    const { db } = fakeDb({ stripe_customer_id: "cus_1", email: "a@example.test" });
    const subs = [
      { id: "sub_active", status: "active" },
      { id: "sub_trial", status: "trialing" },
      { id: "sub_old", status: "canceled" },
    ];
    const stripe = fakeStripe(subs);
    const billing = createAccountDeletionBilling({ db, stripeSubscriptions: async () => stripe.api });
    expect(await billing.cancelStripeSubscriptions(USER_A)).toEqual({ cancelled: 2 });
    expect(stripe.cancelled).toEqual([
      { id: "sub_active", params: { invoice_now: false, prorate: false }, key: "account-delete:sub_active" },
      { id: "sub_trial", params: { invoice_now: false, prorate: false }, key: "account-delete:sub_trial" },
    ]);
    // Second run: nothing live, nothing cancelled.
    expect(await billing.cancelStripeSubscriptions(USER_A)).toEqual({ cancelled: 0 });
  });

  it("never calls Stripe for a member with no Stripe customer", async () => {
    const { db } = fakeDb({ stripe_customer_id: null, email: null });
    const stripeSubscriptions = vi.fn();
    const billing = createAccountDeletionBilling({ db, stripeSubscriptions });
    expect(await billing.cancelStripeSubscriptions(USER_A)).toEqual({ cancelled: 0 });
    expect((await billing.describe(USER_A)).stripeActive).toBe(false);
    expect(stripeSubscriptions).not.toHaveBeenCalled();
  });

  it("treats a subscription another request already cancelled as done", async () => {
    const { db } = fakeDb({ stripe_customer_id: "cus_1", email: null });
    const subs = [{ id: "sub_1", status: "active" }];
    const stripe = fakeStripe(subs, { cancelThrows: new Set(["sub_1"]) });
    stripe.api.retrieve = async (id) => ({ id, status: "canceled" }) as never;
    const billing = createAccountDeletionBilling({ db, stripeSubscriptions: async () => stripe.api });
    expect(await billing.cancelStripeSubscriptions(USER_A)).toEqual({ cancelled: 0 });
  });

  it("throws with the count already cancelled when one fails for real", async () => {
    const { db } = fakeDb({ stripe_customer_id: "cus_1", email: null });
    const subs = [
      { id: "sub_1", status: "active" },
      { id: "sub_2", status: "active" },
    ];
    const stripe = fakeStripe(subs, { cancelThrows: new Set(["sub_2"]) });
    const billing = createAccountDeletionBilling({ db, stripeSubscriptions: async () => stripe.api });
    const err = await billing.cancelStripeSubscriptions(USER_A).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SubscriptionCancelError);
    expect((err as SubscriptionCancelError).cancelled).toBe(1);
  });

  it("describe reads only, and reports Stripe and Shopify separately", async () => {
    const { db, queries } = fakeDb({ stripe_customer_id: "cus_1", email: "a@example.test" }, true);
    const stripe = fakeStripe([{ id: "sub_1", status: "past_due" }]);
    const billing = createAccountDeletionBilling({ db, stripeSubscriptions: async () => stripe.api });
    expect(await billing.describe(USER_A)).toEqual({ stripeActive: true, shopifyActive: true });
    expect(stripe.cancelled).toEqual([]);
    for (const q of queries) expect(q.trim().toLowerCase().startsWith("select")).toBe(true);
  });
});

describe("Clerk adapter", () => {
  it("deletes the user", async () => {
    const deleteUser = vi.fn(async () => ({}));
    expect(await createAccountDeletionSignIn(() => ({ deleteUser })).deleteUser(USER_A)).toBe("deleted");
    expect(deleteUser).toHaveBeenCalledWith(USER_A);
  });

  it("counts a user that is already gone (404) as deleted", async () => {
    const deleteUser = async () => {
      throw Object.assign(new Error("Not Found"), { status: 404 });
    };
    expect(await createAccountDeletionSignIn(() => ({ deleteUser })).deleteUser(USER_A)).toBe("already_gone");
  });

  it("rethrows any other failure", async () => {
    const deleteUser = async () => {
      throw Object.assign(new Error("Server error"), { status: 500 });
    };
    await expect(createAccountDeletionSignIn(() => ({ deleteUser })).deleteUser(USER_A)).rejects.toThrow();
  });
});
