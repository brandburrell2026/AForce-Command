/**
 * Beta Sprint 004 (SS-03): the plaintext fallback for wearable tokens is
 * closed everywhere except an explicit local test or development run.
 *
 * Before this sprint the only refusal was "a keyless write when NODE_ENV is
 * production". Every other NODE_ENV value stored plaintext on a keyless
 * write (hosted previews run `development` and are internet-reachable), and
 * every environment, production included, READ a token from the plaintext
 * columns when a row had no usable ciphertext.
 *
 * Runs the four stores' real statements on PGlite with synthetic tokens.
 * PGlite has no pgcrypto, so `pgp_sym_encrypt` / `pgp_sym_decrypt` are
 * stand-ins: the output is not the input, and a wrong key raises.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { aforceGarminTokens, aforceOuraTokens, aforceStravaTokens, aforceWhoopTokens } from "../schema/aforce";
import { createDrizzleGarminTokenStoreForUser } from "../garminTokenStore";
import { createDrizzleOuraTokenStoreForUser } from "../ouraTokenStore";
import { createDrizzleStravaTokenStoreForUser } from "../stravaTokenStore";
import { createDrizzleWhoopTokenStoreForUser } from "../whoopTokenStore";
import {
  PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN,
  ProviderTokenEncryptionRequiredError,
  assertProviderTokenWriteAllowed,
  retireProviderTokenPlaintext,
  providerTokenPlaintextAllowed,
  type ProviderTokenBundle,
  type ProviderTokenTable,
} from "../providerTokenCrypto";

type Db = NodePgDatabase<Record<string, unknown>>;
type Warn = { obj: Record<string, unknown>; msg?: string };
interface Store {
  read(): Promise<ProviderTokenBundle | null>;
  write(t: ProviderTokenBundle): Promise<void>;
}
type Options = { encryptionKey?: string | null; log?: { warn: (o: Record<string, unknown>, m?: string) => void } };

const pg = new PGlite();
const db = drizzle(pg) as unknown as Db;

const PROVIDERS: Array<{
  name: string;
  table: ProviderTokenTable;
  schema: PgTable;
  make: (db: Db, userId: string, opts?: Options) => Store;
}> = [
  { name: "WHOOP", table: "aforce_whoop_tokens", schema: aforceWhoopTokens, make: createDrizzleWhoopTokenStoreForUser },
  { name: "Garmin", table: "aforce_garmin_tokens", schema: aforceGarminTokens, make: createDrizzleGarminTokenStoreForUser },
  { name: "Oura", table: "aforce_oura_tokens", schema: aforceOuraTokens, make: createDrizzleOuraTokenStoreForUser },
  { name: "Strava", table: "aforce_strava_tokens", schema: aforceStravaTokens, make: createDrizzleStravaTokenStoreForUser },
];

const KEY = "unit-test-key-A";
const OTHER_KEY = "unit-test-key-B";
const U = "user_2synthetic0000000000000000";
const TOKENS: ProviderTokenBundle = {
  accessToken: "ACCESS-synthetic-123",
  refreshToken: "REFRESH-synthetic-456",
  expiresAt: Date.UTC(2031, 0, 1),
  scope: "offline",
};

/** Environments that are not an explicit local run. All must be closed. */
const CLOSED: ReadonlyArray<{ label: string; env: Record<string, string | undefined> }> = [
  { label: "production", env: { NODE_ENV: "production" } },
  { label: "production with the opt-in set", env: { NODE_ENV: "production", [PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN]: "1" } },
  { label: "development without the opt-in (a hosted preview)", env: { NODE_ENV: "development" } },
  { label: "development with the opt-in set to something else", env: { NODE_ENV: "development", [PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN]: "true" } },
  { label: "staging", env: { NODE_ENV: "staging", [PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN]: "1" } },
  { label: "an unset NODE_ENV", env: { NODE_ENV: undefined, [PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN]: "1" } },
  { label: "an empty NODE_ENV", env: { NODE_ENV: "" } },
  { label: "a misspelt NODE_ENV", env: { NODE_ENV: "Test" } },
];

const OPEN: ReadonlyArray<{ label: string; env: Record<string, string | undefined> }> = [
  { label: "test", env: { NODE_ENV: "test" } },
  { label: "development with the opt-in", env: { NODE_ENV: "development", [PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN]: "1" } },
];

function useEnv(env: Record<string, string | undefined>): void {
  vi.stubEnv("NODE_ENV", env["NODE_ENV"] as string);
  vi.stubEnv(PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN, env[PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN] as string);
}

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
  useEnv({ NODE_ENV: "test" });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/** A row as it was written before encryption existed: plaintext, no ciphertext. */
async function seedLegacyPlaintext(table: string): Promise<void> {
  await pg.query(
    `insert into "${table}" (user_id, access_token, refresh_token, expires_at, scope) values ($1, $2, $3, $4, $5)`,
    [U, TOKENS.accessToken, TOKENS.refreshToken, new Date(TOKENS.expiresAt), TOKENS.scope],
  );
}

async function rowText(table: string): Promise<string> {
  const r = await pg.query<{ j: string }>(`select row_to_json(t)::text as j from "${table}" t where user_id = $1`, [U]);
  return r.rows[0]?.j ?? "";
}

describe("providerTokenPlaintextAllowed", () => {
  it.each(CLOSED)("is closed in $label", ({ env }) => {
    expect(providerTokenPlaintextAllowed(env)).toBe(false);
  });

  it.each(OPEN)("is open in $label", ({ env }) => {
    expect(providerTokenPlaintextAllowed(env)).toBe(true);
  });

  it("reads the process environment by default", () => {
    useEnv({ NODE_ENV: "development" });
    expect(providerTokenPlaintextAllowed()).toBe(false);
    useEnv({ NODE_ENV: "development", [PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN]: "1" });
    expect(providerTokenPlaintextAllowed()).toBe(true);
  });

  it("the write guard follows it, and a key always passes", () => {
    for (const { env } of CLOSED) {
      expect(() => assertProviderTokenWriteAllowed("aforce_oura_tokens", null, env)).toThrow(
        ProviderTokenEncryptionRequiredError,
      );
      expect(() => assertProviderTokenWriteAllowed("aforce_oura_tokens", KEY, env)).not.toThrow();
    }
    for (const { env } of OPEN) {
      expect(() => assertProviderTokenWriteAllowed("aforce_oura_tokens", null, env)).not.toThrow();
    }
  });
});

describe.each(PROVIDERS)("$name token store", ({ table, make }) => {
  describe.each(CLOSED)("closed: $label", ({ env }) => {
    it("refuses a keyless write and stores nothing", async () => {
      useEnv(env);
      await expect(make(db, U).write(TOKENS)).rejects.toBeInstanceOf(ProviderTokenEncryptionRequiredError);
      await expect(make(db, U, { encryptionKey: "  " }).write(TOKENS)).rejects.toBeInstanceOf(
        ProviderTokenEncryptionRequiredError,
      );
      expect(await rowText(table)).toBe("");
    });

    it("a refused keyless write leaves an existing encrypted row untouched", async () => {
      useEnv(env);
      await make(db, U, { encryptionKey: KEY }).write(TOKENS);
      const before = await rowText(table);
      await expect(make(db, U).write({ ...TOKENS, accessToken: "LEAK" })).rejects.toBeInstanceOf(
        ProviderTokenEncryptionRequiredError,
      );
      expect(await rowText(table)).toBe(before);
    });

    it("does not read a plaintext-only row, with or without a key, and says why", async () => {
      await seedLegacyPlaintext(table);
      useEnv(env);
      for (const encryptionKey of [KEY, null]) {
        const warns: Warn[] = [];
        const store = make(db, U, { encryptionKey, log: { warn: (obj, msg) => warns.push({ obj, msg }) } });
        expect(await store.read()).toBeNull();
        const last = warns.at(-1)?.obj;
        expect(last).toMatchObject({ table, plaintextRefused: true, hasCiphertext: false });
        expect(JSON.stringify(warns)).not.toContain(TOKENS.accessToken);
        expect(JSON.stringify(warns)).not.toContain(TOKENS.refreshToken);
      }
      // The row was not changed by being refused.
      expect(await rowText(table)).toContain(TOKENS.accessToken);
    });

    it("does not fall back to plaintext when the ciphertext will not decrypt", async () => {
      await make(db, U, { encryptionKey: KEY }).write(TOKENS);
      // A leftover plaintext beside ciphertext, as on a row dual-written before SS-03.
      await pg.query(`update "${table}" set access_token = 'STALE-ACCESS', refresh_token = 'STALE-REFRESH' where user_id = $1`, [U]);
      useEnv(env);
      expect(await make(db, U, { encryptionKey: OTHER_KEY }).read()).toBeNull();
      expect(await make(db, U, { encryptionKey: KEY }).read()).toEqual(TOKENS);
    });

    it("does not complete a half-encrypted row from plaintext", async () => {
      await make(db, U, { encryptionKey: KEY }).write(TOKENS);
      await pg.query(`update "${table}" set refresh_token_enc = null, refresh_token = $2 where user_id = $1`, [U, TOKENS.refreshToken]);
      useEnv(env);
      expect(await make(db, U, { encryptionKey: KEY }).read()).toBeNull();
    });

    it("the plaintext columns are not selected at all", async () => {
      await seedLegacyPlaintext(table);
      useEnv(env);
      const statements: string[] = [];
      const spy: Db = new Proxy(db, {
        get(target, prop, receiver) {
          if (prop !== "execute") return Reflect.get(target, prop, receiver);
          return async (query: unknown) => {
            const result = await (target.execute as (q: unknown) => Promise<{ rows: Array<Record<string, unknown>> }>)(query);
            statements.push(JSON.stringify(result.rows));
            return result;
          };
        },
      });
      expect(await make(spy, U, { encryptionKey: KEY }).read()).toBeNull();
      expect(statements.length).toBeGreaterThan(0);
      for (const rows of statements) {
        expect(rows).not.toContain(TOKENS.accessToken);
        expect(rows).not.toContain(TOKENS.refreshToken);
      }
    });

    it("a keyed write and read still work", async () => {
      useEnv(env);
      const store = make(db, U, { encryptionKey: KEY });
      await store.write(TOKENS);
      expect(await store.read()).toEqual(TOKENS);
      expect(await rowText(table)).not.toContain(TOKENS.accessToken);
    });

    it("migration: after the clearing pass the same row reads from ciphertext", async () => {
      await seedLegacyPlaintext(table);
      useEnv(env);
      const store = make(db, U, { encryptionKey: KEY });
      expect(await store.read()).toBeNull();
      const report = await retireProviderTokenPlaintext(db, table, KEY, 10);
      expect(report.cleared).toBe(1);
      expect(await rowText(table)).not.toContain(TOKENS.accessToken);
      expect(await rowText(table)).not.toContain(TOKENS.refreshToken);
      expect(await store.read()).toEqual(TOKENS);
    });
  });

  describe.each(OPEN)("open: $label", ({ env }) => {
    it("a keyless write and read work, and a legacy plaintext row is read", async () => {
      useEnv(env);
      const store = make(db, U);
      await store.write(TOKENS);
      expect(await store.read()).toEqual(TOKENS);
      await pg.exec(`delete from "${table}"`);
      await seedLegacyPlaintext(table);
      expect(await make(db, U, { encryptionKey: KEY }).read()).toEqual(TOKENS);
    });
  });
});
