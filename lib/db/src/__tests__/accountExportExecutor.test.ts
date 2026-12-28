/**
 * Member data export against a real PostgreSQL (PGlite, in-process).
 *
 * The whole schema is created from `../schema`, the member being exported
 * AND a bystander are seeded in every table, the export runs, and the
 * document is checked against the database. The statements that run are the
 * statements production runs.
 *
 * The seeding mirrors `accountDeletionExecutor.test.ts` on purpose: the same
 * rows that deletion must remove are the rows export must find. CHECK
 * constraints are dropped and foreign-key triggers are off while seeding.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { is } from "drizzle-orm";
import { PgTable, getTableConfig, type PgColumn } from "drizzle-orm/pg-core";

import * as schema from "../schema";
import { ACCOUNT_DELETION_REGISTRY, MEMBER_ID_COLUMN } from "../accountDeletionRegistry";
import {
  ACCOUNT_EXPORT_REGISTRY,
  LEFT_OUT_TEXT,
  OTHER_MEMBER,
  SECRET_COLUMN,
  isExported,
  type ExportedTable,
} from "../accountExportRegistry";
import {
  ACCOUNT_EXPORT_FORMAT,
  EMAIL_ONLY_LEFT_OUT_REASON,
  buildAccountExport,
  type AccountExportDocument,
} from "../accountExportExecutor";

const A = "user_exported_A";
const B = "user_bystander_B";
const A_EMAIL = "Member.A@example.test";
const B_EMAIL = "member.b@example.test";
const ACCOUNT_TABLE = "aforce_users";
const A_ANALYTICS = "analytics-id-of-A";
const B_ANALYTICS = "analytics-id-of-B";
const A_PROGRESSION = "progression-of-A";
const B_PROGRESSION = "progression-of-B";

const pg = new PGlite();
const db = drizzle(pg);
type Handle = Parameters<typeof buildAccountExport>[0];
const handle = db as unknown as Handle;

const tables = new Map<string, PgColumn[]>();
for (const value of Object.values(schema)) {
  if (!is(value, PgTable)) continue;
  const config = getTableConfig(value);
  tables.set(config.name, config.columns);
}

let seq = 0;
function filler(column: PgColumn): unknown {
  seq += 1;
  const type = column.getSQLType().toLowerCase();
  if (type.endsWith("[]")) return "{}";
  if (type.startsWith("uuid")) return `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
  if (/^(integer|bigint|smallint|serial|bigserial|real|double|numeric|decimal)/.test(type)) return seq;
  if (type.startsWith("boolean")) return true;
  if (type.startsWith("timestamp")) return new Date(Date.UTC(2026, 0, 1, 0, 0, seq)).toISOString();
  if (type.startsWith("date")) return "2026-01-01";
  if (type.startsWith("json")) return "{}";
  if (type.startsWith("bytea")) return new Uint8Array([0]);
  // Marked so a leaked text value is unmistakable in the document.
  return `filler-${seq}-end`;
}

const q = (name: string): string => `"${name.replace(/"/g, '""')}"`;

async function insert(table: string, overrides: Record<string, unknown>): Promise<void> {
  const columns = tables.get(table);
  if (!columns) throw new Error(`no such table ${table}`);
  const names: string[] = [];
  const values: unknown[] = [];
  for (const column of columns) {
    const type = column.getSQLType().toLowerCase();
    if (column.name in overrides) {
      names.push(column.name);
      values.push(overrides[column.name]);
    } else if (/serial/.test(type)) {
      continue;
    } else if (MEMBER_ID_COLUMN.test(column.name)) {
      seq += 1;
      names.push(column.name);
      values.push(`user_other_${seq}`);
    } else {
      names.push(column.name);
      values.push(filler(column));
    }
  }
  await pg.query(
    `insert into ${q(table)} (${names.map(q).join(",")}) values (${names.map((_, i) => `$${i + 1}`).join(",")})`,
    values,
  );
}

async function counts(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const table of tables.keys()) {
    const r = await pg.query<{ n: number }>(`select count(*)::int n from ${q(table)}`);
    out[table] = r.rows[0]?.n ?? 0;
  }
  return out;
}

/** One row per deletion-registry key for A, and a full set for B. */
async function seed(): Promise<void> {
  await pg.exec("set session_replication_role = replica");
  for (const [table, entry] of Object.entries(ACCOUNT_DELETION_REGISTRY)) {
    const columns = tables.get(table) ?? [];
    if (table === ACCOUNT_TABLE) {
      await insert(table, { id: A, email: A_EMAIL });
      await insert(table, { id: B, email: B_EMAIL });
      continue;
    }
    if (entry.keys.length === 0) {
      await insert(table, {});
      continue;
    }
    for (const key of entry.keys) {
      const match = key.match ?? "member_id";
      if (match === "derived") {
        await insert(table, {});
      } else if (match === "email") {
        await insert(table, { [key.column]: A_EMAIL.toLowerCase() });
        await insert(table, { [key.column]: B_EMAIL });
      } else if (match === "indirect") {
        const analytics = key.via?.table === "aforce_analytics_identities";
        await insert(table, { [key.column]: analytics ? A_ANALYTICS : A_PROGRESSION });
        await insert(table, { [key.column]: analytics ? B_ANALYTICS : B_PROGRESSION });
      } else {
        const extra: Record<string, unknown> = {};
        if (table === "aforce_analytics_identities") extra["analytics_id"] = A_ANALYTICS;
        if (table === "aforce_rtp_progressions" && key.column === "athlete_user_id") extra["id"] = A_PROGRESSION;
        await insert(table, { [key.column]: A, ...extra });
      }
    }
    const extraB: Record<string, unknown> = {};
    if (table === "aforce_analytics_identities") extraB["analytics_id"] = B_ANALYTICS;
    if (table === "aforce_rtp_progressions") extraB["id"] = B_PROGRESSION;
    if (entry.keys.some((k) => (k.match ?? "member_id") === "member_id")) {
      for (const column of columns) if (MEMBER_ID_COLUMN.test(column.name)) extraB[column.name] = B;
      await insert(table, extraB);
    }
  }
  await pg.exec("set session_replication_role = origin");
}

const exported = Object.entries(ACCOUNT_EXPORT_REGISTRY).filter((e): e is [string, ExportedTable] => isExported(e[1]));
const text = (doc: AccountExportDocument): string => JSON.stringify(doc);
const run = (userId = A, options = {}): Promise<AccountExportDocument> =>
  db.transaction((tx) => buildAccountExport(tx as unknown as Handle, userId, undefined, options), {
    accessMode: "read only",
    isolationLevel: "repeatable read",
  });

beforeAll(async () => {
  const { generateDrizzleJson, generateMigration } = await import("drizzle-kit/api");
  const statements = await generateMigration(
    generateDrizzleJson({}),
    generateDrizzleJson(schema as unknown as Record<string, unknown>),
  );
  for (const statement of statements) await pg.exec(statement);
  const checks = await pg.query<{ t: string; c: string }>(
    `select conrelid::regclass::text t, conname c from pg_constraint
      where contype = 'c' and connamespace = 'public'::regnamespace`,
  );
  for (const { t, c } of checks.rows) await pg.exec(`alter table ${t} drop constraint ${q(c)}`);
}, 120_000);

beforeEach(async () => {
  await pg.exec(`truncate ${[...tables.keys()].map(q).join(",")} restart identity cascade`);
  seq = 0;
  await seed();
});

describe("buildAccountExport (real PostgreSQL)", () => {
  it("has a section, with the member's rows, for every table the registry includes", async () => {
    const doc = await run();
    expect(doc.format).toBe(ACCOUNT_EXPORT_FORMAT);
    expect(doc.notInDatabase).toEqual([]);
    // A table reachable only by email has no section (Sprint 004).
    const withSection = exported.filter(([, e]) => !e.keys.every((k) => k.match === "email"));
    expect(doc.contents.map((c) => c.section)).toEqual(withSection.map(([t]) => t));
    const empty = doc.contents.filter((c) => c.rows === 0).map((c) => c.section);
    expect(empty).toEqual([]);
    for (const c of doc.contents) {
      expect(doc.data[c.section]).toHaveLength(c.rows);
      expect(c.label).toBe(ACCOUNT_EXPORT_REGISTRY[c.section]!.label);
    }
  });

  it("holds exactly the rows the member's keys select, and no one else's", async () => {
    const doc = await run();
    for (const [table, entry] of exported) {
      const where: string[] = [];
      const params: unknown[] = [];
      for (const key of entry.keys) {
        const match = key.match ?? "member_id";
        if (match === "email") {
          // An email alone selects nothing (Sprint 004).
          continue;
        } else if (match === "indirect") {
          params.push(A);
          where.push(
            `${q(key.column)} in (select ${q(key.via!.joinColumn)} from ${q(key.via!.table)} where ${q(key.via!.memberColumn)} = $${params.length})`,
          );
        } else {
          params.push(A);
          where.push(`${q(key.column)} = $${params.length}`);
        }
      }
      if (where.length === 0) {
        // Email keys only: no section at all, so no "0 rows" claim.
        expect(doc.data[table], table).toBeUndefined();
        expect(doc.contents.some((c) => c.section === table), table).toBe(false);
        continue;
      }
      const r = await pg.query<{ n: number }>(
        `select count(*)::int n from ${q(table)} where ${where.join(" or ")}`,
        params,
      );
      expect(doc.data[table], table).toHaveLength(r.rows[0]!.n);
    }
  });

  it("names no other member: the bystander and every other id are absent", async () => {
    const out = text(await run());
    expect(out).not.toContain(B);
    expect(out).not.toContain(B_EMAIL);
    expect(out).not.toContain(B_ANALYTICS);
    expect(out).not.toContain(B_PROGRESSION);
    expect(out).not.toMatch(/user_other_\d+/);
    expect(out).toContain(OTHER_MEMBER);
  });

  it("carries no secret column, listed or not, and none of their values", async () => {
    const doc = await run();
    const out = text(doc);
    for (const [table, entry] of exported) {
      for (const row of doc.data[table] ?? []) {
        for (const column of Object.keys(row)) {
          expect(SECRET_COLUMN.test(column), `${table}.${column}`).toBe(false);
          expect((entry.omit ?? []).includes(column), `${table}.${column}`).toBe(false);
        }
      }
      const hidden = (tables.get(table) ?? [])
        .map((c) => c.name)
        .filter((c) => SECRET_COLUMN.test(c) || (entry.omit ?? []).includes(c));
      if (hidden.length === 0) continue;
      const raw = await pg.query<Record<string, unknown>>(`select ${hidden.map(q).join(",")} from ${q(table)}`);
      for (const row of raw.rows) {
        for (const value of Object.values(row)) {
          if (typeof value === "string" && value.startsWith("filler-")) expect(out, `${table}: ${value}`).not.toContain(value);
        }
      }
    }
  });

  it("puts no table the registry leaves out into the file, and says why for each", async () => {
    const doc = await run();
    const out = Object.entries(ACCOUNT_EXPORT_REGISTRY).filter(([, e]) => !isExported(e));
    for (const [table] of out) expect(doc.data[table], table).toBeUndefined();
    const shown = out.filter(([, e]) => !isExported(e) && e.leftOut !== "no_member_data");
    const emailKeyed = exported.filter(([, e]) => e.keys.some((k) => k.match === "email"));
    expect(emailKeyed.length).toBeGreaterThan(0);
    expect(doc.leftOut.filter((l) => l.reason !== EMAIL_ONLY_LEFT_OUT_REASON).map((l) => l.label)).toEqual(
      shown.map(([, e]) => e.label),
    );
    expect(doc.leftOut.filter((l) => l.reason === EMAIL_ONLY_LEFT_OUT_REASON).map((l) => l.label)).toEqual(
      emailKeyed.map(([, e]) => e.label),
    );
    const reasons = new Set<string>([...Object.values(LEFT_OUT_TEXT), EMAIL_ONLY_LEFT_OUT_REASON]);
    for (const l of doc.leftOut) expect(reasons.has(l.reason), l.label).toBe(true);
    // A provider token row exists for the member, and nothing of it is here.
    expect(text(doc)).not.toMatch(/access_token|refresh_token|code_verifier/);
  });

  it("never exports a row matched only by the account email, whatever its case", async () => {
    const doc = await run();
    expect(doc.data["early_access_signups"]).toBeUndefined();
    // The plan row carrying only A's email (no member id) is not in the file.
    for (const row of doc.data["aforce_web_entitlements"] ?? []) expect(row["user_id"]).toBe(A);
  });

  it("writes nothing: every table has the same rows afterwards", async () => {
    const before = await counts();
    await run();
    await run();
    expect(await counts()).toEqual(before);
  });

  it("a member with nothing gets empty sections and nobody else's rows", async () => {
    const doc = await run("user_with_nothing");
    expect(doc.contents.every((c) => c.rows === 0)).toBe(true);
    expect(text(doc)).not.toContain(A);
    expect(text(doc)).not.toContain(B);
    expect(doc.leftOut.length).toBeGreaterThan(0);
  });

  it("says so when a table was cut short, never silently", async () => {
    await pg.exec("set session_replication_role = replica");
    await insert("aforce_intake_logs", { user_id: A });
    await insert("aforce_intake_logs", { user_id: A });
    await pg.exec("set session_replication_role = origin");
    const doc = await run(A, { maxRowsPerTable: 2 });
    const intake = doc.contents.find((c) => c.section === "aforce_intake_logs");
    expect(intake).toMatchObject({ rows: 2, truncated: true });
    expect(doc.data["aforce_intake_logs"]).toHaveLength(2);
    const account = doc.contents.find((c) => c.section === ACCOUNT_TABLE);
    expect(account).toEqual({ section: ACCOUNT_TABLE, label: "Your account", rows: 1 });
  });

  it("names a section this database has no table for", async () => {
    const doc = await buildAccountExport(handle, A, {
      aforce_intake_logs: ACCOUNT_EXPORT_REGISTRY["aforce_intake_logs"]!,
      not_a_table_here: { label: "Somewhere else", keys: [{ column: "user_id" }] },
    });
    expect(doc.notInDatabase).toEqual(["not_a_table_here"]);
    expect(doc.contents.map((c) => c.section)).toEqual(["aforce_intake_logs"]);
  });

  it("refuses an empty member id before it reaches a query", async () => {
    await expect(buildAccountExport(handle, "")).rejects.toThrow(/member id is required/);
    await expect(buildAccountExport(handle, "   ")).rejects.toThrow(/member id is required/);
  });

  it("tells the member what the file is, and that phone-only data is not in it", async () => {
    const doc = await run();
    expect(doc.about.join(" ")).toMatch(/only on your phone is not in this file/);
    expect(doc.generatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});
