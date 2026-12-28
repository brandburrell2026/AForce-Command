/**
 * Beta Sprint 005 (SS-03): the pre-migration readiness check for the four
 * wearable token tables.
 *
 * Every summary here is synthetic. The check must stay blocked for a
 * synthetic summary whatever its numbers, must name each thing that blocks a
 * database summary, and can never say more than "ready for founder review".
 *
 * The counting half runs the real statements against PGlite. PGlite has no
 * pgcrypto, so `pgp_sym_encrypt` / `pgp_sym_decrypt` are stand-ins with the
 * properties relied on: the output is not the input, and a wrong key raises.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { PROVIDER_TOKEN_TABLES, type ProviderTokenTable } from "../providerTokenCrypto";
import {
  PROVIDER_TOKEN_SUMMARY_MAX_AGE_MS,
  assessProviderTokenMigrationReadiness,
  summarizeProviderTokenRows,
  type ProviderTokenMigrationSummary,
  type ProviderTokenRowSummary,
} from "../providerTokenMigrationReadiness";

const NOW = new Date("2026-12-28T12:00:00Z");
const now = (): Date => NOW;
const FRESH = "2026-12-28T11:00:00Z";

const clean = (table: ProviderTokenTable, rows = 7): ProviderTokenRowSummary => ({
  table,
  keyConfigured: true,
  totalRows: rows,
  plaintextRows: 0,
  missingCiphertextRows: 0,
  decryptCheckedRows: rows,
  decryptFailedRows: 0,
});
const summary = (
  over: Partial<ProviderTokenMigrationSummary> = {},
  edit: (row: ProviderTokenRowSummary) => ProviderTokenRowSummary = (r) => r,
): ProviderTokenMigrationSummary => ({
  source: "database",
  capturedAt: FRESH,
  providers: PROVIDER_TOKEN_TABLES.map((t) => edit(clean(t))),
  ...over,
});
const codes = (s: unknown): string[] =>
  assessProviderTokenMigrationReadiness(s, { now }).blockers.map((b) => b.code);
const only = (table: ProviderTokenTable, change: Partial<ProviderTokenRowSummary>) =>
  summary({}, (r) => (r.table === table ? { ...r, ...change } : r));

describe("a synthetic summary is always blocked", () => {
  it("even when every number is clean", () => {
    const result = assessProviderTokenMigrationReadiness(summary({ source: "synthetic" }), { now });
    expect(result.status).toBe("blocked");
    expect(result.deployAllowed).toBe(false);
    expect(result.blockers.map((b) => b.code)).toEqual(["synthetic_summary"]);
  });

  it("and reports the other blockers alongside", () => {
    const result = codes({ ...only("aforce_oura_tokens", { keyConfigured: false }), source: "synthetic" });
    expect(result).toContain("synthetic_summary");
    expect(result).toContain("key_not_configured");
  });
});

describe("the check never approves", () => {
  it("the best answer is 'ready for founder review', with deploy still not allowed", () => {
    const result = assessProviderTokenMigrationReadiness(summary(), { now });
    expect(result).toEqual({ status: "ready_for_founder_review", deployAllowed: false, blockers: [] });
  });

  it("no input yields any other status or a true deployAllowed", () => {
    const inputs: unknown[] = [
      summary(),
      summary({ source: "synthetic" }),
      { ...summary(), deployAllowed: true },
      { ...summary(), status: "approved" },
      null,
      undefined,
      "ready",
      [],
      {},
    ];
    for (const input of inputs) {
      const result = assessProviderTokenMigrationReadiness(input, { now });
      expect(["blocked", "ready_for_founder_review"]).toContain(result.status);
      expect(result.deployAllowed).toBe(false);
      if (result.status === "ready_for_founder_review") expect(input).toEqual(summary());
    }
  });
});

describe.each(PROVIDER_TOKEN_TABLES)("each condition blocks on its own — %s", (table) => {
  it("no key configured", () => {
    expect(codes(only(table, { keyConfigured: false }))).toEqual(["key_not_configured"]);
  });
  it("a row still holding plaintext", () => {
    expect(codes(only(table, { plaintextRows: 1 }))).toEqual(["plaintext_rows_remain"]);
  });
  it("a row without ciphertext", () => {
    expect(codes(only(table, { missingCiphertextRows: 1, decryptCheckedRows: 6 }))).toEqual(["rows_without_ciphertext"]);
  });
  it("ciphertext never tried against the key", () => {
    expect(codes(only(table, { decryptCheckedRows: null, decryptFailedRows: null }))).toEqual(["decrypt_not_checked"]);
  });
  it("ciphertext tried for only some rows", () => {
    expect(codes(only(table, { decryptCheckedRows: 6 }))).toEqual(["decrypt_not_checked"]);
  });
  it("a row that does not decrypt", () => {
    expect(codes(only(table, { decryptFailedRows: 1 }))).toEqual(["decrypt_failed"]);
  });
  it("the provider left out of the summary", () => {
    const s = summary();
    expect(codes({ ...s, providers: s.providers.filter((p) => p.table !== table) })).toEqual(["provider_missing"]);
  });
  it("names the table and gives counts, nothing else", () => {
    const result = assessProviderTokenMigrationReadiness(only(table, { plaintextRows: 3 }), { now });
    expect(result.blockers).toEqual([
      { code: "plaintext_rows_remain", table, detail: `${table}: 3 row(s) still hold a plaintext token.` },
    ]);
  });
});

describe("an empty table is not a pass on its own", () => {
  it("still needs a key", () => {
    const empty = { totalRows: 0, decryptCheckedRows: 0, keyConfigured: false };
    expect(codes(only("aforce_strava_tokens", empty))).toEqual(["key_not_configured"]);
  });
  it("with a key and a decrypt pass over zero rows, it does not block", () => {
    expect(codes(only("aforce_strava_tokens", { totalRows: 0, decryptCheckedRows: 0 }))).toEqual([]);
  });
});

describe("when the counts were read", () => {
  it("a database summary with no time is blocked", () => {
    const { capturedAt: _dropped, ...rest } = summary();
    expect(codes(rest)).toEqual(["summary_time_missing"]);
    expect(codes(summary({ capturedAt: "yesterday" }))).toEqual(["summary_time_missing"]);
  });
  it("older than the limit, or dated in the future, is blocked", () => {
    const old = new Date(NOW.getTime() - PROVIDER_TOKEN_SUMMARY_MAX_AGE_MS - 1).toISOString();
    const edge = new Date(NOW.getTime() - PROVIDER_TOKEN_SUMMARY_MAX_AGE_MS).toISOString();
    const future = new Date(NOW.getTime() + 60_000).toISOString();
    expect(codes(summary({ capturedAt: old }))).toEqual(["summary_stale"]);
    expect(codes(summary({ capturedAt: future }))).toEqual(["summary_stale"]);
    expect(codes(summary({ capturedAt: edge }))).toEqual([]);
  });
});

describe("a malformed summary is blocked, never read generously", () => {
  const bad: Array<[string, unknown]> = [
    ["not an object", "aforce_whoop_tokens"],
    ["null", null],
    ["no providers", { source: "database", capturedAt: FRESH }],
    ["unknown source", summary({ source: "production" as never })],
    ["negative count", only("aforce_whoop_tokens", { plaintextRows: -1 })],
    ["fractional count", only("aforce_whoop_tokens", { totalRows: 1.5 })],
    ["count as text", only("aforce_whoop_tokens", { totalRows: "7" as never })],
    ["more plaintext rows than rows", only("aforce_whoop_tokens", { plaintextRows: 8 })],
    ["more failed than checked", only("aforce_whoop_tokens", { decryptFailedRows: 8 })],
    ["one decrypt count without the other", only("aforce_whoop_tokens", { decryptFailedRows: null })],
    ["keyConfigured as text", only("aforce_whoop_tokens", { keyConfigured: "true" as never })],
    ["unknown table", only("aforce_whoop_tokens", { table: "aforce_users" as never })],
    ["a provider twice", { ...summary(), providers: [...summary().providers, clean("aforce_whoop_tokens")] }],
  ];
  it.each(bad)("%s", (_name, input) => {
    const result = assessProviderTokenMigrationReadiness(input, { now });
    expect(result.status).toBe("blocked");
    expect(result.blockers.length).toBeGreaterThan(0);
    expect(new Set(result.blockers.map((b) => b.code))).toEqual(new Set(["invalid_summary"]));
  });

  it("refuses a field it does not know, and never echoes its value", () => {
    const SECRET = "ACCESS-secret-should-never-appear";
    const withKey = { ...summary(), encryptionKey: SECRET };
    const withToken = only("aforce_whoop_tokens", { accessToken: SECRET } as never);
    for (const input of [withKey, withToken]) {
      const result = assessProviderTokenMigrationReadiness(input, { now });
      expect(result.status).toBe("blocked");
      expect(result.blockers.map((b) => b.code)).toEqual(["invalid_summary"]);
      expect(JSON.stringify(result)).not.toContain(SECRET);
    }
  });
});

// ── The counting half ─────────────────────────────────────────────────────

type Db = NodePgDatabase<Record<string, unknown>>;
const pg = new PGlite();
const db = drizzle(pg) as unknown as Db;

const KEY = "unit-test-key-A";
const OTHER_KEY = "unit-test-key-B";
const ACCESS = "ACCESS-secret-123";
const REFRESH = "REFRESH-secret-456";

beforeAll(async () => {
  await pg.exec(`
    create function pgp_sym_encrypt(data text, key text) returns bytea
      language sql immutable as $$ select convert_to(md5(key) || ':' || encode(convert_to(data, 'UTF8'), 'hex'), 'UTF8') $$;
    create function pgp_sym_decrypt(data bytea, key text) returns text
      language plpgsql immutable as $$
      declare raw text := convert_from(data, 'UTF8');
      begin
        if split_part(raw, ':', 1) <> md5(key) then raise exception 'Wrong key or corrupt data'; end if;
        return convert_from(decode(split_part(raw, ':', 2), 'hex'), 'UTF8');
      end $$;
  `);
  for (const table of PROVIDER_TOKEN_TABLES) {
    await pg.exec(`
      create table "${table}" (
        user_id text primary key,
        access_token text not null, refresh_token text not null,
        access_token_enc bytea, refresh_token_enc bytea,
        expires_at timestamptz not null default '2031-01-01T00:00:00Z'
      )`);
  }
});

beforeEach(async () => {
  for (const table of PROVIDER_TOKEN_TABLES) await pg.exec(`delete from "${table}"`);
});

type Enc = string | null;
async function seed(table: string, userId: string, plain: boolean, accessKey: Enc, refreshKey: Enc): Promise<void> {
  await pg.query(
    `insert into "${table}" (user_id, access_token, refresh_token, access_token_enc, refresh_token_enc)
     values ($1, $2, $3,
       case when $4::text is null then null else pgp_sym_encrypt($6, $4) end,
       case when $5::text is null then null else pgp_sym_encrypt($7, $5) end)`,
    [userId, plain ? ACCESS : "", plain ? REFRESH : "", accessKey, refreshKey, ACCESS, REFRESH],
  );
}

const dumpAll = async (): Promise<unknown> => {
  const out: Record<string, unknown> = {};
  for (const table of PROVIDER_TOKEN_TABLES) {
    out[table] = (await pg.query(`select * from "${table}" order by user_id`)).rows;
  }
  return out;
};

describe.each(PROVIDER_TOKEN_TABLES)("counting — %s", (table) => {
  beforeEach(async () => {
    await seed(table, "u1-encrypted", false, KEY, KEY);
    await seed(table, "u2-plaintext-only", true, null, null);
    await seed(table, "u3-both", true, KEY, KEY);
    await seed(table, "u4-half-encrypted", false, KEY, null);
    await seed(table, "u5-wrong-key", false, OTHER_KEY, OTHER_KEY);
    await seed(table, "u6-one-wrong-key", false, KEY, OTHER_KEY);
  });

  it("counts rows, plaintext, missing ciphertext and decrypt failures", async () => {
    expect(await summarizeProviderTokenRows(db, table, KEY, 2)).toEqual({
      table,
      keyConfigured: true,
      totalRows: 6,
      plaintextRows: 2,
      missingCiphertextRows: 2,
      decryptCheckedRows: 4,
      decryptFailedRows: 2,
    });
  });

  it("the page size does not change the counts", async () => {
    const small = await summarizeProviderTokenRows(db, table, KEY, 1);
    const large = await summarizeProviderTokenRows(db, table, KEY, 500);
    expect(small).toEqual(large);
  });

  it("without a key the decrypt counts are 'not tried', and no key is reported", async () => {
    for (const none of [null, "", "   "]) {
      const result = await summarizeProviderTokenRows(db, table, none);
      expect(result.keyConfigured).toBe(false);
      expect(result.decryptCheckedRows).toBeNull();
      expect(result.decryptFailedRows).toBeNull();
      expect(result.totalRows).toBe(6);
    }
  });

  it("writes nothing", async () => {
    const before = await dumpAll();
    await summarizeProviderTokenRows(db, table, KEY);
    await summarizeProviderTokenRows(db, table, OTHER_KEY);
    await summarizeProviderTokenRows(db, table, null);
    expect(await dumpAll()).toEqual(before);
  });

  it("returns no token, key or member id", async () => {
    const text = JSON.stringify(await summarizeProviderTokenRows(db, table, KEY));
    for (const secret of [ACCESS, REFRESH, KEY, "u1-encrypted", "u5-wrong-key"]) expect(text).not.toContain(secret);
  });

  it("a table in this state blocks the migration, for the reasons counted", async () => {
    const row = await summarizeProviderTokenRows(db, table, KEY);
    const result = assessProviderTokenMigrationReadiness(
      { source: "synthetic", providers: PROVIDER_TOKEN_TABLES.map((t) => (t === table ? row : clean(t))) },
      { now },
    );
    expect(result.status).toBe("blocked");
    expect(result.blockers.map((b) => b.code)).toEqual([
      "synthetic_summary",
      "plaintext_rows_remain",
      "rows_without_ciphertext",
      "decrypt_failed",
    ]);
  });
});

describe("counting — a migrated table", () => {
  it("reads clean, and is still blocked because the summary is synthetic", async () => {
    const providers: ProviderTokenRowSummary[] = [];
    for (const table of PROVIDER_TOKEN_TABLES) {
      await seed(table, "u1", false, KEY, KEY);
      await seed(table, "u2", false, KEY, KEY);
      providers.push(await summarizeProviderTokenRows(db, table, KEY));
    }
    for (const p of providers) expect(p).toEqual(clean(p.table, 2));
    const result = assessProviderTokenMigrationReadiness({ source: "synthetic", providers }, { now });
    expect(result.status).toBe("blocked");
    expect(result.blockers.map((b) => b.code)).toEqual(["synthetic_summary"]);
  });

  it("rejects a page size that is not a positive whole number", async () => {
    for (const size of [0, -1, 1.5, Number.NaN]) {
      await expect(summarizeProviderTokenRows(db, "aforce_whoop_tokens", KEY, size)).rejects.toThrow(/pageSize/);
    }
  });
});
