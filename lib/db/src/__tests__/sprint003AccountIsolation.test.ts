/**
 * Beta Sprint 003 (SS-04): account isolation in export and deletion.
 *
 * Two holes these tests close, on a real PostgreSQL (PGlite, in-process),
 * with synthetic rows only:
 *
 *  1. `aforce_users.email` is not unique and is never updated after the row
 *     is created. Two accounts can hold the same address. An email match
 *     would then export, or delete, the other account's rows.
 *  2. JSON columns are open-ended. A secret or another member's id inside
 *     one was written to the export unchanged.
 *
 * The executors take the registry as an argument, so the tables here are a
 * small stand-in for the schema; the statements are the production ones.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

import { executeAccountDeletion, readExclusiveAccountEmail } from "../accountDeletionExecutor";
import type { DeletionTableEntry } from "../accountDeletionRegistry";
import { buildAccountExport, EMAIL_ONLY_LEFT_OUT_REASON } from "../accountExportExecutor";
import { OTHER_MEMBER, type ExportTableEntry } from "../accountExportRegistry";

const A = "user_2aaaaaaaaaaaaaaaaaaaaaaaaaa";
const B = "user_2bbbbbbbbbbbbbbbbbbbbbbbbbb";
const SHARED = "same.person@example.test";

const pg = new PGlite();
const db = drizzle(pg);
type Handle = Parameters<typeof buildAccountExport>[0];
const handle = db as unknown as Handle;

const DELETION: Readonly<Record<string, DeletionTableEntry>> = {
  aforce_users: { keys: [{ column: "id", action: "purge" }] },
  early_access_signups: { keys: [{ column: "email", action: "purge", match: "email" }] },
  aforce_web_entitlements: {
    keys: [
      { column: "user_id", action: "retain", retainReason: "billing" },
      { column: "email", action: "retain", retainReason: "billing", match: "email" },
    ],
  },
  aforce_notes: { keys: [{ column: "user_id", action: "purge" }] },
};

const EXPORT: Readonly<Record<string, ExportTableEntry>> = {
  aforce_users: { label: "Your account", keys: [{ column: "id" }] },
  early_access_signups: { label: "Your early-access signup", keys: [{ column: "email", match: "email" }] },
  aforce_web_entitlements: {
    label: "Your plan and renewal dates",
    keys: [{ column: "user_id" }, { column: "email", match: "email" }],
  },
  aforce_notes: { label: "Notes", keys: [{ column: "user_id" }] },
};

beforeAll(async () => {
  await pg.exec(`
    create table aforce_users (id text primary key, email text);
    create table early_access_signups (id serial primary key, email text not null, note text);
    create table aforce_web_entitlements (id serial primary key, user_id text, email text not null, plan text);
    create table aforce_notes (id serial primary key, user_id text not null, payload jsonb not null);
  `);
});

beforeEach(async () => {
  await pg.exec(`
    truncate aforce_users, early_access_signups, aforce_web_entitlements, aforce_notes restart identity;
  `);
});

const count = async (table: string): Promise<number> =>
  Number((await pg.query<{ n: string }>(`select count(*)::text as n from ${table}`)).rows[0]?.n);

async function seedSharedEmail(): Promise<void> {
  // A's row kept an address A no longer signs in with; B verified it since.
  await pg.query(`insert into aforce_users (id, email) values ($1, $2), ($3, $4)`, [A, SHARED, B, SHARED.toUpperCase()]);
  await pg.query(`insert into early_access_signups (email, note) values ($1, 'B-waitlist')`, [SHARED]);
  await pg.query(
    `insert into aforce_web_entitlements (user_id, email, plan) values (null, $1, 'B-plan-by-email'), ($2, 'a@example.test', 'A-plan-by-id')`,
    [SHARED, A],
  );
  await pg.query(`insert into aforce_notes (user_id, payload) values ($1, '{}'), ($2, '{}')`, [A, B]);
}

describe("an email held by two accounts selects nobody's rows", () => {
  it("is reported as shared, whatever the case, and never returned", async () => {
    await seedSharedEmail();
    expect(await readExclusiveAccountEmail(handle, A)).toEqual({ email: null, shared: true, accountRowFound: true });
    expect(await readExclusiveAccountEmail(handle, B)).toEqual({ email: null, shared: true, accountRowFound: true });
  });

  it("an email only this account holds is returned", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, $2), ($3, 'b@example.test')`, [A, SHARED, B]);
    expect(await readExclusiveAccountEmail(handle, A)).toEqual({ email: SHARED, shared: false, accountRowFound: true });
  });

  it("no account row, or no email, is neither an email nor shared", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, null), ($2, null)`, [A, B]);
    expect(await readExclusiveAccountEmail(handle, A)).toEqual({ email: null, shared: false, accountRowFound: true });
    // Sprint 005: a missing account row is told apart from an account with no email.
    expect(await readExclusiveAccountEmail(handle, "user_nobody")).toEqual({
      email: null,
      shared: false,
      accountRowFound: false,
    });
  });

  it("export: rows matched only by the shared email are left out, and the file says so", async () => {
    await seedSharedEmail();
    const doc = await buildAccountExport(handle, A, EXPORT);
    expect(doc.data["early_access_signups"]).toBeUndefined();
    expect(doc.data["aforce_web_entitlements"]?.map((r) => r["plan"])).toEqual(["A-plan-by-id"]);
    expect(JSON.stringify(doc)).not.toContain("B-waitlist");
    expect(JSON.stringify(doc)).not.toContain("B-plan-by-email");
    expect(doc.leftOut).toContainEqual({ label: "Your early-access signup", reason: EMAIL_ONLY_LEFT_OUT_REASON });
  });

  // Sprint 004 reversed this case: an email nobody else holds is still not
  // proof of ownership. See sprint004EmailOwnership.test.ts.
  it("export: an email of their own selects nothing either, and the same notice is given", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, $2), ($3, 'b@example.test')`, [A, SHARED, B]);
    await pg.query(`insert into early_access_signups (email, note) values ($1, 'A-waitlist'), ('b@example.test', 'B-waitlist')`, [
      SHARED.toUpperCase(),
    ]);
    const doc = await buildAccountExport(handle, A, EXPORT);
    expect(doc.data["early_access_signups"]).toBeUndefined();
    expect(JSON.stringify(doc)).not.toContain("waitlist");
    expect(doc.leftOut).toContainEqual({ label: "Your early-access signup", reason: EMAIL_ONLY_LEFT_OUT_REASON });
  });

  it("deletion: the shared-email rows are untouched and named; the member's own rows still go", async () => {
    await seedSharedEmail();
    const result = await executeAccountDeletion(handle, A, DELETION);
    // Sprint 005: the retained plan table has an email key too, and is named.
    expect(result.unresolvedTables).toEqual(["aforce_web_entitlements", "early_access_signups"]);
    expect(result.complete).toBe(false);
    expect(await count("early_access_signups")).toBe(1);
    expect(result.purged).toEqual({ aforce_notes: 1, aforce_users: 1 });
    expect(result.accountRowDeleted).toBe(true);
    // The bystander is whole.
    expect((await pg.query(`select id from aforce_users`)).rows).toEqual([{ id: B }]);
    expect((await pg.query(`select user_id from aforce_notes`)).rows).toEqual([{ user_id: B }]);
    expect(await count("aforce_web_entitlements")).toBe(2);
  });

  it("deletion: with an email of their own the waitlist row is held and counted, not removed", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, $2), ($3, 'b@example.test')`, [A, SHARED, B]);
    await pg.query(`insert into early_access_signups (email) values ($1), ('b@example.test')`, [SHARED.toUpperCase()]);
    const result = await executeAccountDeletion(handle, A, DELETION);
    expect(result.unresolvedTables).toEqual(["early_access_signups"]);
    expect(result.heldForReview).toEqual({ early_access_signups: 1 });
    expect(result.purged["early_access_signups"]).toBeUndefined();
    expect(await count("early_access_signups")).toBe(2);
  });
});

describe("export: JSON columns get the same rules as columns", () => {
  const payload = {
    drink: "water",
    accessToken: "SYNTHETIC-ACCESS",
    nested: {
      refresh_token: "SYNTHETIC-REFRESH",
      clientSecret: "SYNTHETIC-SECRET",
      device: { push_token_hash: "SYNTHETIC-HASH", model: "phone" },
    },
    sharedWith: [{ userId: B, label: "friend" }, { userId: A, label: "me" }],
    invitedBy: B,
    mentions: [B, A, "user_short"],
    count: 3,
    when: "2026-01-01T00:00:00.000Z",
  };

  it("drops secret-named keys at any depth and unnames every other account id", async () => {
    await pg.query(`insert into aforce_users (id) values ($1), ($2)`, [A, B]);
    await pg.query(`insert into aforce_notes (user_id, payload) values ($1, $2::jsonb)`, [A, JSON.stringify(payload)]);
    const doc = await buildAccountExport(handle, A, EXPORT);
    const text = JSON.stringify(doc);
    for (const leaked of ["SYNTHETIC-ACCESS", "SYNTHETIC-REFRESH", "SYNTHETIC-SECRET", "SYNTHETIC-HASH", B]) {
      expect(text).not.toContain(leaked);
    }
    expect(doc.data["aforce_notes"]?.[0]?.["payload"]).toEqual({
      drink: "water",
      nested: { device: { model: "phone" } },
      sharedWith: [{ userId: OTHER_MEMBER, label: "friend" }, { userId: A, label: "me" }],
      invitedBy: OTHER_MEMBER,
      mentions: [OTHER_MEMBER, A, "user_short"],
      count: 3,
      when: "2026-01-01T00:00:00.000Z",
    });
  });

  it("writes nothing while doing so", async () => {
    await pg.query(`insert into aforce_users (id) values ($1)`, [A]);
    await pg.query(`insert into aforce_notes (user_id, payload) values ($1, $2::jsonb)`, [A, JSON.stringify(payload)]);
    await buildAccountExport(handle, A, EXPORT);
    const stored = (await pg.query<{ payload: unknown }>(`select payload from aforce_notes`)).rows[0]?.payload;
    expect(stored).toEqual(payload);
  });
});
