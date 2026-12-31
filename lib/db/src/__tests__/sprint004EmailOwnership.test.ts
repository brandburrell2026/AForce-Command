/**
 * Beta Sprint 004 (SS-04): an email address alone never grants export or
 * deletion of a row.
 *
 * Sprint 003 stopped an email match when two account rows hold the same
 * address at the same moment. That left three ways for an address to point
 * at someone else's rows while only one account row holds it:
 *
 *  - stale:           the account row keeps an address its member no longer
 *                     signs in with; whoever uses the address now has rows
 *                     keyed by it and no account row yet;
 *  - recycled:        the mailbox passed to a new person, who opened an
 *                     account; rows from the earlier holder are still keyed
 *                     by the address;
 *  - formerly shared: two accounts held the address, one was deleted, and
 *                     the survivor now looks like its only holder.
 *
 * In each, the rows must not be exported and must not be deleted. They stay
 * exactly as they were and are counted for a person to review.
 *
 * Real PostgreSQL (PGlite, in-process). Synthetic rows only. The registries
 * used are the production ones, cut down to the email-keyed tables, so a
 * change to how production declares those keys is exercised here.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

import { buildAccountDeletionPlan, executeAccountDeletion } from "../accountDeletionExecutor";
import { ACCOUNT_DELETION_REGISTRY, type DeletionTableEntry } from "../accountDeletionRegistry";
import { buildAccountExport, EMAIL_ONLY_LEFT_OUT_REASON } from "../accountExportExecutor";
import { ACCOUNT_EXPORT_REGISTRY, isExported, type ExportTableEntry } from "../accountExportRegistry";

const A = "user_2aaaaaaaaaaaaaaaaaaaaaaaaaa";
const B = "user_2bbbbbbbbbbbbbbbbbbbbbbbbbb";
const ADDRESS = "passed.around@example.test";

const TABLES = ["aforce_users", "early_access_signups", "aforce_web_entitlements"] as const;
const pick = <T>(registry: Readonly<Record<string, T>>): Record<string, T> =>
  Object.fromEntries(TABLES.map((t) => [t, registry[t]!]));
const DELETION: Record<string, DeletionTableEntry> = pick(ACCOUNT_DELETION_REGISTRY);
const EXPORT: Record<string, ExportTableEntry> = pick(ACCOUNT_EXPORT_REGISTRY);

const pg = new PGlite();
const db = drizzle(pg);
type Handle = Parameters<typeof buildAccountExport>[0];
const handle = db as unknown as Handle;

/** Every statement sent to the database, with its bound values. */
const sent: Array<{ text: string; params: unknown[] }> = [];
const recording = {
  execute: async (query: Parameters<Handle["execute"]>[0]) => {
    const built = db.dialect.sqlToQuery(query as never);
    sent.push({ text: built.sql, params: built.params });
    return handle.execute(query);
  },
} as unknown as Handle;

beforeAll(async () => {
  await pg.exec(`
    create table aforce_users (id text primary key, email text, stripe_customer_id text, stripe_subscription_id text);
    create table early_access_signups (id serial primary key, email text not null, source text not null default 'unknown');
    create table aforce_web_entitlements (
      id serial primary key, user_id text, email text not null, plan_id text not null, external_ref text not null
    );
  `);
});

beforeEach(async () => {
  sent.length = 0;
  await pg.exec(`truncate aforce_users, early_access_signups, aforce_web_entitlements restart identity`);
});

const dump = async (): Promise<unknown> => ({
  users: (await pg.query(`select * from aforce_users order by id`)).rows,
  signups: (await pg.query(`select * from early_access_signups order by id`)).rows,
  plans: (await pg.query(`select * from aforce_web_entitlements order by id`)).rows,
});

/** Rows someone else created under ADDRESS. None carries A's member id. */
async function seedSomeoneElsesRows(): Promise<void> {
  await pg.query(`insert into early_access_signups (email, source) values ($1, 'OTHER-waitlist')`, [ADDRESS.toUpperCase()]);
  await pg.query(
    `insert into aforce_web_entitlements (user_id, email, plan_id, external_ref) values
       (null, $1, 'OTHER-plan-unclaimed', 'ref-1'),
       ($2,   $1, 'OTHER-plan-claimed',   'ref-2')`,
    [ADDRESS, B],
  );
}

const SCENARIOS: ReadonlyArray<{ name: string; seed: () => Promise<void> }> = [
  {
    name: "stale: A's account row keeps an address A no longer uses",
    seed: async () => {
      await pg.query(`insert into aforce_users (id, email) values ($1, $2)`, [A, ADDRESS]);
      await seedSomeoneElsesRows();
    },
  },
  {
    name: "recycled: A is the new holder of a mailbox someone else used before",
    seed: async () => {
      await seedSomeoneElsesRows();
      await pg.query(`insert into aforce_users (id, email) values ($1, $2)`, [A, ADDRESS]);
    },
  },
  {
    name: "formerly shared: the other account holding the address was deleted",
    seed: async () => {
      await pg.query(`insert into aforce_users (id, email) values ($1, $2), ($3, $2)`, [A, ADDRESS, B]);
      await seedSomeoneElsesRows();
      // B's account goes; B's email-keyed rows were held by B's own deletion.
      const first = await executeAccountDeletion(handle, B, DELETION);
      expect(first.accountRowDeleted).toBe(true);
      expect((await pg.query(`select id from aforce_users`)).rows).toEqual([{ id: A }]);
    },
  },
];

describe.each(SCENARIOS)("$name", ({ seed }) => {
  beforeEach(async () => {
    await seed();
    // A's own plan row, tied to A by member id and filed under another address.
    await pg.query(
      `insert into aforce_web_entitlements (user_id, email, plan_id, external_ref) values ($1, 'a.now@example.test', 'A-plan', 'ref-a')`,
      [A],
    );
    sent.length = 0;
  });

  it("export gives A nothing that only the address ties to A", async () => {
    const doc = await buildAccountExport(recording, A, EXPORT);
    const text = JSON.stringify(doc);
    for (const theirs of ["OTHER-waitlist", "OTHER-plan-unclaimed", "OTHER-plan-claimed", B]) {
      expect(text).not.toContain(theirs);
    }
    expect(doc.data["early_access_signups"]).toBeUndefined();
    expect(doc.contents.map((c) => c.section)).not.toContain("early_access_signups");
    // What is tied to A by member id still comes out.
    expect(doc.data["aforce_web_entitlements"]?.map((r) => r["plan_id"])).toEqual(["A-plan"]);
    expect(doc.data["aforce_users"]?.map((r) => r["id"])).toEqual([A]);
  });

  it("export never sends the address to the database", async () => {
    await buildAccountExport(recording, A, EXPORT);
    expect(sent.length).toBeGreaterThan(0);
    for (const q of sent) {
      expect(q.text.toLowerCase()).not.toContain("email");
      expect(q.params.map((p) => String(p).toLowerCase())).not.toContain(ADDRESS);
    }
  });

  it("deletion removes A's account and leaves every email-keyed row as it was", async () => {
    const before = (await dump()) as { signups: unknown; plans: unknown };
    const result = await executeAccountDeletion(recording, A, DELETION);
    const after = (await dump()) as { users: unknown[]; signups: unknown; plans: unknown };
    expect(result.accountRowDeleted).toBe(true);
    expect(after.users).toEqual([]);
    expect(after.signups).toEqual(before.signups);
    expect(after.plans).toEqual(before.plans);
    expect(result.purged).toEqual({ aforce_users: 1 });
    expect(result.anonymised).toEqual({});
  });

  it("deletion counts the held rows and names the table, without the address", async () => {
    const result = await executeAccountDeletion(recording, A, DELETION);
    // Sprint 005: the two plan rows filed under the address and not tied to
    // A by member id are retained either way, and are now counted too.
    expect(result.heldForReview).toEqual({ early_access_signups: 1, aforce_web_entitlements: 2 });
    expect(result.unresolvedTables).toEqual(["aforce_web_entitlements", "early_access_signups"]);
    expect(result.complete).toBe(false);
    expect(JSON.stringify(result).toLowerCase()).not.toContain(ADDRESS);
  });

  it("deletion sends no DELETE or UPDATE that carries the address", async () => {
    await executeAccountDeletion(recording, A, DELETION);
    const writes = sent.filter((q) => /^\s*(delete|update)\b/i.test(q.text));
    expect(writes.length).toBeGreaterThan(0);
    for (const q of writes) {
      expect(q.text.toLowerCase()).not.toContain("email");
      expect(q.params.map((p) => String(p).toLowerCase())).not.toContain(ADDRESS);
    }
  });

  it("a second deletion run finds the same held rows and still deletes nothing", async () => {
    await executeAccountDeletion(handle, A, DELETION);
    const before = await dump();
    const again = await executeAccountDeletion(handle, A, DELETION);
    expect(again.purged).toEqual({});
    expect(again.accountRowDeleted).toBe(false);
    // The account row is gone, so there is no address to count by.
    expect(again.heldForReview).toEqual({});
    expect(await dump()).toEqual(before);
  });
});

describe("the notice gives nothing away", () => {
  it("is the same whether or not an email-keyed row exists", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, $2)`, [A, ADDRESS]);
    const none = await buildAccountExport(handle, A, EXPORT, { now: () => new Date(0) });
    await seedSomeoneElsesRows();
    const some = await buildAccountExport(handle, A, EXPORT, { now: () => new Date(0) });
    expect(some).toEqual(none);
    expect(none.leftOut).toEqual([
      { label: "Your early-access signup", reason: EMAIL_ONLY_LEFT_OUT_REASON },
      { label: "Your plan and renewal dates", reason: EMAIL_ONLY_LEFT_OUT_REASON },
    ]);
  });

  it("is given even when the account has no email, or no account row exists", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, null)`, [A]);
    for (const id of [A, "user_2nobodynobodynobodynobody"]) {
      const doc = await buildAccountExport(handle, id, EXPORT);
      expect(doc.leftOut.map((l) => l.reason)).toEqual([EMAIL_ONLY_LEFT_OUT_REASON, EMAIL_ONLY_LEFT_OUT_REASON]);
    }
  });
});

describe("deletion with nothing to hold", () => {
  it("an account with no email holds nothing and reports nothing", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, null)`, [A]);
    await seedSomeoneElsesRows();
    const result = await executeAccountDeletion(handle, A, DELETION);
    expect(result.heldForReview).toEqual({});
    expect(result.unresolvedTables).toEqual([]);
    expect((await pg.query(`select count(*)::int n from early_access_signups`)).rows).toEqual([{ n: 1 }]);
  });

  it("an email with no email-keyed rows reports nothing", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, $2)`, [A, ADDRESS]);
    const result = await executeAccountDeletion(handle, A, DELETION);
    expect(result.heldForReview).toEqual({});
    expect(result.unresolvedTables).toEqual([]);
    expect(result.accountRowDeleted).toBe(true);
  });
});

describe("the production registries", () => {
  it("still declare the email-keyed tables this test stands on", () => {
    const deletion = buildAccountDeletionPlan().filter((s) => s.match === "email");
    expect(deletion.map((s) => `${s.table}.${s.column}`)).toEqual(["early_access_signups.email"]);
    const exported = Object.entries(ACCOUNT_EXPORT_REGISTRY)
      .filter(([, e]) => isExported(e) && e.keys.some((k) => k.match === "email"))
      .map(([t]) => t);
    expect(exported.sort()).toEqual(["aforce_web_entitlements", "early_access_signups"]);
  });
});
