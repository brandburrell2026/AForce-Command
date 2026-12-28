/**
 * Beta Sprint 004 — purchase ownership regression suite.
 *
 * The rule under test: the web (Shopify) rail in `resolveEntitlement` grants
 * a plan ONLY from a row already bound to the reading member (`user_id`)
 * whose email also still matches. A matching email alone — even the
 * member's Clerk-verified primary email — never grants a plan and never
 * binds or re-binds a row. Unlinked rows fail closed.
 *
 * Runs the REAL resolver, unchanged, against a real PostgreSQL engine held
 * in this process's memory (PGlite). Fully offline and synthetic: no
 * network, no Clerk, no Shopify, no Stripe, no real purchase, no real
 * member. Clerk's verified-email lookup is replaced by a table of synthetic
 * addresses. The `stripe.*` tables are an empty local mirror filled by hand.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

const holder = vi.hoisted(() => ({
  db: null as any,
  verifiedEmails: new Map<string, string>(),
}));

vi.mock("@workspace/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  return {
    ...actual,
    db: new Proxy(
      {},
      {
        get: (_target, key) => {
          if (!holder.db) throw new Error("The test database has not started");
          const value = holder.db[key];
          return typeof value === "function" ? value.bind(holder.db) : value;
        },
      },
    ),
  };
});
vi.mock("../logger", () => ({
  logger: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {}, fatal: () => {} },
}));
// Clerk is not under test. Every synthetic member has a VERIFIED primary
// email — the strongest email evidence the resolver can ever see — so a
// grant that appears below can only have come from an email match.
vi.mock("../clerkEmail", () => ({
  fetchVerifiedPrimaryEmail: async (userId: string) => holder.verifiedEmails.get(userId) ?? null,
}));

import { resolveEntitlement } from "../entitlementResolver";
import { snapshot, __resetForTests } from "../../observability/metrics";

const pg = new PGlite();

const DDL = `
CREATE TABLE "aforce_users" (
  "id" text PRIMARY KEY,
  "email" text,
  "stripe_customer_id" text,
  "stripe_subscription_id" text,
  "plan_id" text NOT NULL DEFAULT 'core',
  "subscription_status" text NOT NULL DEFAULT 'none',
  "current_period_end" timestamptz,
  "referral_code" text UNIQUE,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE "aforce_web_entitlements" (
  "id" serial PRIMARY KEY,
  "email" text NOT NULL,
  "user_id" text,
  "plan_id" text NOT NULL,
  "source" text NOT NULL DEFAULT 'shopify',
  "external_ref" text NOT NULL,
  "status" text NOT NULL,
  "current_period_end" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX "aforce_web_entitlements_source_ref_uq"
  ON "aforce_web_entitlements" ("source", "external_ref");
CREATE SCHEMA "stripe";
CREATE TABLE "stripe"."products" ( "id" text PRIMARY KEY, "metadata" jsonb );
CREATE TABLE "stripe"."prices" ( "id" text PRIMARY KEY, "product" text, "metadata" jsonb );
CREATE TABLE "stripe"."subscriptions" (
  "id" text PRIMARY KEY, "customer" text, "status" text,
  "current_period_end" bigint, "created" timestamptz DEFAULT now()
);
CREATE TABLE "stripe"."subscription_items" ( "id" text PRIMARY KEY, "subscription" text, "price" text );
`;

const ANA = "user_synthetic_ana";
const BEN = "user_synthetic_ben";
const ANA_EMAIL = "ana@synthetic.invalid";
const BEN_EMAIL = "ben@synthetic.invalid";

const rows = async <T = Record<string, unknown>>(sql: string, params?: unknown[]) =>
  (await pg.query<T>(sql, params)).rows;

let ref = 0;
/** Inserts one synthetic Shopify row the way the webhook would (never bound) unless `userId` is given. */
async function webRow(input: {
  email: string;
  userId?: string | null;
  planId?: string;
  status?: string;
  /** Days from now; null = no expiry. Default +30. */
  periodEndDays?: number | null;
  /** Makes this row the newest/oldest at ORDER BY updated_at. */
  updatedDaysAgo?: number;
}): Promise<number> {
  const days = input.periodEndDays === undefined ? 30 : input.periodEndDays;
  const [row] = await rows<{ id: number }>(
    `INSERT INTO aforce_web_entitlements
       (email, user_id, plan_id, source, external_ref, status, current_period_end, updated_at)
     VALUES ($1, $2, $3, 'shopify', $4, $5,
       CASE WHEN $6::int IS NULL THEN NULL ELSE now() + ($6::int || ' days')::interval END,
       now() - ($7::int || ' days')::interval)
     RETURNING id`,
    [
      input.email,
      input.userId ?? null,
      input.planId ?? "athlete",
      `synthetic-${++ref}`,
      input.status ?? "active",
      days,
      input.updatedDaysAgo ?? 0,
    ],
  );
  return row!.id;
}

/** Every column of every web-entitlement row, as text — for "nothing was written" checks. */
const webTable = () =>
  rows(`SELECT id, email, user_id, plan_id, source, external_ref, status,
               current_period_end::text, created_at::text, updated_at::text
        FROM aforce_web_entitlements ORDER BY id`);

async function stripeSubscription(userId: string, customer: string, status: string) {
  await pg.query(
    `INSERT INTO aforce_users (id, email, stripe_customer_id) VALUES ($1, $2, $3)`,
    [userId, holder.verifiedEmails.get(userId) ?? null, customer],
  );
  await pg.query(`INSERT INTO stripe.products VALUES ('prod_syn', '{"planId":"recovery_plus"}')`);
  await pg.query(`INSERT INTO stripe.prices VALUES ('price_syn', 'prod_syn', '{}')`);
  await pg.query(
    `INSERT INTO stripe.subscriptions (id, customer, status, current_period_end)
     VALUES ('sub_syn', $1, $2, extract(epoch from now() + interval '30 days')::bigint)`,
    [customer, status],
  );
  await pg.query(`INSERT INTO stripe.subscription_items VALUES ('si_syn', 'sub_syn', 'price_syn')`);
}

beforeAll(async () => {
  holder.db = drizzle(pg);
  await pg.exec(DDL);
});

afterAll(async () => {
  await pg.close();
});

beforeEach(async () => {
  await pg.exec(`
    TRUNCATE aforce_users, aforce_web_entitlements,
             stripe.products, stripe.prices, stripe.subscriptions, stripe.subscription_items;
  `);
  holder.verifiedEmails.clear();
  holder.verifiedEmails.set(ANA, ANA_EMAIL);
  holder.verifiedEmails.set(BEN, BEN_EMAIL);
  __resetForTests?.();
});

describe("an email match alone never grants a plan", () => {
  it("an unlinked row for the member's verified email grants nothing and stays unlinked", async () => {
    const id = await webRow({ email: ANA_EMAIL });
    const before = await webTable();

    const resolved = await resolveEntitlement(ANA);

    expect(resolved.planId).toBe("core");
    expect(resolved.status).toBe("none");
    expect(resolved.currentPeriodEnd).toBeNull();
    // The verified email really was stored — the denial is not an accident
    // of a missing email on the member's row.
    expect(await rows(`SELECT email FROM aforce_users WHERE id = $1`, [ANA])).toEqual([{ email: ANA_EMAIL }]);
    expect(await rows(`SELECT user_id FROM aforce_web_entitlements WHERE id = $1`, [id])).toEqual([
      { user_id: null },
    ]);
    expect(await webTable()).toEqual(before);
  });

  it("repeated reads never turn an unlinked row into a grant", async () => {
    await webRow({ email: ANA_EMAIL });
    const before = await webTable();
    for (let i = 0; i < 3; i++) expect((await resolveEntitlement(ANA)).planId).toBe("core");
    expect(await webTable()).toEqual(before);
  });

  it("the backfill path (member row existed without an email) does not grant either", async () => {
    await pg.query(`INSERT INTO aforce_users (id) VALUES ($1)`, [ANA]);
    await webRow({ email: ANA_EMAIL });

    expect((await resolveEntitlement(ANA)).planId).toBe("core");
    expect(await rows(`SELECT user_id FROM aforce_web_entitlements`)).toEqual([{ user_id: null }]);
  });

  it("an unlinked row with no expiry grants nothing", async () => {
    await webRow({ email: ANA_EMAIL, periodEndDays: null });
    expect((await resolveEntitlement(ANA)).planId).toBe("core");
  });
});

describe("a row bound to one member is never reassigned", () => {
  it("another member presenting the row's email gets nothing and the binding is untouched", async () => {
    // Ben owns the row. Both members hold the same email string on their
    // own rows (the stored email is fill-once, so it can go stale) — the
    // case where the old email-keyed read handed Ben's purchase to Ana.
    holder.verifiedEmails.set(BEN, ANA_EMAIL);
    const id = await webRow({ email: ANA_EMAIL, userId: BEN });
    const before = await webTable();

    expect((await resolveEntitlement(ANA)).planId).toBe("core");

    expect(await rows(`SELECT user_id FROM aforce_web_entitlements WHERE id = $1`, [id])).toEqual([
      { user_id: BEN },
    ]);
    expect(await webTable()).toEqual(before);
    // …and the real owner still has it.
    expect((await resolveEntitlement(BEN)).planId).toBe("athlete");
    expect(await webTable()).toEqual(before);
  });

  it("the resolver never writes to aforce_web_entitlements, whoever reads", async () => {
    await webRow({ email: ANA_EMAIL });
    await webRow({ email: ANA_EMAIL, userId: ANA });
    await webRow({ email: BEN_EMAIL, userId: ANA });
    await webRow({ email: BEN_EMAIL, userId: BEN, status: "cancelled" });
    const before = await webTable();

    await resolveEntitlement(ANA);
    await resolveEntitlement(BEN);
    await resolveEntitlement("user_synthetic_cy");

    expect(await webTable()).toEqual(before);
  });
});

describe("existing member bindings are preserved", () => {
  it("a row already bound to the member still grants athlete", async () => {
    await webRow({ email: ANA_EMAIL, userId: ANA });

    const resolved = await resolveEntitlement(ANA);

    expect(resolved.planId).toBe("athlete");
    expect(resolved.status).toBe("active");
    expect(resolved.currentPeriodEnd).toBeInstanceOf(Date);
  });

  it("a bound live row is found behind a newer bound row that has expired", async () => {
    await webRow({ email: ANA_EMAIL, userId: ANA, periodEndDays: 30, updatedDaysAgo: 5 });
    await webRow({ email: ANA_EMAIL, userId: ANA, periodEndDays: -1, updatedDaysAgo: 0 });
    expect((await resolveEntitlement(ANA)).planId).toBe("athlete");
  });

  it("a bound live row is not shadowed by a newer unlinked row for the same email", async () => {
    await webRow({ email: ANA_EMAIL, userId: ANA, updatedDaysAgo: 5 });
    await webRow({ email: ANA_EMAIL, updatedDaysAgo: 0 });
    expect((await resolveEntitlement(ANA)).planId).toBe("athlete");
  });
});

describe("a binding grants no more than it did before", () => {
  it("a bound row whose email no longer matches the member's grants nothing (as before)", async () => {
    // e.g. the webhook rewrote the row's email on a redelivery. Ambiguous
    // ownership → fail closed; nobody is granted and nothing is re-bound.
    const id = await webRow({ email: BEN_EMAIL, userId: ANA });
    const before = await webTable();

    expect((await resolveEntitlement(ANA)).planId).toBe("core");
    expect((await resolveEntitlement(BEN)).planId).toBe("core");

    expect(await rows(`SELECT user_id FROM aforce_web_entitlements WHERE id = $1`, [id])).toEqual([
      { user_id: ANA },
    ]);
    expect(await webTable()).toEqual(before);
  });

  it("a bound row grants nothing while the member has no stored verified email (as before)", async () => {
    holder.verifiedEmails.delete(ANA);
    await webRow({ email: ANA_EMAIL, userId: ANA });
    expect((await resolveEntitlement(ANA)).planId).toBe("core");
  });

  it("a bound but cancelled row grants nothing", async () => {
    await webRow({ email: ANA_EMAIL, userId: ANA, status: "cancelled" });
    expect((await resolveEntitlement(ANA)).planId).toBe("core");
  });

  it("a bound but expired row grants nothing", async () => {
    await webRow({ email: ANA_EMAIL, userId: ANA, periodEndDays: -1 });
    expect((await resolveEntitlement(ANA)).planId).toBe("core");
  });

  it("a bound row for a plan outside the web allowlist grants nothing", async () => {
    await webRow({ email: ANA_EMAIL, userId: ANA, planId: "recovery_plus" });
    expect((await resolveEntitlement(ANA)).planId).toBe("core");
  });

  it("a failed web lookup falls back to core and is counted", async () => {
    await webRow({ email: ANA_EMAIL, userId: ANA });
    await pg.exec(`ALTER TABLE aforce_web_entitlements RENAME TO aforce_web_entitlements_gone`);
    try {
      expect((await resolveEntitlement(ANA)).planId).toBe("core");
      expect(snapshot().counters["entitlement_resolver_fallback.web"]).toBe(1);
    } finally {
      await pg.exec(`ALTER TABLE aforce_web_entitlements_gone RENAME TO aforce_web_entitlements`);
    }
  });
});

describe("the Stripe rail is unchanged", () => {
  it("a live Stripe subscription grants its plan and never touches web rows", async () => {
    await stripeSubscription(ANA, "cus_syn", "active");
    await webRow({ email: ANA_EMAIL });
    const before = await webTable();

    const resolved = await resolveEntitlement(ANA);

    expect(resolved.planId).toBe("recovery_plus");
    expect(resolved.status).toBe("active");
    expect(resolved.stripeCustomerId).toBe("cus_syn");
    expect(await rows(`SELECT plan_id, subscription_status FROM aforce_users WHERE id = $1`, [ANA])).toEqual([
      { plan_id: "recovery_plus", subscription_status: "active" },
    ]);
    expect(await webTable()).toEqual(before);
  });

  it("a live Stripe plan is not replaced by the member's bound web row", async () => {
    await stripeSubscription(ANA, "cus_syn", "trialing");
    await webRow({ email: ANA_EMAIL, userId: ANA });
    expect((await resolveEntitlement(ANA)).planId).toBe("recovery_plus");
  });

  it("a cancelled Stripe subscription still force-downgrades the cache to core", async () => {
    await stripeSubscription(ANA, "cus_syn", "canceled");
    await pg.query(
      `UPDATE aforce_users SET plan_id = 'recovery_plus', subscription_status = 'active' WHERE id = $1`,
      [ANA],
    );
    // An unlinked row for the same email must not rescue the downgrade.
    await webRow({ email: ANA_EMAIL });

    const resolved = await resolveEntitlement(ANA);

    expect(resolved.planId).toBe("core");
    expect(resolved.status).toBe("canceled");
    expect(await rows(`SELECT plan_id, subscription_status FROM aforce_users WHERE id = $1`, [ANA])).toEqual([
      { plan_id: "core", subscription_status: "canceled" },
    ]);
  });

  it("after a Stripe cancellation the member's own bound web row still applies", async () => {
    await stripeSubscription(ANA, "cus_syn", "canceled");
    await webRow({ email: ANA_EMAIL, userId: ANA });
    expect((await resolveEntitlement(ANA)).planId).toBe("athlete");
  });
});

describe("source lock", () => {
  const source = readFileSync(new URL("../entitlementResolver.ts", import.meta.url), "utf8");

  it("the resolver has no write to aforce_web_entitlements", () => {
    expect(source).not.toMatch(/\.(update|insert|delete)\(\s*aforceWebEntitlements\b/);
  });

  it("the web rail query and the grant both require the member binding", () => {
    expect(source).toMatch(/eq\(aforceWebEntitlements\.userId, userId\)/);
    expect(source).toMatch(/web\.userId === userId/);
  });
});
