/**
 * Beta Sprint 005 (SS-04): deletion and export account for every record they
 * leave behind, and neither says "complete" when it is not.
 *
 * Sprint 004 stopped deleting or exporting on an email match and counted the
 * waitlist rows it held. Four things were still unaccounted for:
 *
 *  1. plan rows filed under the account email but not tied to the member by
 *     id: retained, never counted, never named;
 *  2. rows kept on purpose (billing, another member's record): not counted;
 *  3. a repeat run, after the account row is gone, could not look for
 *     email-keyed rows and reported nothing, which read as "nothing left";
 *  4. a table whose parent table is missing was reported as cleanly skipped
 *     while its rows stayed.
 * The export had no statement of completeness at all.
 *
 * None of the fixes deletes or exports one more row than before. That is
 * asserted here against bystander rows and against the statements sent.
 *
 * Real PostgreSQL (PGlite, in-process). Synthetic rows only.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

import { executeAccountDeletion } from "../accountDeletionExecutor";
import { ACCOUNT_DELETION_REGISTRY, type DeletionTableEntry } from "../accountDeletionRegistry";
import {
  buildAccountExport,
  EMAIL_ONLY_LEFT_OUT_REASON,
  INCOMPLETE_EXPORT_NOTE,
} from "../accountExportExecutor";
import { ACCOUNT_EXPORT_REGISTRY, type ExportTableEntry } from "../accountExportRegistry";

const A = "user_2aaaaaaaaaaaaaaaaaaaaaaaaaa";
const B = "user_2bbbbbbbbbbbbbbbbbbbbbbbbbb";
const ADDRESS = "held.for.review@example.test";

const TABLES = ["aforce_users", "early_access_signups", "aforce_web_entitlements"] as const;
const pick = <T>(registry: Readonly<Record<string, T>>): Record<string, T> =>
  Object.fromEntries(TABLES.map((t) => [t, registry[t]!]));
const DELETION: Record<string, DeletionTableEntry> = pick(ACCOUNT_DELETION_REGISTRY);
const EXPORT: Record<string, ExportTableEntry> = pick(ACCOUNT_EXPORT_REGISTRY);

const pg = new PGlite();
const db = drizzle(pg);
type Handle = Parameters<typeof buildAccountExport>[0];
const handle = db as unknown as Handle;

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
    create table notes (id serial primary key, user_id text not null, body text);
    create table note_parents (id serial primary key, user_id text not null);
    create table note_children (id serial primary key, parent_id int not null, body text);
  `);
});

beforeEach(async () => {
  sent.length = 0;
  await pg.exec(
    `truncate aforce_users, early_access_signups, aforce_web_entitlements, notes, note_parents, note_children restart identity`,
  );
});

const dump = async (): Promise<{ users: unknown[]; signups: unknown[]; plans: unknown[] }> => ({
  users: (await pg.query(`select * from aforce_users order by id`)).rows,
  signups: (await pg.query(`select * from early_access_signups order by id`)).rows,
  plans: (await pg.query(`select * from aforce_web_entitlements order by id`)).rows,
});

/**
 * A, with: one waitlist row and two plan rows under A's address that A's id
 * does not select (one unclaimed, one carrying B's id), and two plan rows
 * that A's id does select (one of them also under the address).
 */
async function seedA(): Promise<void> {
  await pg.query(`insert into aforce_users (id, email) values ($1, $2)`, [A, ADDRESS]);
  await pg.query(`insert into early_access_signups (email, source) values ($1, 'waitlist')`, [ADDRESS.toUpperCase()]);
  await pg.query(
    `insert into aforce_web_entitlements (user_id, email, plan_id, external_ref) values
       (null, $1, 'plan-unclaimed',      'ref-1'),
       ($2,   $1, 'plan-claimed-by-B',   'ref-2'),
       ($3,   $1, 'plan-A-same-address', 'ref-3'),
       ($3,   'a.other@example.test', 'plan-A-other-address', 'ref-4')`,
    [ADDRESS, B, A],
  );
}

describe("deletion accounts for what it leaves", () => {
  beforeEach(seedA);

  it("counts every email-only row, purge-keyed or retain-keyed, and no row twice", async () => {
    const result = await executeAccountDeletion(handle, A, DELETION);
    // One waitlist row; two plan rows the address selects and A's id does not.
    expect(result.heldForReview).toEqual({ early_access_signups: 1, aforce_web_entitlements: 2 });
    expect(result.unresolvedTables).toEqual(["aforce_web_entitlements", "early_access_signups"]);
    // The two plan rows A's id selects are kept on purpose, counted once.
    expect(result.retained).toEqual({ aforce_web_entitlements: 2 });
    const kept = (await dump()).plans.length;
    expect(result.heldForReview["aforce_web_entitlements"]! + result.retained["aforce_web_entitlements"]!).toBe(kept);
  });

  it("is not complete while any row is held", async () => {
    const result = await executeAccountDeletion(handle, A, DELETION);
    expect(result.accountRowDeleted).toBe(true);
    expect(result.complete).toBe(false);
    expect(result.uncheckedTables).toEqual([]);
  });

  it("a repeat run reports the email-keyed tables as not checked, never as clean", async () => {
    await executeAccountDeletion(handle, A, DELETION);
    const before = await dump();
    const again = await executeAccountDeletion(handle, A, DELETION);
    expect(again.accountRowDeleted).toBe(false);
    expect(again.purged).toEqual({});
    // No account row, so no address to look with. The rows are still there.
    expect(again.heldForReview).toEqual({});
    expect(again.uncheckedTables).toEqual(["aforce_web_entitlements", "early_access_signups"]);
    expect(again.complete).toBe(false);
    expect(await dump()).toEqual(before);
  });

  it("a member id with no account row is never reported complete", async () => {
    const result = await executeAccountDeletion(handle, "user_2nobodynobodynobodynobody", DELETION);
    expect(result.complete).toBe(false);
    expect(result.uncheckedTables.length).toBeGreaterThan(0);
  });

  it("another account holding the address: nothing counted, tables named, not complete", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, $2)`, [B, ADDRESS]);
    const result = await executeAccountDeletion(recording, A, DELETION);
    expect(result.heldForReview).toEqual({});
    expect(result.unresolvedTables).toEqual(["aforce_web_entitlements", "early_access_signups"]);
    expect(result.complete).toBe(false);
    // The rows were not even looked up by the address.
    const lookups = sent.filter((q) => /early_access_signups|aforce_web_entitlements/.test(q.text));
    for (const q of lookups) expect(q.params.map((p) => String(p).toLowerCase())).not.toContain(ADDRESS);
  });

  it("returns counts and table names only: no address, no other member's id", async () => {
    const text = JSON.stringify(await executeAccountDeletion(handle, A, DELETION)).toLowerCase();
    expect(text).not.toContain(ADDRESS);
    expect(text).not.toContain(B.toLowerCase());
    expect(text).not.toContain("plan-");
  });
});

describe("the accounting does not broaden deletion", () => {
  beforeEach(seedA);

  it("removes exactly what Sprint 004 removed: the account row, nothing else", async () => {
    const before = await dump();
    const result = await executeAccountDeletion(recording, A, DELETION);
    const after = await dump();
    expect(result.purged).toEqual({ aforce_users: 1 });
    expect(result.anonymised).toEqual({});
    expect(after.users).toEqual([]);
    expect(after.signups).toEqual(before.signups);
    expect(after.plans).toEqual(before.plans);
  });

  it("every statement the accounting adds is a SELECT", async () => {
    await executeAccountDeletion(recording, A, DELETION);
    const writes = sent.filter((q) => !/^\s*select\b/i.test(q.text));
    // The one write: the account row, by member id.
    expect(writes.map((q) => q.text.replace(/\s+/g, " ").trim())).toEqual(['delete from "aforce_users" where "id" = $1']);
    expect(writes[0]!.params).toEqual([A]);
    for (const q of sent.filter((q) => q.params.map((p) => String(p).toLowerCase()).includes(ADDRESS))) {
      expect(q.text).toMatch(/^\s*select\b/i);
    }
  });

  it("leaves a bystander with the same address pattern untouched", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, 'b@example.test')`, [B]);
    await pg.query(`insert into early_access_signups (email, source) values ('b@example.test', 'B-waitlist')`);
    await executeAccountDeletion(handle, A, DELETION);
    expect((await pg.query(`select id from aforce_users`)).rows).toEqual([{ id: B }]);
    expect((await pg.query(`select source from early_access_signups order by id`)).rows).toEqual([
      { source: "waitlist" },
      { source: "B-waitlist" },
    ]);
  });
});

describe("deletion that leaves nothing behind", () => {
  it("is complete when no email-keyed row and no unresolved table exists", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, $2)`, [A, ADDRESS]);
    const result = await executeAccountDeletion(handle, A, DELETION);
    expect(result.accountRowDeleted).toBe(true);
    expect(result.heldForReview).toEqual({});
    expect(result.unresolvedTables).toEqual([]);
    expect(result.uncheckedTables).toEqual([]);
    expect(result.retained).toEqual({});
    expect(result.complete).toBe(true);
  });

  it("rows kept on purpose by member id are counted and do not block completion", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, null)`, [A]);
    await pg.query(
      `insert into aforce_web_entitlements (user_id, email, plan_id, external_ref) values ($1, 'x@example.test', 'p', 'r')`,
      [A],
    );
    const result = await executeAccountDeletion(handle, A, DELETION);
    expect(result.retained).toEqual({ aforce_web_entitlements: 1 });
    expect(result.complete).toBe(true);
  });

  it("a retained row that another key of the same table deleted is not reported as kept", async () => {
    const registry: Record<string, DeletionTableEntry> = {
      notes: {
        keys: [
          { column: "user_id", action: "purge" },
          { column: "body", action: "retain", retainReason: "other_member_record" },
        ],
      },
    };
    await pg.query(`insert into notes (user_id, body) values ($1, $1), ($2, $1)`, [A, B]);
    const result = await executeAccountDeletion(handle, A, registry);
    expect(result.purged).toEqual({ notes: 1 });
    // Only B's row, which names A as author, is left.
    expect(result.retained).toEqual({ notes: 1 });
  });
});

describe("a table whose parent is missing", () => {
  const registry: Record<string, DeletionTableEntry> = {
    note_children: {
      keys: [
        {
          column: "parent_id",
          action: "purge",
          match: "indirect",
          via: { table: "note_parents_missing", joinColumn: "id", memberColumn: "user_id" },
        },
      ],
    },
  };

  it("is unresolved, not skipped: its rows are still there", async () => {
    await pg.query(`insert into note_children (parent_id, body) values (1, 'left behind')`);
    const result = await executeAccountDeletion(handle, A, registry);
    expect(result.skippedTables).toEqual([]);
    expect(result.unresolvedTables).toEqual(["note_children"]);
    expect(result.complete).toBe(false);
    expect((await pg.query(`select count(*)::int n from note_children`)).rows).toEqual([{ n: 1 }]);
  });

  it("a table that is itself absent is still a clean skip", async () => {
    const result = await executeAccountDeletion(handle, A, { not_a_table: { keys: [{ column: "user_id", action: "purge" }] } });
    expect(result.skippedTables).toEqual(["not_a_table"]);
    expect(result.unresolvedTables).toEqual([]);
    expect(result.complete).toBe(true);
  });
});

describe("export says whether it is complete", () => {
  const PLAIN: Record<string, ExportTableEntry> = { notes: { label: "Your notes", keys: [{ column: "user_id" }] } };

  it("is never complete when a table has an email key, with or without such a row", async () => {
    await pg.query(`insert into aforce_users (id, email) values ($1, $2)`, [A, ADDRESS]);
    const none = await buildAccountExport(handle, A, EXPORT, { now: () => new Date(0) });
    await pg.exec(`truncate aforce_users`);
    await seedA();
    const some = await buildAccountExport(handle, A, EXPORT, { now: () => new Date(0) });
    for (const doc of [none, some]) {
      expect(doc.complete).toBe(false);
      expect(doc.about).toContain(INCOMPLETE_EXPORT_NOTE);
      expect(doc.leftOut.map((l) => l.reason)).toEqual([EMAIL_ONLY_LEFT_OUT_REASON, EMAIL_ONLY_LEFT_OUT_REASON]);
    }
    // The statement of completeness reveals nothing about held rows.
    expect(some.complete).toBe(none.complete);
    expect(some.about).toEqual(none.about);
    expect(some.leftOut).toEqual(none.leftOut);
  });

  it("still exports only rows tied by member id", async () => {
    await seedA();
    const doc = await buildAccountExport(recording, A, EXPORT);
    expect(doc.data["aforce_web_entitlements"]?.map((r) => r["plan_id"]).sort()).toEqual([
      "plan-A-other-address",
      "plan-A-same-address",
    ]);
    expect(doc.data["early_access_signups"]).toBeUndefined();
    for (const q of sent) expect(q.params.map((p) => String(p).toLowerCase())).not.toContain(ADDRESS);
  });

  it("is complete only when nothing is left out, cut short or missing", async () => {
    await pg.query(`insert into notes (user_id, body) values ($1, 'one'), ($1, 'two')`, [A]);
    const whole = await buildAccountExport(handle, A, PLAIN);
    expect(whole.complete).toBe(true);
    expect(whole.about).not.toContain(INCOMPLETE_EXPORT_NOTE);

    const cut = await buildAccountExport(handle, A, PLAIN, { maxRowsPerTable: 1 });
    expect(cut.contents[0]?.truncated).toBe(true);
    expect(cut.complete).toBe(false);
    expect(cut.about).toContain(INCOMPLETE_EXPORT_NOTE);

    const missing = await buildAccountExport(handle, A, { ...PLAIN, gone: { label: "Gone", keys: [{ column: "user_id" }] } });
    expect(missing.notInDatabase).toEqual(["gone"]);
    expect(missing.complete).toBe(false);
  });

  it("the production export is not complete: it leaves records out by design", async () => {
    const doc = await buildAccountExport(handle, A, ACCOUNT_EXPORT_REGISTRY);
    expect(doc.leftOut.length).toBeGreaterThan(0);
    expect(doc.complete).toBe(false);
  });
});
