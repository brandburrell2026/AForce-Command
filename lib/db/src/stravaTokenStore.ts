/**
 * Strava OAuth2 token store — server-side, per-user persistence.
 *
 * Faithful mirror of `ouraTokenStore.ts` / `whoopTokenStore.ts` /
 * `garminTokenStore.ts`. The four stores are intentionally
 * shape-identical so the Strava token manager can be a near-drop-in
 * port of Oura's/WHOOP's.
 *
 * `expiresAt` semantics:
 *   - In-memory / manager: epoch ms (cheap arithmetic).
 *   - Postgres boundary: `timestamptz`. Converted at the store boundary.
 *
 * Hidden-infra: nothing writes here until STRAVA_CLIENT_ID +
 * STRAVA_CLIENT_SECRET + STRAVA_OAUTH_REDIRECT_URI are all configured
 * (the OAuth router is only mounted then). With nothing configured the
 * schema simply sits unused.
 */

import { eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { aforceStravaTokens } from "./schema/aforce";
import {
  assertProviderTokenWriteAllowed,
  normalizeTokenEncryptionKey,
  readProviderTokens,
  writeEncryptedProviderTokens,
} from "./providerTokenCrypto";

/** Same shape as the WHOOP/Garmin/Oura token bundle. `expiresAt` is epoch ms. */
export interface StravaTokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms when the access token expires. */
  expiresAt: number;
  /** Space-delimited scopes the user granted. Optional — null when
   *  Strava doesn't echo `scope` back. */
  scope?: string | null;
}

/**
 * Minimal logger shape — keeps this lib pino-free. The store only
 * needs `warn` (decrypt fallback) and `error` (unrecoverable).
 */
export interface StravaTokenStoreLogger {
  warn: (obj: Record<string, unknown>, msg?: string) => void;
}

export interface DrizzleStravaTokenStoreOptions {
  /**
   * **Stop-ship SS-03 (2026-12-10) supersedes the paragraphs below where
   * they say "dual-write" or "falls back to plaintext".** A keyed write
   * now stores ciphertext only, with an empty string in the plaintext
   * columns; a keyed read has no plaintext fallback once a row has been
   * rewritten; and production refuses a keyless write. See
   * `providerTokenCrypto.ts`.
   *
   * **Phase A invariant — all writers in the same deployment MUST
   * agree on this key.** If some writers run keyed and others keyless
   * against the same row, the keyless writes update the plaintext
   * column but leave the enc column stale; a subsequent keyed read
   * then prefers the stale enc value. The runtime call sites read the
   * same `STRAVA_TOKEN_ENCRYPTION_KEY` env var to keep this invariant.
   *
   * pgcrypto symmetric key. When set, the store DUAL-WRITES (plaintext
   * column + `pgp_sym_encrypt(token, key)` ciphertext column) and
   * PREFERS the encrypted column on read. When the ciphertext column
   * is null (legacy row) OR `pgp_sym_decrypt` throws (wrong key,
   * corruption), the store falls back to the plaintext column and the
   * read still succeeds.
   *
   * **Hidden-infra contract**: unset (default) = unchanged behavior.
   * Plaintext-only writes/reads, encrypted columns stay null.
   */
  encryptionKey?: string | null;
  /** Optional logger for decrypt fallback / dual-write failure paths.
   *  Defaults to a no-op. */
  log?: StravaTokenStoreLogger;
}

/**
 * Per-user storage adapter. Once a store is created it is bound to a
 * single `userId`; the manager doesn't need to know about user
 * identity, which keeps the mobile/server manager surfaces identical.
 */
export interface StravaTokenStore {
  read(): Promise<StravaTokens | null>;
  write(t: StravaTokens): Promise<void>;
  clear(): Promise<void>;
}

/** In-memory store. Use for tests, local dev, and as a fallback when
 *  DB is unavailable. */
export function createInMemoryStravaTokenStore(
  seed: StravaTokens | null = null,
): StravaTokenStore {
  let current: StravaTokens | null = seed;
  return {
    async read() {
      return current;
    },
    async write(t) {
      current = { ...t };
    },
    async clear() {
      current = null;
    },
  };
}

/**
 * Phase B operational helper — encrypt plaintext columns into the enc
 * columns for rows that pre-date the encryption opt-in. Idempotent and
 * batched; returns the number of rows updated. Mirrors the
 * WHOOP/Garmin/Oura backfill helper exactly.
 */
export async function backfillStravaTokenEncryption(
  db: NodePgDatabase<Record<string, unknown>>,
  encryptionKey: string,
  batchSize: number,
): Promise<number> {
  if (typeof encryptionKey !== "string" || encryptionKey.trim() === "") {
    throw new Error(
      "backfillStravaTokenEncryption: encryptionKey must be a non-empty string",
    );
  }
  if (!Number.isFinite(batchSize) || batchSize <= 0) {
    throw new Error(
      "backfillStravaTokenEncryption: batchSize must be a positive number",
    );
  }
  // The batch is chosen ONCE, in a materialized CTE, and the update then
  // joins to it. Written as `where user_id in (select ... limit N)`, the
  // planner may run the subquery as the inner side of a nested-loop semi
  // join and re-evaluate it per row; `for update skip locked` then skips
  // the row the previous evaluation locked and picks the next one, so one
  // call could encrypt far more than `batchSize` rows.
  const result = await db.execute<{ user_id: string }>(sql`
    with batch as materialized (
       select user_id from aforce_strava_tokens
        where (access_token_enc is null and access_token <> '')
           or (refresh_token_enc is null and refresh_token <> '')
        limit ${batchSize}
        for update skip locked
    )
    update aforce_strava_tokens as t
       set access_token_enc  = coalesce(
             access_token_enc,
             case when access_token <> ''
               then pgp_sym_encrypt(access_token, ${encryptionKey}) end
           ),
           refresh_token_enc = coalesce(
             refresh_token_enc,
             case when refresh_token <> ''
               then pgp_sym_encrypt(refresh_token, ${encryptionKey}) end
           ),
           updated_at        = now()
      from batch
     where t.user_id = batch.user_id
     returning t.user_id
  `);
  return result.rows.length;
}

/**
 * Operational readout — count rows by encryption status. Mirrors the
 * WHOOP/Garmin/Oura status helper exactly (single SQL roundtrip via
 * FILTER aggregates).
 */
export async function getStravaTokenEncryptionStatus(
  db: NodePgDatabase<Record<string, unknown>>,
): Promise<{
  total: number;
  encrypted: number;
  plaintextOnly: number;
  halfEncrypted: number;
}> {
  const result = await db.execute<{
    total: string;
    encrypted: string;
    plaintext_only: string;
    half_encrypted: string;
  }>(sql`
    select
      count(*)::text as total,
      count(*) filter (
        where access_token_enc is not null and refresh_token_enc is not null
      )::text as encrypted,
      count(*) filter (
        where access_token_enc is null and refresh_token_enc is null
      )::text as plaintext_only,
      count(*) filter (
        where (access_token_enc is null) <> (refresh_token_enc is null)
      )::text as half_encrypted
    from aforce_strava_tokens
  `);
  const row = result.rows[0];
  return {
    total: row ? Number(row.total) : 0,
    encrypted: row ? Number(row.encrypted) : 0,
    plaintextOnly: row ? Number(row.plaintext_only) : 0,
    halfEncrypted: row ? Number(row.half_encrypted) : 0,
  };
}

/**
 * Per-user, Postgres-backed store. Pass the user's id once; the
 * returned store talks only about that user.
 */
export function createDrizzleStravaTokenStoreForUser(
  db: NodePgDatabase<Record<string, unknown>>,
  userId: string,
  opts: DrizzleStravaTokenStoreOptions = {},
): StravaTokenStore {
  if (!userId) {
    throw new Error(
      "createDrizzleStravaTokenStoreForUser: userId must be non-empty",
    );
  }

  const encryptionKey = normalizeTokenEncryptionKey(opts.encryptionKey);
  const log = opts.log;

  return {
    async read() {
      // Ciphertext when a key is set; a row written before encryption was
      // on is read from plaintext until its next write. See
      // providerTokenCrypto.ts (stop-ship SS-03).
      return readProviderTokens(db, "aforce_strava_tokens", userId, encryptionKey, log);
    },
    async write(t) {
      // Production never stores a token without a key. Checked before any
      // statement so a refused write leaves an existing row untouched.
      assertProviderTokenWriteAllowed("aforce_strava_tokens", encryptionKey);
      if (encryptionKey) {
        await writeEncryptedProviderTokens(db, "aforce_strava_tokens", userId, t, encryptionKey);
        return;
      }

      await db
        .insert(aforceStravaTokens)
        .values({
          userId,
          accessToken: t.accessToken,
          refreshToken: t.refreshToken,
          expiresAt: new Date(t.expiresAt),
          scope: t.scope ?? null,
        })
        .onConflictDoUpdate({
          target: aforceStravaTokens.userId,
          set: {
            accessToken: t.accessToken,
            // A keyless write (never production) must not leave an older
            // ciphertext beside the new plaintext: a later keyed read would
            // prefer it and return a stale token (SS-03).
            accessTokenEnc: null,
            refreshTokenEnc: null,
            refreshToken: t.refreshToken,
            expiresAt: new Date(t.expiresAt),
            scope: t.scope ?? null,
            updatedAt: sql`now()`,
          },
        });
    },
    async clear() {
      await db
        .delete(aforceStravaTokens)
        .where(eq(aforceStravaTokens.userId, userId));
    },
  };
}
