/**
 * Stop-ship SS-03 — provider tokens are never stored in plaintext once a
 * key is configured, for all four providers.
 *
 * Runs the stores' real statements against PGlite. PGlite has no pgcrypto,
 * so `pgp_sym_encrypt` / `pgp_sym_decrypt` are stand-ins with the two
 * properties these tests rely on: the output is not the input, and a wrong
 * key raises. Real pgcrypto is exercised by the DB lane
 * (`artifacts/api-server/src/__tests__/whoopTokenStore.drizzle.test.ts`).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { DrizzleQueryError } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import {
  aforceWhoopTokens,
  aforceGarminTokens,
  aforceOuraTokens,
  aforceStravaTokens,
} from "../schema/aforce";
import { createDrizzleWhoopTokenStoreForUser, backfillWhoopTokenEncryption } from "../whoopTokenStore";
import { createDrizzleGarminTokenStoreForUser, backfillGarminTokenEncryption } from "../garminTokenStore";
import { createDrizzleOuraTokenStoreForUser, backfillOuraTokenEncryption } from "../ouraTokenStore";
import { createDrizzleStravaTokenStoreForUser, backfillStravaTokenEncryption } from "../stravaTokenStore";
import {
  ProviderTokenEncryptionRequiredError,
  assertProviderTokenWriteAllowed,
  describeProviderTokenError,
  isDatabaseQueryError,
  normalizeTokenEncryptionKey,
  type ProviderTokenBundle,
  type ProviderTokenTable,
} from "../providerTokenCrypto";

type Db = NodePgDatabase<Record<string, unknown>>;
interface Store {
  read(): Promise<ProviderTokenBundle | null>;
  write(t: ProviderTokenBundle): Promise<void>;
  clear(): Promise<void>;
}
type Options = { encryptionKey?: string | null; log?: { warn: (o: Record<string, unknown>, m?: string) => void } };

const pg = new PGlite();
const db = drizzle(pg) as unknown as Db;

const PROVIDERS: Array<{
  name: string;
  table: ProviderTokenTable;
  schema: PgTable;
  make: (db: Db, userId: string, opts?: Options) => Store;
  backfill: (db: Db, key: string, batch: number) => Promise<number>;
}> = [
  { name: "WHOOP", table: "aforce_whoop_tokens", schema: aforceWhoopTokens, make: createDrizzleWhoopTokenStoreForUser, backfill: backfillWhoopTokenEncryption },
  { name: "Garmin", table: "aforce_garmin_tokens", schema: aforceGarminTokens, make: createDrizzleGarminTokenStoreForUser, backfill: backfillGarminTokenEncryption },
  { name: "Oura", table: "aforce_oura_tokens", schema: aforceOuraTokens, make: createDrizzleOuraTokenStoreForUser, backfill: backfillOuraTokenEncryption },
  { name: "Strava", table: "aforce_strava_tokens", schema: aforceStravaTokens, make: createDrizzleStravaTokenStoreForUser, backfill: backfillStravaTokenEncryption },
];

const KEY = "unit-test-key-A";
const OTHER_KEY = "unit-test-key-B";
const TOKENS: ProviderTokenBundle = {
  accessToken: "ACCESS-secret-123",
  refreshToken: "REFRESH-secret-456",
  expiresAt: Date.UTC(2031, 0, 1),
  scope: "offline",
};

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
  for (const { schema } of PROVIDERS) {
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
  for (const { table } of PROVIDERS) await pg.exec(`delete from "${table}"`);
  vi.stubEnv("NODE_ENV", "test");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function raw(table: string, userId: string) {
  const r = await pg.query<{
    access_token: string;
    refresh_token: string;
    access_token_enc: Uint8Array | null;
    refresh_token_enc: Uint8Array | null;
  }>(`select access_token, refresh_token, access_token_enc, refresh_token_enc from "${table}" where user_id = $1`, [userId]);
  return r.rows[0];
}

describe.each(PROVIDERS)("$name token store", ({ table, make, backfill }) => {
  it("a keyed write stores no plaintext anywhere in the row", async () => {
    await make(db, "u1", { encryptionKey: KEY }).write(TOKENS);
    const row = await raw(table, "u1");
    expect(row?.access_token).toBe("");
    expect(row?.refresh_token).toBe("");
    expect(row?.access_token_enc).not.toBeNull();
    expect(row?.refresh_token_enc).not.toBeNull();
    const dump = await pg.query<{ j: string }>(`select row_to_json(t)::text as j from "${table}" t where user_id = $1`, ["u1"]);
    expect(dump.rows[0]?.j).not.toContain(TOKENS.accessToken);
    expect(dump.rows[0]?.j).not.toContain(TOKENS.refreshToken);
  });

  it("a keyed read returns the tokens it wrote", async () => {
    const store = make(db, "u1", { encryptionKey: KEY });
    await store.write(TOKENS);
    expect(await store.read()).toEqual(TOKENS);
  });

  it("a refresh of a legacy plaintext row removes its plaintext", async () => {
    await make(db, "u1").write(TOKENS); // written before encryption was on
    expect((await raw(table, "u1"))?.access_token).toBe(TOKENS.accessToken);
    const keyed = make(db, "u1", { encryptionKey: KEY });
    expect(await keyed.read()).toEqual(TOKENS); // still readable
    await keyed.write({ ...TOKENS, accessToken: "ACCESS-rotated", refreshToken: "REFRESH-rotated" });
    const row = await raw(table, "u1");
    expect(row?.access_token).toBe("");
    expect(row?.refresh_token).toBe("");
    expect((await keyed.read())?.accessToken).toBe("ACCESS-rotated");
  });

  it("a wrong key reads as not connected, with a warning, and never throws", async () => {
    await make(db, "u1", { encryptionKey: KEY }).write(TOKENS);
    const warnings: string[] = [];
    const wrong = make(db, "u1", { encryptionKey: OTHER_KEY, log: { warn: (_o, m) => warnings.push(m ?? "") } });
    expect(await wrong.read()).toBeNull();
    expect(warnings.join(" | ")).toMatch(/pgp_sym_decrypt failed/);
  });

  it("an encrypted row read with no key is not connected, never an empty token", async () => {
    await make(db, "u1", { encryptionKey: KEY }).write(TOKENS);
    expect(await make(db, "u1").read()).toBeNull();
  });

  it("production refuses a keyless write and leaves the existing row untouched", async () => {
    const keyed = make(db, "u1", { encryptionKey: KEY });
    await keyed.write(TOKENS);
    const before = await raw(table, "u1");
    vi.stubEnv("NODE_ENV", "production");
    await expect(make(db, "u1").write({ ...TOKENS, accessToken: "LEAK" })).rejects.toBeInstanceOf(
      ProviderTokenEncryptionRequiredError,
    );
    await expect(make(db, "u1", { encryptionKey: "   " }).write(TOKENS)).rejects.toBeInstanceOf(
      ProviderTokenEncryptionRequiredError,
    );
    const after = await raw(table, "u1");
    expect(after).toEqual(before);
    expect(await keyed.read()).toEqual(TOKENS);
  });

  it("production with a key writes normally", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const store = make(db, "u1", { encryptionKey: KEY });
    await store.write(TOKENS);
    expect(await store.read()).toEqual(TOKENS);
  });

  it("outside production a keyless write still works (local and test use)", async () => {
    const store = make(db, "u1");
    await store.write(TOKENS);
    expect(await store.read()).toEqual(TOKENS);
  });

  // Sprint 003: before this, the keyless write left the older ciphertext in
  // place and the keyed read below returned the OLD tokens.
  it("a keyless write over an encrypted row leaves no stale ciphertext behind", async () => {
    await make(db, "u1", { encryptionKey: KEY }).write(TOKENS);
    const newer: ProviderTokenBundle = { ...TOKENS, accessToken: "ACCESS-newer", refreshToken: "REFRESH-newer" };
    await make(db, "u1").write(newer);
    const row = await raw(table, "u1");
    expect(row?.access_token_enc).toBeNull();
    expect(row?.refresh_token_enc).toBeNull();
    expect(await make(db, "u1", { encryptionKey: KEY }).read()).toEqual(newer);
  });

  it("members stay isolated", async () => {
    await make(db, "u1", { encryptionKey: KEY }).write(TOKENS);
    expect(await make(db, "u2", { encryptionKey: KEY }).read()).toBeNull();
  });

  it("the backfill encrypts legacy rows and never encrypts a retired empty plaintext", async () => {
    await make(db, "legacy").write(TOKENS);
    await make(db, "current", { encryptionKey: KEY }).write(TOKENS);
    // A damaged row: ciphertext lost after the plaintext was retired.
    await make(db, "damaged", { encryptionKey: KEY }).write(TOKENS);
    await pg.query(`update "${table}" set access_token_enc = null where user_id = 'damaged'`);

    expect(await backfill(db, KEY, 50)).toBe(1);
    expect(await make(db, "legacy", { encryptionKey: KEY }).read()).toEqual(TOKENS);
    expect((await raw(table, "damaged"))?.access_token_enc).toBeNull();
    expect(await make(db, "damaged", { encryptionKey: KEY }).read()).toBeNull();
    expect(await backfill(db, KEY, 50)).toBe(0);
  });
});

describe("describeProviderTokenError", () => {
  const KEY = "synthetic-key-not-a-secret";
  const leaks = (value: unknown): boolean => {
    const text = JSON.stringify(value);
    return text.includes(KEY) || /failed query|params|AT_synthetic/i.test(text);
  };

  it("returns the class name and SQLSTATE of a failed query, and nothing from its message", () => {
    const err = Object.assign(
      new Error(`Failed query: select pgp_sym_decrypt(x, $1)\nparams: ${KEY},AT_synthetic`),
      { name: "DrizzleQueryError", cause: Object.assign(new Error(`Wrong key ${KEY}`), { code: "39000" }) },
    );
    const summary = describeProviderTokenError(err);
    expect(summary).toEqual({ errorName: "DrizzleQueryError", sqlState: "39000" });
    expect(leaks(summary)).toBe(false);
  });

  it("reads a SQLSTATE from the error itself when there is no cause", () => {
    expect(
      describeProviderTokenError(Object.assign(new Error("x"), { code: "42883" })),
    ).toEqual({ errorName: "Error", sqlState: "42883" });
  });

  it("drops a name or code that is not the expected shape", () => {
    const err = Object.assign(new Error("x"), {
      name: `Bad name ${KEY}`,
      code: `params: ${KEY}`,
    });
    const summary = describeProviderTokenError(err);
    // Falls back to the class name; nothing from the bad fields survives.
    expect(summary).toEqual({ errorName: "Error" });
    expect(leaks(summary)).toBe(false);
  });

  it("uses the class name when `name` is the default, as the query builder's error leaves it", () => {
    class SyntheticQueryError extends Error {}
    expect(describeProviderTokenError(new SyntheticQueryError("x"))).toEqual({
      errorName: "SyntheticQueryError",
    });
  });

  it("never echoes a thrown string or a non-error value", () => {
    for (const thrown of [`params: ${KEY}`, { message: KEY }, null, undefined, 42]) {
      const summary = describeProviderTokenError(thrown);
      expect(summary).toEqual({ errorName: "UnknownError" });
      expect(leaks(summary)).toBe(false);
    }
  });
});

describe("isDatabaseQueryError", () => {
  it("is true for a failed statement, directly or as a cause", () => {
    const failed = new DrizzleQueryError("select $1", ["synthetic"], new Error("x"));
    expect(isDatabaseQueryError(failed)).toBe(true);
    expect(isDatabaseQueryError(new Error("wrapped", { cause: failed }))).toBe(true);
    // The same shape from another copy of the query builder.
    expect(isDatabaseQueryError({ query: "select $1", params: ["synthetic"] })).toBe(true);
  });

  it("is false for anything else", () => {
    for (const other of [
      new Error("WHOOP refresh failed: HTTP 401"),
      Object.assign(new Error("socket"), { code: "EPIPE" }),
      "params: synthetic",
      { query: "q" },
      null,
      undefined,
    ]) {
      expect(isDatabaseQueryError(other)).toBe(false);
    }
  });

  it("stops on a cause cycle", () => {
    const a = new Error("a");
    const b = new Error("b", { cause: a });
    (a as { cause?: unknown }).cause = b;
    expect(isDatabaseQueryError(a)).toBe(false);
  });
});

describe("the keyless-write guard", () => {
  // Sprint 004: was "only refuses in production". Now closed unless the run
  // is explicitly local. Full matrix: sprint004ProviderPlaintextFailClosed.test.ts.
  it("refuses a missing key everywhere except an explicit local run", () => {
    const guard = (key: string | null, env: Record<string, string | undefined>) => () =>
      assertProviderTokenWriteAllowed("aforce_whoop_tokens", key, env);
    expect(guard(null, { NODE_ENV: "production" })).toThrow(ProviderTokenEncryptionRequiredError);
    expect(guard(KEY, { NODE_ENV: "production" })).not.toThrow();
    expect(guard(null, { NODE_ENV: "development" })).toThrow(ProviderTokenEncryptionRequiredError);
    expect(guard(null, {})).toThrow(ProviderTokenEncryptionRequiredError);
    expect(guard(null, { NODE_ENV: "test" })).not.toThrow();
  });

  it("treats an empty or whitespace key as no key", () => {
    expect(normalizeTokenEncryptionKey("")).toBeNull();
    expect(normalizeTokenEncryptionKey("   ")).toBeNull();
    expect(normalizeTokenEncryptionKey(undefined)).toBeNull();
    expect(normalizeTokenEncryptionKey(KEY)).toBe(KEY);
  });

  it("the error message names the table and never a token or key", () => {
    const err = new ProviderTokenEncryptionRequiredError("aforce_oura_tokens");
    expect(err.message).toContain("aforce_oura_tokens");
    expect(err.code).toBe("provider_token_encryption_required");
  });
});
