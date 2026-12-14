/**
 * AI usage ledger against a real PostgreSQL engine (PGlite, in-process).
 *
 * The table is created by running the reviewed migration file itself, not by
 * a hand-copied statement, so what is tested is what would be applied. The
 * database lives in this process's memory and is discarded at exit: it has
 * no connection string and cannot reach any other database.
 */
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { getTableConfig } from "drizzle-orm/pg-core";

import { aforceAiUsage } from "../schema/aiUsage";
import { createAiUsageRepo, type AiUsageRecord } from "../aiUsageRepo";

const MIGRATION = readFileSync(path.resolve(__dirname, "../../migrations/20261214_ai_usage.sql"), "utf8");

const pg = new PGlite();
const repo = createAiUsageRepo(drizzle(pg) as never);

const REF_A = "a".repeat(64);
const REF_B = "b".repeat(64);
let seq = 0;

function row(over: Partial<AiUsageRecord> = {}): AiUsageRecord {
  seq += 1;
  return {
    requestId: `req-${seq}`,
    memberRef: REF_A,
    provider: "openai",
    model: "gpt-5.4",
    feature: "concierge.message",
    inputTokens: 1000,
    cachedInputTokens: 200,
    outputTokens: 300,
    estimatedCostMicroUsd: 6550,
    priceVersion: "list-2026-12-14",
    status: "ok",
    errorCode: null,
    ...over,
  };
}

const DAY = 86_400_000;
const window = (): [Date, Date] => [new Date(Date.now() - DAY), new Date(Date.now() + DAY)];

beforeAll(async () => {
  await pg.exec(MIGRATION);
});

beforeEach(async () => {
  await pg.exec("delete from aforce_ai_usage");
});

describe("migration 20261214_ai_usage.sql", () => {
  it("is idempotent: a second run changes nothing and raises nothing", async () => {
    await repo.record(row());
    await pg.exec(MIGRATION);
    const kept = await pg.query<{ n: number }>("select count(*)::int as n from aforce_ai_usage");
    expect(kept.rows[0]?.n).toBe(1);
  });

  it("creates exactly the columns the Drizzle schema declares, with the same nullability", async () => {
    const live = await pg.query<{ column_name: string; is_nullable: string; data_type: string }>(
      `select column_name, is_nullable, data_type from information_schema.columns
        where table_name = 'aforce_ai_usage' order by column_name`,
    );
    const declared = getTableConfig(aforceAiUsage)
      .columns.map((c) => ({ name: c.name, nullable: !c.notNull, type: c.getSQLType() }))
      .sort((a, b) => a.name.localeCompare(b.name));
    expect(live.rows.map((r) => r.column_name)).toEqual(declared.map((c) => c.name));
    expect(live.rows.map((r) => r.is_nullable === "YES")).toEqual(declared.map((c) => c.nullable));
    const liveType = (t: string): string => (t === "timestamp with time zone" ? "timestamp with time zone" : t);
    expect(live.rows.map((r) => liveType(r.data_type))).toEqual(declared.map((c) => c.type));
  });

  it("creates the constraints and indexes the Drizzle schema declares", async () => {
    const checks = await pg.query<{ conname: string }>(
      `select conname from pg_constraint where conrelid = 'aforce_ai_usage'::regclass and contype = 'c' order by conname`,
    );
    const indexes = await pg.query<{ indexname: string }>(
      `select indexname from pg_indexes where tablename = 'aforce_ai_usage' order by indexname`,
    );
    const config = getTableConfig(aforceAiUsage);
    expect(checks.rows.map((r) => r.conname)).toEqual(config.checks.map((c) => c.name).sort());
    expect(indexes.rows.map((r) => r.indexname)).toEqual(
      [...config.indexes.map((i) => i.config.name), "aforce_ai_usage_pkey"].sort(),
    );
  });

  it("touches no other table", async () => {
    const tables = await pg.query<{ tablename: string }>(
      `select tablename from pg_tables where schemaname = 'public'`,
    );
    expect(tables.rows.map((r) => r.tablename)).toEqual(["aforce_ai_usage"]);
  });
});

describe("deduplication on request_id", () => {
  it("a replayed call writes nothing and says so", async () => {
    const first = row({ requestId: "same" });
    expect(await repo.record(first)).toBe(true);
    expect(await repo.record({ ...first, outputTokens: 999_999, estimatedCostMicroUsd: 1 })).toBe(false);
    const totals = await repo.totalsForMember(REF_A, ...window());
    expect(totals.calls).toBe(1);
    expect(totals.outputTokens).toBe(300);
  });

  it("ten simultaneous writes of one call leave exactly one row", async () => {
    const one = row({ requestId: "race" });
    const results = await Promise.all(Array.from({ length: 10 }, () => repo.record(one)));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await repo.totalsForAll(...window())).calls).toBe(1);
  });
});

describe("the table refuses rows that should never exist", () => {
  const rejects = (over: Partial<AiUsageRecord>) => expect(repo.record(row(over))).rejects.toThrow();

  it("a raw member id in place of the pseudonym", async () => {
    await rejects({ memberRef: "user_2abcDEF123" });
  });
  it("an email in place of the pseudonym", async () => {
    await rejects({ memberRef: "member@example.com" });
  });
  it("an upper-case or wrong-length digest", async () => {
    await rejects({ memberRef: "A".repeat(64) });
    await rejects({ memberRef: "a".repeat(63) });
  });
  it("negative token counts", async () => {
    await rejects({ inputTokens: -1, cachedInputTokens: 0 });
    await rejects({ outputTokens: -1 });
  });
  it("more cached tokens than input tokens", async () => {
    await rejects({ inputTokens: 10, cachedInputTokens: 11 });
  });
  it("a negative cost", async () => {
    await rejects({ estimatedCostMicroUsd: -1 });
  });
  it("a status outside ok / error", async () => {
    await rejects({ status: "maybe" as never });
  });
});

describe("totals", () => {
  it("sums one member's usage and keeps other members out", async () => {
    await repo.record(row());
    await repo.record(row({ inputTokens: 500, cachedInputTokens: 0, outputTokens: 100, estimatedCostMicroUsd: 2750 }));
    await repo.record(row({ memberRef: REF_B, estimatedCostMicroUsd: 1_000_000 }));
    expect(await repo.totalsForMember(REF_A, ...window())).toEqual({
      calls: 2,
      inputTokens: 1500,
      cachedInputTokens: 200,
      outputTokens: 400,
      estimatedCostMicroUsd: 9300,
      unpricedCalls: 0,
    });
    expect((await repo.totalsForAll(...window())).estimatedCostMicroUsd).toBe(1_009_300);
  });

  it("counts calls with no estimate separately instead of treating them as free", async () => {
    await repo.record(row());
    await repo.record(row({ model: "some-new-model", estimatedCostMicroUsd: null, priceVersion: null }));
    const totals = await repo.totalsForMember(REF_A, ...window());
    expect(totals.calls).toBe(2);
    expect(totals.unpricedCalls).toBe(1);
    expect(totals.estimatedCostMicroUsd).toBe(6550);
  });

  it("respects the time window: start inclusive, end exclusive", async () => {
    await repo.record(row());
    const future = new Date(Date.now() + DAY);
    expect((await repo.totalsForMember(REF_A, future, new Date(future.getTime() + DAY))).calls).toBe(0);
    expect((await repo.totalsForMember(REF_A, new Date(0), new Date(Date.now() - DAY))).calls).toBe(0);
  });

  it("an empty ledger totals to zero, not null", async () => {
    expect(await repo.totalsForAll(...window())).toEqual({
      calls: 0,
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      estimatedCostMicroUsd: 0,
      unpricedCalls: 0,
    });
  });

  it("holds a cost larger than a 32-bit integer", async () => {
    await repo.record(row({ estimatedCostMicroUsd: 5_000_000_000 }));
    expect((await repo.totalsForAll(...window())).estimatedCostMicroUsd).toBe(5_000_000_000);
  });
});

describe("purgeMember", () => {
  it("removes one pseudonym's rows and nobody else's", async () => {
    await repo.record(row());
    await repo.record(row());
    await repo.record(row({ memberRef: REF_B }));
    expect(await repo.purgeMember(REF_A)).toBe(2);
    expect((await repo.totalsForMember(REF_A, ...window())).calls).toBe(0);
    expect((await repo.totalsForMember(REF_B, ...window())).calls).toBe(1);
    expect(await repo.purgeMember(REF_A)).toBe(0);
  });
});
