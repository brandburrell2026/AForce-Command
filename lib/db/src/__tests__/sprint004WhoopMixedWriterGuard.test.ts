/**
 * Beta Sprint 004: WHOOP mixed-writer guard, offline.
 *
 * The DB-lane suite
 * (`artifacts/api-server/src/__tests__/whoopTokenStore.drizzle.test.ts`)
 * carried a "mixed writer modes" case that pinned the OLD behaviour: a
 * keyless write over a keyed row left the older ciphertext in place and a
 * keyed read returned the STALE token pair. SS-03 removed that edge (the
 * keyless upsert now nulls both enc columns), so that case went red in
 * the DB lane. It has been corrected there; this file runs the same
 * assertions without a database server so the guard is exercised in the
 * unit lane on every run.
 *
 * Runs the WHOOP store's real statements on PGlite with synthetic tokens.
 * PGlite has no pgcrypto, so `pgp_sym_encrypt` / `pgp_sym_decrypt` are
 * stand-ins: the output is not the input, every call produces different
 * bytes (as the real function does), and a wrong key raises.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { getTableConfig } from "drizzle-orm/pg-core";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { aforceWhoopTokens } from "../schema/aforce";
import { createDrizzleWhoopTokenStoreForUser, type WhoopTokens } from "../whoopTokenStore";
import {
  PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN,
  ProviderTokenEncryptionRequiredError,
} from "../providerTokenCrypto";

type Db = NodePgDatabase<Record<string, unknown>>;

const pg = new PGlite();
const db = drizzle(pg) as unknown as Db;

const TABLE = "aforce_whoop_tokens";
const KEY = "unit-test-key-A";
const U = "user_2synthetic0000000000000000";
const OTHER = "user_2synthetic0000000000000001";

const OLD: WhoopTokens = {
  accessToken: "ACCESS-old-synthetic",
  refreshToken: "REFRESH-old-synthetic",
  expiresAt: Date.UTC(2031, 0, 1),
  scope: "offline",
};
const NEW: WhoopTokens = {
  accessToken: "ACCESS-new-synthetic",
  refreshToken: "REFRESH-new-synthetic",
  expiresAt: Date.UTC(2031, 6, 1),
  scope: "offline read:recovery",
};

interface RawRow {
  access_token: string;
  refresh_token: string;
  access_token_enc: Uint8Array | null;
  refresh_token_enc: Uint8Array | null;
  expires_at: Date;
  scope: string | null;
  updated_at: Date;
}

async function raw(userId: string): Promise<RawRow | undefined> {
  const r = await pg.query<RawRow>(
    `select access_token, refresh_token, access_token_enc, refresh_token_enc,
            expires_at, scope, updated_at
       from "${TABLE}" where user_id = $1`,
    [userId],
  );
  return r.rows[0];
}

async function rowCount(): Promise<number> {
  const r = await pg.query<{ n: number }>(`select count(*)::int as n from "${TABLE}"`);
  return r.rows[0]!.n;
}

const keyedStore = (userId = U) => createDrizzleWhoopTokenStoreForUser(db, userId, { encryptionKey: KEY });
const keylessStore = (userId = U) => createDrizzleWhoopTokenStoreForUser(db, userId);

beforeAll(async () => {
  await pg.exec(`
    create sequence fake_iv;
    -- A fresh "IV" on every call, like the real function: re-encrypting the
    -- same token never yields the same bytes.
    create function pgp_sym_encrypt(data text, key text) returns bytea
      language sql volatile as $$ select convert_to(md5(key) || ':' || encode(convert_to(data, 'UTF8'), 'hex') || ':' || nextval('fake_iv'), 'UTF8') $$;
    create function pgp_sym_decrypt(data bytea, key text) returns text
      language plpgsql immutable as $$
      declare raw text := convert_from(data, 'UTF8');
      begin
        if split_part(raw, ':', 1) <> md5(key) then raise exception 'Wrong key or corrupt data'; end if;
        return convert_from(decode(split_part(raw, ':', 2), 'hex'), 'UTF8');
      end $$;
  `);
  const config = getTableConfig(aforceWhoopTokens);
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
});

beforeEach(async () => {
  await pg.exec(`delete from "${TABLE}"`);
  vi.stubEnv("NODE_ENV", "test");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("WHOOP mixed writer modes: a keyless write over a keyed row", () => {
  it("the stand-in cipher behaves like pgcrypto where these cases depend on it", async () => {
    await keyedStore().write(OLD);
    const first = await raw(U);
    await keyedStore().write(OLD);
    const second = await raw(U);
    // Same token, new bytes: "byte-identical" below proves "not rewritten".
    expect(Buffer.from(second!.access_token_enc!).equals(Buffer.from(first!.access_token_enc!))).toBe(false);
    expect(Buffer.from(second!.refresh_token_enc!).equals(Buffer.from(first!.refresh_token_enc!))).toBe(false);
  });

  it("clears BOTH encrypted columns", async () => {
    await keyedStore().write(OLD);
    const seeded = await raw(U);
    // Precondition: the nulls below are the keyless write's doing.
    expect(seeded?.access_token_enc).not.toBeNull();
    expect(seeded?.refresh_token_enc).not.toBeNull();

    await keylessStore().write(NEW);

    expect(await rowCount()).toBe(1);
    const row = await raw(U);
    expect(row?.access_token_enc).toBeNull();
    expect(row?.refresh_token_enc).toBeNull();
    expect(row?.access_token).toBe(NEW.accessToken);
    expect(row?.refresh_token).toBe(NEW.refreshToken);
  });

  it("every reader gets the latest token pair, never the stale one", async () => {
    await keyedStore().write(OLD);
    await keylessStore().write(NEW);

    // The whole bundle, so a half-stale pair (new access, old refresh, or
    // an expiry from the older write) cannot pass.
    expect(await keyedStore().read()).toEqual(NEW);
    expect(await keylessStore().read()).toEqual(NEW);
  });

  it("the old pair is not recoverable from the row by any reader", async () => {
    await keyedStore().write(OLD);
    await keylessStore().write(NEW);
    const dump = await pg.query<{ j: string }>(
      `select row_to_json(t)::text as j from "${TABLE}" t where user_id = $1`,
      [U],
    );
    expect(dump.rows[0]?.j).not.toContain(OLD.accessToken);
    expect(dump.rows[0]?.j).not.toContain(OLD.refreshToken);
    const hex = (s: string) => Buffer.from(s, "utf8").toString("hex");
    expect(dump.rows[0]?.j).not.toContain(hex(OLD.accessToken));
    expect(dump.rows[0]?.j).not.toContain(hex(OLD.refreshToken));
  });

  it("a half-encrypted row is cleared on both sides too", async () => {
    await keyedStore().write(OLD);
    // Only the refresh side still has ciphertext.
    await pg.query(`update "${TABLE}" set access_token_enc = null where user_id = $1`, [U]);
    await keylessStore().write(NEW);
    const row = await raw(U);
    expect(row?.access_token_enc).toBeNull();
    expect(row?.refresh_token_enc).toBeNull();
    expect(await keyedStore().read()).toEqual(NEW);
  });

  it("a later keyed write restores ciphertext-only storage with the latest pair", async () => {
    await keyedStore().write(OLD);
    await keylessStore().write(NEW);
    const newest: WhoopTokens = { ...NEW, accessToken: "ACCESS-newest-synthetic", refreshToken: "REFRESH-newest-synthetic" };
    await keyedStore().write(newest);
    const row = await raw(U);
    expect(row?.access_token).toBe("");
    expect(row?.refresh_token).toBe("");
    expect(row?.access_token_enc).not.toBeNull();
    expect(row?.refresh_token_enc).not.toBeNull();
    expect(await keyedStore().read()).toEqual(newest);
  });

  it("does not touch another member's row", async () => {
    await keyedStore(OTHER).write(OLD);
    const before = await raw(OTHER);
    await keyedStore().write(OLD);
    await keylessStore().write(NEW);
    expect(await raw(OTHER)).toEqual(before);
    expect(await keyedStore(OTHER).read()).toEqual(OLD);
  });
});

/** Everything that is not an explicit local run. The guard must hold in all. */
const CLOSED: ReadonlyArray<{ label: string; env: Record<string, string | undefined> }> = [
  { label: "production", env: { NODE_ENV: "production" } },
  { label: "production with the local opt-in set", env: { NODE_ENV: "production", [PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN]: "1" } },
  { label: "development without the opt-in (a hosted preview)", env: { NODE_ENV: "development" } },
  { label: "an unset NODE_ENV", env: { NODE_ENV: undefined } },
];

describe.each(CLOSED)("WHOOP mixed writer modes: $label refuses the keyless write", ({ env }) => {
  const close = (): void => {
    vi.stubEnv("NODE_ENV", env["NODE_ENV"] as string);
    vi.stubEnv(PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN, env[PROVIDER_TOKEN_PLAINTEXT_DEV_OPT_IN] as string);
  };

  it("and the existing keyed row is preserved byte for byte", async () => {
    await keyedStore().write(OLD);
    const before = await raw(U);
    close();

    await expect(keylessStore().write(NEW)).rejects.toBeInstanceOf(ProviderTokenEncryptionRequiredError);
    // An empty or whitespace-only key is no key.
    for (const encryptionKey of ["", "   ", null]) {
      await expect(
        createDrizzleWhoopTokenStoreForUser(db, U, { encryptionKey }).write(NEW),
      ).rejects.toMatchObject({ code: "provider_token_encryption_required" });
    }

    expect(await rowCount()).toBe(1);
    const after = await raw(U);
    // Both ciphertext columns: same bytes, so neither cleared nor rewritten.
    expect(Buffer.from(after!.access_token_enc!).equals(Buffer.from(before!.access_token_enc!))).toBe(true);
    expect(Buffer.from(after!.refresh_token_enc!).equals(Buffer.from(before!.refresh_token_enc!))).toBe(true);
    // And nothing else in the row moved: no plaintext, same expiry, scope
    // and updated_at.
    expect(after).toEqual(before);
    expect(after?.access_token).toBe("");
    expect(after?.refresh_token).toBe("");
    // The member is still connected, with the pair they had.
    expect(await keyedStore().read()).toEqual(OLD);
  });

  it("the refusal runs no statement and does not take the clear-and-retry path", async () => {
    await keyedStore().write(OLD);
    close();
    const warnings: string[] = [];
    const statements: string[] = [];
    const spied = new Proxy(db, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver) as unknown;
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          statements.push(String(prop));
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      },
    });
    const store = createDrizzleWhoopTokenStoreForUser(spied, U, {
      log: { warn: (_o, m) => warnings.push(m ?? "") },
    });
    await expect(store.write(NEW)).rejects.toBeInstanceOf(ProviderTokenEncryptionRequiredError);
    expect(statements).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it("the refusal names the table and carries no token or key", async () => {
    await keyedStore().write(OLD);
    close();
    const err = await keylessStore().write(NEW).then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(err).toBeInstanceOf(ProviderTokenEncryptionRequiredError);
    const text = `${err?.message} ${err?.stack}`;
    expect(text).toContain(TABLE);
    for (const secret of [NEW.accessToken, NEW.refreshToken, OLD.accessToken, OLD.refreshToken, KEY]) {
      expect(text).not.toContain(secret);
    }
  });

  it("creates no row for a member who has none", async () => {
    close();
    await expect(keylessStore().write(NEW)).rejects.toBeInstanceOf(ProviderTokenEncryptionRequiredError);
    expect(await rowCount()).toBe(0);
  });
});
