/**
 * Stop-ship SS-03 step 2 — the clearing pass blanks stored plaintext only
 * after the ciphertext decrypts back to the same value, for all four
 * provider token tables.
 *
 * Runs the real statements against PGlite. PGlite has no pgcrypto, so
 * `pgp_sym_encrypt` / `pgp_sym_decrypt` are stand-ins with the properties
 * relied on here: the output is not the input, and a wrong key raises.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import {
  aforceWhoopTokens,
  aforceGarminTokens,
  aforceOuraTokens,
  aforceStravaTokens,
} from "../schema/aforce";
import {
  PROVIDER_TOKEN_TABLES,
  countProviderTokenPlaintextRows,
  readProviderTokens,
  retireProviderTokenPlaintext,
  type ProviderTokenTable,
} from "../providerTokenCrypto";

type Db = NodePgDatabase<Record<string, unknown>>;
const pg = new PGlite();
const db = drizzle(pg) as unknown as Db;

const SCHEMAS: Array<{ table: ProviderTokenTable; schema: PgTable }> = [
  { table: "aforce_whoop_tokens", schema: aforceWhoopTokens },
  { table: "aforce_garmin_tokens", schema: aforceGarminTokens },
  { table: "aforce_oura_tokens", schema: aforceOuraTokens },
  { table: "aforce_strava_tokens", schema: aforceStravaTokens },
];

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
  for (const { schema } of SCHEMAS) {
    const config = getTableConfig(schema);
    const columns = config.columns.map((column) => {
      const type = column.getSQLType();
      let ddl = `"${column.name}" ${type}`;
      if (column.name === "user_id") ddl += " primary key";
      else if (column.notNull) {
        ddl += " not null";
        if (/^timestamp/i.test(type) && column.name !== "expires_at") ddl += " default now()";
        else if (/^(integer|bigint|smallint)/i.test(type)) ddl += " default 0";
        else if (/^boolean/i.test(type)) ddl += " default false";
      }
      return ddl;
    });
    await pg.exec(`create table "${config.name}" (${columns.join(", ")})`);
  }
});

beforeEach(async () => {
  for (const { table } of SCHEMAS) await pg.exec(`delete from "${table}"`);
});

/** `enc`: which key (if any) each ciphertext column is written with, and of what value. */
async function seed(
  table: string,
  userId: string,
  o: {
    access?: string;
    refresh?: string;
    accessEnc?: { value: string; key: string } | null;
    refreshEnc?: { value: string; key: string } | null;
  } = {},
) {
  const access = o.access ?? ACCESS;
  const refresh = o.refresh ?? REFRESH;
  await pg.query(
    `insert into "${table}" (user_id, access_token, refresh_token, access_token_enc, refresh_token_enc, expires_at, updated_at)
     values ($1, $2, $3,
       case when $4::text is null then null else pgp_sym_encrypt($4, $5) end,
       case when $6::text is null then null else pgp_sym_encrypt($6, $7) end,
       '2031-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`,
    [
      userId, access, refresh,
      o.accessEnc?.value ?? null, o.accessEnc?.key ?? "",
      o.refreshEnc?.value ?? null, o.refreshEnc?.key ?? "",
    ],
  );
}

async function raw(table: string, userId: string) {
  const r = await pg.query<{
    access_token: string;
    refresh_token: string;
    has_access_enc: boolean;
    has_refresh_enc: boolean;
    updated_at: Date;
  }>(
    `select access_token, refresh_token,
            access_token_enc is not null as has_access_enc,
            refresh_token_enc is not null as has_refresh_enc,
            updated_at
       from "${table}" where user_id = $1`,
    [userId],
  );
  return r.rows[0]!;
}

it("covers exactly the four provider token tables", () => {
  expect([...PROVIDER_TOKEN_TABLES].sort()).toEqual(SCHEMAS.map((s) => s.table).sort());
});

describe.each(SCHEMAS.map((s) => s.table))("clearing pass — %s", (table) => {
  it("encrypts a plaintext-only row, clears it, and the token still reads back", async () => {
    await seed(table, "u1");
    const result = await retireProviderTokenPlaintext(db, table, KEY, 10);
    expect(result).toMatchObject({ scanned: 1, cleared: 1, skipped: 0, failed: 0, nextAfterUserId: null });
    const row = await raw(table, "u1");
    expect(row.access_token).toBe("");
    expect(row.refresh_token).toBe("");
    expect(row.has_access_enc && row.has_refresh_enc).toBe(true);
    const tokens = await readProviderTokens(db, table, "u1", KEY);
    expect(tokens).toMatchObject({ accessToken: ACCESS, refreshToken: REFRESH });
    expect(await countProviderTokenPlaintextRows(db, table)).toBe(0);
  });

  it("clears a dual-written row (plaintext plus matching ciphertext)", async () => {
    await seed(table, "u1", { accessEnc: { value: ACCESS, key: KEY }, refreshEnc: { value: REFRESH, key: KEY } });
    const result = await retireProviderTokenPlaintext(db, table, KEY, 10);
    expect(result.cleared).toBe(1);
    expect(await raw(table, "u1")).toMatchObject({ access_token: "", refresh_token: "" });
    expect(await readProviderTokens(db, table, "u1", KEY)).toMatchObject({ accessToken: ACCESS, refreshToken: REFRESH });
  });

  it("completes a half-encrypted row", async () => {
    await seed(table, "u1", { accessEnc: { value: ACCESS, key: KEY }, refreshEnc: null });
    const result = await retireProviderTokenPlaintext(db, table, KEY, 10);
    expect(result.cleared).toBe(1);
    const row = await raw(table, "u1");
    expect(row).toMatchObject({ access_token: "", refresh_token: "", has_access_enc: true, has_refresh_enc: true });
  });

  it("clears NOTHING when the ciphertext was written with a different key", async () => {
    await seed(table, "u1", { accessEnc: { value: ACCESS, key: OTHER_KEY }, refreshEnc: { value: REFRESH, key: OTHER_KEY } });
    const warn = vi.fn();
    const result = await retireProviderTokenPlaintext(db, table, KEY, 10, null, { warn });
    expect(result).toMatchObject({ scanned: 1, cleared: 0, failed: 1 });
    expect(await raw(table, "u1")).toMatchObject({ access_token: ACCESS, refresh_token: REFRESH });
    expect(warn).toHaveBeenCalled();
    // The warning never carries a token value.
    expect(JSON.stringify(warn.mock.calls)).not.toContain(ACCESS);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(REFRESH);
  });

  it("leaves a column whose ciphertext holds a different value, and clears the one that matches", async () => {
    await seed(table, "u1", {
      accessEnc: { value: "A-DIFFERENT-ACCESS", key: KEY },
      refreshEnc: { value: REFRESH, key: KEY },
    });
    const result = await retireProviderTokenPlaintext(db, table, KEY, 10);
    expect(result).toMatchObject({ scanned: 1, cleared: 0, skipped: 1, failed: 0 });
    expect(await raw(table, "u1")).toMatchObject({ access_token: ACCESS, refresh_token: "" });
    expect(await countProviderTokenPlaintextRows(db, table)).toBe(1);
  });

  it("does not select or change a row that is already clear", async () => {
    await seed(table, "u1", { access: "", refresh: "", accessEnc: { value: ACCESS, key: KEY }, refreshEnc: { value: REFRESH, key: KEY } });
    const before = await raw(table, "u1");
    const result = await retireProviderTokenPlaintext(db, table, KEY, 10);
    expect(result).toMatchObject({ scanned: 0, cleared: 0, nextAfterUserId: null });
    expect(await raw(table, "u1")).toEqual(before);
  });

  it("does not touch updated_at", async () => {
    await seed(table, "u1");
    await retireProviderTokenPlaintext(db, table, KEY, 10);
    expect(new Date((await raw(table, "u1")).updated_at).toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });

  it("is safe to run twice", async () => {
    await seed(table, "u1");
    await retireProviderTokenPlaintext(db, table, KEY, 10);
    const second = await retireProviderTokenPlaintext(db, table, KEY, 10);
    expect(second).toMatchObject({ scanned: 0, cleared: 0, failed: 0 });
    expect(await readProviderTokens(db, table, "u1", KEY)).toMatchObject({ accessToken: ACCESS, refreshToken: REFRESH });
  });

  it("pages by user id so an unreadable row does not block the rows after it", async () => {
    await seed(table, "a-bad", { accessEnc: { value: ACCESS, key: OTHER_KEY }, refreshEnc: { value: REFRESH, key: OTHER_KEY } });
    await seed(table, "b-good");
    await seed(table, "c-good");
    const first = await retireProviderTokenPlaintext(db, table, KEY, 1);
    expect(first).toMatchObject({ scanned: 1, failed: 1, nextAfterUserId: "a-bad" });
    const second = await retireProviderTokenPlaintext(db, table, KEY, 1, first.nextAfterUserId);
    expect(second).toMatchObject({ scanned: 1, cleared: 1, nextAfterUserId: "b-good" });
    const third = await retireProviderTokenPlaintext(db, table, KEY, 5, second.nextAfterUserId);
    expect(third).toMatchObject({ scanned: 1, cleared: 1, nextAfterUserId: null });
    expect(await countProviderTokenPlaintextRows(db, table)).toBe(1);
    expect(await raw(table, "a-bad")).toMatchObject({ access_token: ACCESS, refresh_token: REFRESH });
  });

  it("refuses an empty key or a bad batch size before running anything", async () => {
    await seed(table, "u1");
    await expect(retireProviderTokenPlaintext(db, table, "  ", 10)).rejects.toThrow(/encryptionKey/);
    await expect(retireProviderTokenPlaintext(db, table, KEY, 0)).rejects.toThrow(/batchSize/);
    await expect(retireProviderTokenPlaintext(db, table, KEY, 1.5)).rejects.toThrow(/batchSize/);
    expect(await raw(table, "u1")).toMatchObject({ access_token: ACCESS, refresh_token: REFRESH });
  });
});
