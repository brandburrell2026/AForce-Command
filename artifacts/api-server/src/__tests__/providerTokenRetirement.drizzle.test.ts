/**
 * Real-pgcrypto tests for the provider token stores and the plaintext
 * retirement pass (stop-ship SS-03, steps 1 and 2).
 *
 * `lib/db/src/__tests__/providerTokenCrypto.test.ts` and
 * `providerTokenPlaintextRetire.test.ts` run the same statements on PGlite
 * with stand-in `pgp_sym_encrypt` / `pgp_sym_decrypt`. Only the WHOOP store
 * had been run against real pgcrypto
 * (`whoopTokenStore.drizzle.test.ts`). This file covers what was left:
 *
 *   - Garmin, Oura and Strava stores: a keyed write stores ciphertext and
 *     an empty string in the plaintext columns, reads back, and stays
 *     per-member.
 *   - `retireProviderTokenPlaintext` on all four provider tables: missing
 *     ciphertext is filled, a column is cleared only when its ciphertext
 *     decrypts to exactly that value, a wrong key clears nothing, paging,
 *     repeat runs, and exact counters.
 *
 * SCOPE GUARD. `retireProviderTokenPlaintext` walks a whole table, and
 * other suites in this lane keep plaintext rows in `aforce_whoop_tokens`.
 * Every call here starts from `CURSOR`, and `retire()` first asserts that
 * no row after that cursor belongs to anyone else. Fixture ids start with
 * `PREFIX`, which sorts after the ids other suites use. The pass is never
 * called with a null cursor.
 *
 * Synthetic keys and tokens only. Every case seeds and removes its own
 * rows; nothing outside `PREFIX` is written or deleted.
 */
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import {
  db,
  createDrizzleGarminTokenStoreForUser,
  createDrizzleOuraTokenStoreForUser,
  createDrizzleStravaTokenStoreForUser,
  createDrizzleWhoopTokenStoreForUser,
  retireProviderTokenPlaintext,
  PROVIDER_TOKEN_TABLES,
  type ProviderTokenBundle,
  type ProviderTokenLogger,
  type ProviderTokenTable,
  type RetirePlaintextResult,
} from "@workspace/db";

// requires real Postgres with pgcrypto — runs in the DB lane (pnpm test:db)
const DB = Boolean(process.env["DB_TESTS"]);

const PREFIX = "zzzz_nexus001_";
/** Rows the pass may select: ids after this cursor. */
const CURSOR = `${PREFIX}m_`;
/** In range for the pass. */
const inRange = (n: string): string => `${PREFIX}p_${n}`;
/** Before the cursor: the pass must never select these. */
const beforeCursor = (n: string): string => `${PREFIX}a_${n}`;

const KEY_A = "nexus001-synthetic-key-A-not-a-secret";
const KEY_B = "nexus001-synthetic-key-B-not-a-secret";

const EXPIRES_AT = Date.UTC(2031, 2, 4, 5, 6, 7, 0);

interface Store {
  read(): Promise<ProviderTokenBundle | null>;
  write(t: ProviderTokenBundle): Promise<void>;
  clear(): Promise<void>;
}
type StoreFactory = (
  userId: string,
  opts?: { encryptionKey?: string | null; log?: ProviderTokenLogger },
) => Store;

const STORES: Record<ProviderTokenTable, StoreFactory> = {
  aforce_whoop_tokens: (u, o) => createDrizzleWhoopTokenStoreForUser(db, u, o),
  aforce_garmin_tokens: (u, o) => createDrizzleGarminTokenStoreForUser(db, u, o),
  aforce_oura_tokens: (u, o) => createDrizzleOuraTokenStoreForUser(db, u, o),
  aforce_strava_tokens: (u, o) => createDrizzleStravaTokenStoreForUser(db, u, o),
};

interface RawRow extends Record<string, unknown> {
  user_id: string;
  access_token: string;
  refresh_token: string;
  access_token_enc: Buffer | null;
  refresh_token_enc: Buffer | null;
  expires_at: Date;
  scope: string | null;
  updated_at: Date;
}

async function raw(table: ProviderTokenTable, userId: string): Promise<RawRow> {
  const result = await db.execute<RawRow>(sql`
    select user_id, access_token, refresh_token,
           access_token_enc, refresh_token_enc,
           expires_at, scope, updated_at
      from ${sql.identifier(table)}
     where user_id = ${userId}
  `);
  expect(result.rows).toHaveLength(1);
  return result.rows[0]!;
}

/** Decrypts one ciphertext column with real pgcrypto. Raises on a wrong key. */
async function decrypt(
  table: ProviderTokenTable,
  userId: string,
  column: "access_token_enc" | "refresh_token_enc",
  key: string,
): Promise<string | null> {
  const result = await db.execute<{ v: string | null }>(sql`
    select pgp_sym_decrypt(${sql.identifier(column)}, ${key}) as v
      from ${sql.identifier(table)}
     where user_id = ${userId}
  `);
  return result.rows[0]?.v ?? null;
}

interface Enc {
  value: string;
  key: string;
}
interface Seed {
  access: string;
  refresh: string;
  accessEnc?: Enc;
  refreshEnc?: Enc;
}

/** Inserts one fixture row exactly as described, bypassing the stores. */
async function seed(
  table: ProviderTokenTable,
  userId: string,
  s: Seed,
): Promise<void> {
  const enc = (e: Enc | undefined) =>
    e ? sql`pgp_sym_encrypt(${e.value}, ${e.key})` : sql`null`;
  await db.execute(sql`
    insert into ${sql.identifier(table)}
      (user_id, access_token, refresh_token,
       access_token_enc, refresh_token_enc, expires_at, scope)
    values
      (${userId}, ${s.access}, ${s.refresh},
       ${enc(s.accessEnc)}, ${enc(s.refreshEnc)},
       ${new Date(EXPIRES_AT)}, ${"synthetic"})
  `);
}

/** Removes this file's fixtures, and nothing else, from all four tables. */
async function removeFixtures(): Promise<void> {
  for (const table of PROVIDER_TOKEN_TABLES) {
    await db.execute(sql`
      delete from ${sql.identifier(table)}
       where left(user_id, ${PREFIX.length}) = ${PREFIX}
    `);
  }
}

interface Warning {
  obj: Record<string, unknown>;
  msg?: string;
}

/**
 * Runs one page of the pass from `after` (never from the table start).
 * Refuses to run if any row it could select is not one of this file's
 * fixtures.
 */
async function retire(
  table: ProviderTokenTable,
  key: string,
  batchSize: number,
  after: string = CURSOR,
  warnings: Warning[] = [],
): Promise<RetirePlaintextResult> {
  expect(after >= CURSOR).toBe(true);
  const foreign = await db.execute<{ n: string }>(sql`
    select count(*)::text as n from ${sql.identifier(table)}
     where (access_token <> '' or refresh_token <> '')
       and user_id > ${CURSOR}
       and left(user_id, ${PREFIX.length}) <> ${PREFIX}
  `);
  expect(Number(foreign.rows[0]?.n)).toBe(0);
  return retireProviderTokenPlaintext(db, table, key, batchSize, after, {
    warn: (obj, msg) => warnings.push({ obj, msg }),
  });
}

/** No warning may carry a token value. Every fixture token matches this. */
const expectNoTokenValue = (warnings: Warning[]): void => {
  expect(JSON.stringify(warnings)).not.toMatch(/[AR]T_[a-z0-9]+_synthetic/);
};

const bytes = (b: Buffer | null): string | null =>
  b === null ? null : Buffer.from(b).toString("hex");

/** Everything about a row that the pass could change. */
const snapshot = (r: RawRow) => ({
  access_token: r.access_token,
  refresh_token: r.refresh_token,
  access_token_enc: bytes(r.access_token_enc),
  refresh_token_enc: bytes(r.refresh_token_enc),
  expires_at: new Date(r.expires_at).getTime(),
  scope: r.scope,
  updated_at: new Date(r.updated_at).getTime(),
});

beforeEach(async () => {
  if (DB) await removeFixtures();
});
afterAll(async () => {
  if (DB) await removeFixtures();
});

// ── Garmin, Oura, Strava stores on real pgcrypto ─────────────────────
// (WHOOP's store is covered by whoopTokenStore.drizzle.test.ts.)

const STORE_TABLES: ProviderTokenTable[] = [
  "aforce_garmin_tokens",
  "aforce_oura_tokens",
  "aforce_strava_tokens",
];

describe.runIf(DB).each(STORE_TABLES)("%s store (real pgcrypto)", (table) => {
  const make = STORES[table];
  const tokens = (tag: string): ProviderTokenBundle => ({
    accessToken: `AT_${tag}_synthetic`,
    refreshToken: `RT_${tag}_synthetic`,
    expiresAt: EXPIRES_AT,
    scope: "synthetic scope",
  });

  it("refuses an empty member id", () => {
    expect(() => make("")).toThrow(/userId must be non-empty/);
  });

  it("reads null when the member has no row", async () => {
    expect(await make(beforeCursor("none"), { encryptionKey: KEY_A }).read()).toBeNull();
  });

  it("a keyed write stores ciphertext and an empty string in both plaintext columns", async () => {
    const id = beforeCursor("keyed");
    await make(id, { encryptionKey: KEY_A }).write(tokens("keyed"));
    const row = await raw(table, id);
    expect(row.access_token).toBe("");
    expect(row.refresh_token).toBe("");
    expect(row.access_token_enc).not.toBeNull();
    expect(row.refresh_token_enc).not.toBeNull();
    for (const enc of [row.access_token_enc!, row.refresh_token_enc!]) {
      const text = Buffer.from(enc).toString("latin1");
      expect(text).not.toContain("AT_keyed_synthetic");
      expect(text).not.toContain("RT_keyed_synthetic");
    }
    // The ciphertext is real: pgcrypto returns the token with the key.
    expect(await decrypt(table, id, "access_token_enc", KEY_A)).toBe("AT_keyed_synthetic");
    expect(await decrypt(table, id, "refresh_token_enc", KEY_A)).toBe("RT_keyed_synthetic");
  });

  it("a keyed write then a keyed read round-trips every field", async () => {
    const id = beforeCursor("roundtrip");
    const store = make(id, { encryptionKey: KEY_A });
    await store.write(tokens("rt"));
    expect(await store.read()).toEqual(tokens("rt"));
  });

  it("a keyed refresh replaces the tokens and stores no plaintext", async () => {
    const id = beforeCursor("refresh");
    const store = make(id, { encryptionKey: KEY_A });
    await store.write(tokens("v1"));
    await store.write(tokens("v2"));
    expect(await store.read()).toEqual(tokens("v2"));
    const row = await raw(table, id);
    expect(row.access_token).toBe("");
    expect(row.refresh_token).toBe("");
  });

  it("a keyed refresh of a legacy plaintext row removes its plaintext", async () => {
    const id = beforeCursor("legacy");
    await seed(table, id, { access: "AT_legacy_synthetic", refresh: "RT_legacy_synthetic" });
    const store = make(id, { encryptionKey: KEY_A });
    // Before the refresh the legacy row is read from its plaintext.
    expect((await store.read())?.accessToken).toBe("AT_legacy_synthetic");
    await store.write(tokens("fresh"));
    const row = await raw(table, id);
    expect(row.access_token).toBe("");
    expect(row.refresh_token).toBe("");
    expect(await store.read()).toEqual(tokens("fresh"));
  });

  it("a wrong key, or no key, reads as not connected and never returns an empty token", async () => {
    const id = beforeCursor("wrongkey");
    await make(id, { encryptionKey: KEY_A }).write(tokens("wk"));
    expect(await make(id, { encryptionKey: KEY_B }).read()).toBeNull();
    expect(await make(id).read()).toBeNull();
    // The row is unharmed and still reads with the right key.
    expect(await make(id, { encryptionKey: KEY_A }).read()).toEqual(tokens("wk"));
  });

  it("members stay isolated: one member's write, refresh and clear never reach another", async () => {
    const a = beforeCursor("iso_a");
    const b = beforeCursor("iso_b");
    const storeA = make(a, { encryptionKey: KEY_A });
    const storeB = make(b, { encryptionKey: KEY_A });
    await storeA.write(tokens("a1"));
    await storeB.write(tokens("b1"));
    const bBefore = snapshot(await raw(table, b));

    await storeA.write(tokens("a2"));
    expect(await storeA.read()).toEqual(tokens("a2"));
    expect(await storeB.read()).toEqual(tokens("b1"));
    expect(snapshot(await raw(table, b))).toEqual(bBefore);

    await storeA.clear();
    expect(await storeA.read()).toBeNull();
    expect(await storeB.read()).toEqual(tokens("b1"));
    expect(snapshot(await raw(table, b))).toEqual(bBefore);
  });

  it("the same member id in another provider's table is a separate record", async () => {
    const id = beforeCursor("crossprovider");
    await make(id, { encryptionKey: KEY_A }).write(tokens("mine"));
    for (const other of PROVIDER_TOKEN_TABLES.filter((t) => t !== table)) {
      expect(await STORES[other](id, { encryptionKey: KEY_A }).read()).toBeNull();
    }
  });
});

// ── retireProviderTokenPlaintext on all four tables ──────────────────

describe.runIf(DB)("retireProviderTokenPlaintext covers the four provider tables", () => {
  it("lists exactly the tables this file runs against", () => {
    expect([...PROVIDER_TOKEN_TABLES].sort()).toEqual(Object.keys(STORES).sort());
  });
});

describe.runIf(DB).each([...PROVIDER_TOKEN_TABLES])(
  "retireProviderTokenPlaintext on %s (real pgcrypto)",
  (table) => {
    const AT = "AT_plain_synthetic";
    const RT = "RT_plain_synthetic";
    const keyedStore = (id: string) => STORES[table](id, { encryptionKey: KEY_A });

    it("fills missing ciphertext, verifies it, then clears the plaintext", async () => {
      const id = inRange("plainonly");
      await seed(table, id, { access: AT, refresh: RT });
      const before = snapshot(await raw(table, id));

      const result = await retire(table, KEY_A, 10);
      expect(result).toEqual({
        scanned: 1, cleared: 1, skipped: 0, failed: 0, nextAfterUserId: null,
      });

      const row = await raw(table, id);
      expect(row.access_token).toBe("");
      expect(row.refresh_token).toBe("");
      expect(await decrypt(table, id, "access_token_enc", KEY_A)).toBe(AT);
      expect(await decrypt(table, id, "refresh_token_enc", KEY_A)).toBe(RT);
      // Clearing is not a token change.
      const after = snapshot(row);
      expect(after.updated_at).toBe(before.updated_at);
      expect(after.expires_at).toBe(before.expires_at);
      expect(after.scope).toBe(before.scope);
      // The member is still connected.
      expect(await keyedStore(id).read()).toEqual({
        accessToken: AT, refreshToken: RT, expiresAt: EXPIRES_AT, scope: "synthetic",
      });
    });

    it("clears a dual-written row and leaves its ciphertext byte-for-byte", async () => {
      const id = inRange("dual");
      await seed(table, id, {
        access: AT, refresh: RT,
        accessEnc: { value: AT, key: KEY_A },
        refreshEnc: { value: RT, key: KEY_A },
      });
      const before = snapshot(await raw(table, id));

      expect(await retire(table, KEY_A, 10)).toEqual({
        scanned: 1, cleared: 1, skipped: 0, failed: 0, nextAfterUserId: null,
      });

      const after = snapshot(await raw(table, id));
      expect(after).toEqual({ ...before, access_token: "", refresh_token: "" });
      expect(await decrypt(table, id, "access_token_enc", KEY_A)).toBe(AT);
      expect(await decrypt(table, id, "refresh_token_enc", KEY_A)).toBe(RT);
    });

    it.each([
      ["access_token_enc", "refresh_token_enc"],
      ["refresh_token_enc", "access_token_enc"],
    ] as const)(
      "completes a half-encrypted row: keeps the existing %s, fills %s",
      async (existing, missing) => {
        const id = inRange("half");
        await seed(table, id, {
          access: AT, refresh: RT,
          ...(existing === "access_token_enc"
            ? { accessEnc: { value: AT, key: KEY_A } }
            : { refreshEnc: { value: RT, key: KEY_A } }),
        });
        const before = await raw(table, id);
        expect(before[missing]).toBeNull();

        expect(await retire(table, KEY_A, 10)).toEqual({
          scanned: 1, cleared: 1, skipped: 0, failed: 0, nextAfterUserId: null,
        });

        const after = await raw(table, id);
        expect(bytes(after[existing])).toBe(bytes(before[existing]));
        expect(after[missing]).not.toBeNull();
        expect(after.access_token).toBe("");
        expect(after.refresh_token).toBe("");
        expect(await decrypt(table, id, "access_token_enc", KEY_A)).toBe(AT);
        expect(await decrypt(table, id, "refresh_token_enc", KEY_A)).toBe(RT);
      },
    );

    it("access ciphertext holds a different value: access plaintext stays, refresh clears", async () => {
      const id = inRange("mismatch_access");
      await seed(table, id, {
        access: AT, refresh: RT,
        accessEnc: { value: "AT_other_synthetic", key: KEY_A },
        refreshEnc: { value: RT, key: KEY_A },
      });
      const before = snapshot(await raw(table, id));
      const warnings: Warning[] = [];

      expect(await retire(table, KEY_A, 10, CURSOR, warnings)).toEqual({
        scanned: 1, cleared: 0, skipped: 1, failed: 0, nextAfterUserId: null,
      });

      expect(snapshot(await raw(table, id))).toEqual({ ...before, refresh_token: "" });
      expect(await decrypt(table, id, "access_token_enc", KEY_A)).toBe("AT_other_synthetic");
      expect(await decrypt(table, id, "refresh_token_enc", KEY_A)).toBe(RT);
      expect(warnings).toHaveLength(1);
      expectNoTokenValue(warnings);
    });

    it("refresh ciphertext holds a different value: refresh plaintext stays, access clears", async () => {
      const id = inRange("mismatch_refresh");
      await seed(table, id, {
        access: AT, refresh: RT,
        accessEnc: { value: AT, key: KEY_A },
        refreshEnc: { value: "RT_other_synthetic", key: KEY_A },
      });
      const before = snapshot(await raw(table, id));

      expect(await retire(table, KEY_A, 10)).toEqual({
        scanned: 1, cleared: 0, skipped: 1, failed: 0, nextAfterUserId: null,
      });

      expect(snapshot(await raw(table, id))).toEqual({ ...before, access_token: "" });
      expect(await decrypt(table, id, "access_token_enc", KEY_A)).toBe(AT);
      expect(await decrypt(table, id, "refresh_token_enc", KEY_A)).toBe("RT_other_synthetic");
    });

    it("both ciphertexts hold different values: nothing clears", async () => {
      const id = inRange("mismatch_both");
      await seed(table, id, {
        access: AT, refresh: RT,
        accessEnc: { value: "AT_other_synthetic", key: KEY_A },
        refreshEnc: { value: "RT_other_synthetic", key: KEY_A },
      });
      const before = snapshot(await raw(table, id));

      expect(await retire(table, KEY_A, 10)).toEqual({
        scanned: 1, cleared: 0, skipped: 1, failed: 0, nextAfterUserId: null,
      });
      expect(snapshot(await raw(table, id))).toEqual(before);
    });

    it("a wrong key clears nothing and leaves the whole row as it was", async () => {
      const id = inRange("wrongkey");
      await seed(table, id, {
        access: AT, refresh: RT,
        accessEnc: { value: AT, key: KEY_B },
        refreshEnc: { value: RT, key: KEY_B },
      });
      const before = snapshot(await raw(table, id));
      const warnings: Warning[] = [];

      expect(await retire(table, KEY_A, 10, CURSOR, warnings)).toEqual({
        scanned: 1, cleared: 0, skipped: 0, failed: 1, nextAfterUserId: null,
      });

      expect(snapshot(await raw(table, id))).toEqual(before);
      // Still decryptable with the key it was written with.
      expect(await decrypt(table, id, "access_token_enc", KEY_B)).toBe(AT);
      expect(await decrypt(table, id, "refresh_token_enc", KEY_B)).toBe(RT);
      expect(warnings).toHaveLength(1);
      expectNoTokenValue(warnings);
    });

    // REPRODUCER (product defect, not fixed here). `it.fails` passes while
    // the defect exists and fails once it is fixed; then make it a plain `it`.
    // On a wrong key the pass logs `err.message`. Drizzle's message for a
    // failed query ends with the bound parameters, and the encryption key
    // is one of them, so the key is written to the warning.
    it.fails("REPRODUCER: the wrong-key warning from the pass must not carry the encryption key", async () => {
      const id = inRange("wrongkey_log");
      await seed(table, id, {
        access: AT, refresh: RT,
        accessEnc: { value: AT, key: KEY_B },
        refreshEnc: { value: RT, key: KEY_B },
      });
      const warnings: Warning[] = [];
      await retire(table, KEY_A, 10, CURSOR, warnings);
      expect(warnings).toHaveLength(1);
      expect(JSON.stringify(warnings)).not.toContain(KEY_A);
    });

    // REPRODUCER (same defect, read path): a store read with a wrong key
    // logs the failed decrypt the same way.
    it.fails("REPRODUCER: the wrong-key warning from a store read must not carry the encryption key", async () => {
      const id = beforeCursor("wrongkey_read_log");
      await keyedStore(id).write({
        accessToken: AT, refreshToken: RT, expiresAt: EXPIRES_AT, scope: "synthetic",
      });
      const warnings: Warning[] = [];
      const store = STORES[table](id, {
        encryptionKey: KEY_B,
        log: { warn: (obj, msg) => warnings.push({ obj, msg }) },
      });
      expect(await store.read()).toBeNull();
      expect(warnings.length).toBeGreaterThan(0);
      expect(JSON.stringify(warnings)).not.toContain(KEY_B);
    });

    it("a wrong key on a half-encrypted row never clears plaintext or alters the existing ciphertext", async () => {
      const id = inRange("wrongkey_half");
      await seed(table, id, {
        access: AT, refresh: RT,
        accessEnc: { value: AT, key: KEY_B },
      });
      const before = snapshot(await raw(table, id));

      expect(await retire(table, KEY_A, 10)).toEqual({
        scanned: 1, cleared: 0, skipped: 0, failed: 1, nextAfterUserId: null,
      });

      const after = snapshot(await raw(table, id));
      expect(after.access_token).toBe(AT);
      expect(after.refresh_token).toBe(RT);
      expect(after.access_token_enc).toBe(before.access_token_enc);
      expect(await decrypt(table, id, "access_token_enc", KEY_B)).toBe(AT);
      expect(after.updated_at).toBe(before.updated_at);
    });

    it("counts a cleared, a skipped and a failed row in one page", async () => {
      await seed(table, inRange("mix_1_ok"), { access: AT, refresh: RT });
      await seed(table, inRange("mix_2_skip"), {
        access: AT, refresh: RT,
        accessEnc: { value: "AT_other_synthetic", key: KEY_A },
        refreshEnc: { value: RT, key: KEY_A },
      });
      await seed(table, inRange("mix_3_fail"), {
        access: AT, refresh: RT,
        accessEnc: { value: AT, key: KEY_B },
        refreshEnc: { value: RT, key: KEY_B },
      });

      expect(await retire(table, KEY_A, 10)).toEqual({
        scanned: 3, cleared: 1, skipped: 1, failed: 1, nextAfterUserId: null,
      });
      expect((await raw(table, inRange("mix_1_ok"))).access_token).toBe("");
      expect((await raw(table, inRange("mix_2_skip"))).access_token).toBe(AT);
      expect((await raw(table, inRange("mix_3_fail"))).access_token).toBe(AT);
      expect((await raw(table, inRange("mix_3_fail"))).refresh_token).toBe(RT);
    });

    it("leaves unrelated records untouched", async () => {
      const target = inRange("target");
      const alreadyClear = inRange("already_clear");
      const outside = beforeCursor("outside");
      await seed(table, target, { access: AT, refresh: RT });
      // In range, nothing left to clear: written by the keyed store.
      await keyedStore(alreadyClear).write({
        accessToken: "AT_clear_synthetic", refreshToken: "RT_clear_synthetic",
        expiresAt: EXPIRES_AT, scope: "synthetic",
      });
      // Holds plaintext but sits before the cursor: not this page's row.
      await seed(table, outside, { access: "AT_out_synthetic", refresh: "RT_out_synthetic" });
      // The same member ids in the other three provider tables.
      const others = PROVIDER_TOKEN_TABLES.filter((t) => t !== table);
      for (const other of others) {
        await seed(other, target, { access: "AT_x_synthetic", refresh: "RT_x_synthetic" });
      }

      const clearBefore = snapshot(await raw(table, alreadyClear));
      const outsideBefore = snapshot(await raw(table, outside));
      const othersBefore = await Promise.all(
        others.map(async (other) => snapshot(await raw(other, target))),
      );

      expect(await retire(table, KEY_A, 10)).toEqual({
        scanned: 1, cleared: 1, skipped: 0, failed: 0, nextAfterUserId: null,
      });

      expect(snapshot(await raw(table, alreadyClear))).toEqual(clearBefore);
      expect(snapshot(await raw(table, outside))).toEqual(outsideBefore);
      const othersAfter = await Promise.all(
        others.map(async (other) => snapshot(await raw(other, target))),
      );
      expect(othersAfter).toEqual(othersBefore);
      expect(await keyedStore(alreadyClear).read()).toEqual({
        accessToken: "AT_clear_synthetic", refreshToken: "RT_clear_synthetic",
        expiresAt: EXPIRES_AT, scope: "synthetic",
      });
    });

    it("pages by member id, and an unreadable row does not block the rows after it", async () => {
      const ids = ["pg_1", "pg_2", "pg_3", "pg_4", "pg_5"].map(inRange);
      // The first row in id order cannot be verified with KEY_A.
      await seed(table, ids[0]!, {
        access: AT, refresh: RT,
        accessEnc: { value: AT, key: KEY_B },
        refreshEnc: { value: RT, key: KEY_B },
      });
      for (const id of ids.slice(1)) await seed(table, id, { access: AT, refresh: RT });

      const page1 = await retire(table, KEY_A, 2);
      expect(page1).toEqual({
        scanned: 2, cleared: 1, skipped: 0, failed: 1, nextAfterUserId: ids[1],
      });
      const page2 = await retire(table, KEY_A, 2, page1.nextAfterUserId!);
      expect(page2).toEqual({
        scanned: 2, cleared: 2, skipped: 0, failed: 0, nextAfterUserId: ids[3],
      });
      const page3 = await retire(table, KEY_A, 2, page2.nextAfterUserId!);
      expect(page3).toEqual({
        scanned: 1, cleared: 1, skipped: 0, failed: 0, nextAfterUserId: null,
      });

      for (const id of ids.slice(1)) {
        const row = await raw(table, id);
        expect(row.access_token).toBe("");
        expect(row.refresh_token).toBe("");
        expect(await decrypt(table, id, "access_token_enc", KEY_A)).toBe(AT);
        expect(await decrypt(table, id, "refresh_token_enc", KEY_A)).toBe(RT);
      }
      const unreadable = await raw(table, ids[0]!);
      expect(unreadable.access_token).toBe(AT);
      expect(unreadable.refresh_token).toBe(RT);

      // A fresh walk finds only the unreadable row, and still clears nothing.
      expect(await retire(table, KEY_A, 2)).toEqual({
        scanned: 1, cleared: 0, skipped: 0, failed: 1, nextAfterUserId: null,
      });
    });

    it("a full page returns a cursor even when it was the last one; the next page is empty", async () => {
      const ids = ["full_1", "full_2"].map(inRange);
      for (const id of ids) await seed(table, id, { access: AT, refresh: RT });

      const page1 = await retire(table, KEY_A, 2);
      expect(page1).toEqual({
        scanned: 2, cleared: 2, skipped: 0, failed: 0, nextAfterUserId: ids[1],
      });
      expect(await retire(table, KEY_A, 2, page1.nextAfterUserId!)).toEqual({
        scanned: 0, cleared: 0, skipped: 0, failed: 0, nextAfterUserId: null,
      });
    });

    it("a repeat run selects nothing and changes nothing", async () => {
      const ok = inRange("rep_ok");
      const skip = inRange("rep_skip");
      await seed(table, ok, { access: AT, refresh: RT });
      await seed(table, skip, {
        access: AT, refresh: RT,
        accessEnc: { value: "AT_other_synthetic", key: KEY_A },
        refreshEnc: { value: RT, key: KEY_A },
      });

      expect(await retire(table, KEY_A, 10)).toEqual({
        scanned: 2, cleared: 1, skipped: 1, failed: 0, nextAfterUserId: null,
      });
      const okAfterFirst = snapshot(await raw(table, ok));
      const skipAfterFirst = snapshot(await raw(table, skip));

      // The cleared row is no longer a candidate; the mismatched row is
      // looked at again and left alone again.
      expect(await retire(table, KEY_A, 10)).toEqual({
        scanned: 1, cleared: 0, skipped: 1, failed: 0, nextAfterUserId: null,
      });
      expect(snapshot(await raw(table, ok))).toEqual(okAfterFirst);
      expect(snapshot(await raw(table, skip))).toEqual(skipAfterFirst);
      expect(await decrypt(table, ok, "access_token_enc", KEY_A)).toBe(AT);
      expect(await decrypt(table, ok, "refresh_token_enc", KEY_A)).toBe(RT);
    });

    it("refuses an empty key or a bad batch size before touching a row", async () => {
      const id = inRange("args");
      await seed(table, id, { access: AT, refresh: RT });
      const before = snapshot(await raw(table, id));

      await expect(retire(table, "   ", 10)).rejects.toThrow(/encryptionKey/);
      await expect(retire(table, KEY_A, 0)).rejects.toThrow(/batchSize/);
      await expect(retire(table, KEY_A, 1.5)).rejects.toThrow(/batchSize/);
      expect(snapshot(await raw(table, id))).toEqual(before);
    });
  },
);
