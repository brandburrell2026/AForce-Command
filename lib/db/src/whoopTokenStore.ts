/**
 * WHOOP OAuth2 token store — server-side, per-user persistence.
 *
 * Mirrors the mobile `WhoopTokenStore` interface from
 * `artifacts/aforce-os/services/whoopAuth.ts` so the server-side
 * `WhoopTokenManager` can be a near-drop-in port. Differences from
 * mobile:
 *   - Mobile is single-user, device-bound (`expo-secure-store`).
 *   - Server is multi-user, Postgres-backed — every store is bound
 *     to a single `userId` via the factory functions below. Once
 *     bound, the read/write/clear interface is identical, which
 *     keeps the manager code shape-compatible with mobile.
 *
 * `expiresAt` semantics:
 *   - In-memory and in the manager: epoch ms (cheap arithmetic).
 *   - At the Postgres boundary: `timestamptz` for native ordering
 *     and index range scans. Converted at the store boundary.
 *
 * Architecture lock: hidden-infra. No UI / public route writes here
 * yet. The schema + store + manager land first; OAuth callback +
 * biometrics worker follow in later PRs.
 */

import { eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { aforceWhoopTokens } from "./schema/aforce";
import {
  assertProviderTokenWriteAllowed,
  describeProviderTokenError,
  normalizeTokenEncryptionKey,
  readProviderTokens,
  writeEncryptedProviderTokens,
} from "./providerTokenCrypto";

/** Same shape as mobile `WhoopTokens`. `expiresAt` is epoch ms. */
export interface WhoopTokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms when the access token expires. */
  expiresAt: number;
  /** Space-separated scopes the user granted. Optional — null on
   *  legacy rows or when WHOOP didn't echo `scope` back. */
  scope?: string | null;
}

/**
 * Minimal logger shape — keeps this lib pino-free. The store only
 * needs `warn` (decrypt fallback) and `error` (unrecoverable).
 */
export interface WhoopTokenStoreLogger {
  warn: (obj: Record<string, unknown>, msg?: string) => void;
}

export interface DrizzleWhoopTokenStoreOptions {
  /**
   * **Stop-ship SS-03 (2026-12-10) supersedes the paragraphs below where
   * they say "dual-write" or "falls back to plaintext".** A keyed write
   * now stores ciphertext only, with an empty string in the plaintext
   * columns; a keyed read has no plaintext fallback once a row has been
   * rewritten; and production refuses a keyless write. See
   * `providerTokenCrypto.ts`.
   *
   * **Phase A invariant — all writers in the same deployment MUST
   * agree on this key.** If some writers run keyed and others
   * keyless against the same row, the keyless writes will update the
   * plaintext column but leave the enc column stale; a subsequent
   * keyed read will then prefer the stale enc value and return an
   * outdated token. The runtime call sites (OAuth callback in
   * `routes/index.ts` and fetch sweep in `whoopFetchWorker.ts`) both
   * read the same `WHOOP_TOKEN_ENCRYPTION_KEY` env var to keep this
   * invariant. Any new writer must do the same.
   *
   * pgcrypto symmetric key. When set, the Drizzle store DUAL-WRITES
   * (plaintext column + `pgp_sym_encrypt(token, key)` ciphertext
   * column) and PREFERS the encrypted column on read. When the
   * ciphertext column is null (legacy row) OR `pgp_sym_decrypt`
   * throws (wrong key, corruption), the store falls back to the
   * plaintext column and the read still succeeds.
   *
   * **Hidden-infra contract**: unset (default) = unchanged behavior.
   * Plaintext-only writes/reads, encrypted columns stay null.
   *
   * **Rollout phase A** (this PR): dual-write + prefer-enc-on-read.
   * No backfill of legacy rows. Phase B (future) will backfill, flip
   * reads to enc-only, then drop the plaintext columns.
   */
  encryptionKey?: string | null;
  /** Optional logger for decrypt fallback / dual-write failure
   *  paths. Defaults to a no-op. */
  log?: WhoopTokenStoreLogger;
}

/**
 * Per-user storage adapter. Once a store is created it is bound to
 * a single `userId`; the manager doesn't need to know about user
 * identity, which keeps the mobile/server manager surfaces
 * identical.
 */
export interface WhoopTokenStore {
  read(): Promise<WhoopTokens | null>;
  write(t: WhoopTokens): Promise<void>;
  clear(): Promise<void>;
}

/** In-memory store. Use for tests, local dev, and as a fallback
 *  when DB is unavailable. */
export function createInMemoryWhoopTokenStore(
  seed: WhoopTokens | null = null,
): WhoopTokenStore {
  let current: WhoopTokens | null = seed;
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
 * Phase B operational helper — encrypt plaintext columns into the
 * enc columns for rows that pre-date the encryption opt-in (or for
 * any row whose enc cols are NULL for any reason). Idempotent and
 * batched: only touches rows where at least one of the enc columns
 * is NULL, processes up to `batchSize` rows per call, and returns
 * the number of rows updated.
 *
 * Run from a cron (`maybeStartWhoopTokenBackfill`) until it returns
 * 0 for a sustained window, then ops can flip reads to enc-only and
 * eventually drop the plaintext columns (Phase C, separate PR).
 *
 * Safety:
 *   - Idempotent: WHERE access_token_enc IS NULL OR refresh_token_enc
 *     IS NULL — re-running on an already-encrypted row is a no-op.
 *   - Batched via a `user_id IN (SELECT ... LIMIT batchSize)` subquery
 *     (Postgres UPDATE has no LIMIT clause). Bounds row-lock blast
 *     radius and lets the cron make incremental progress without
 *     long-running transactions.
 *   - Same-key invariant: caller must pass the same key used by the
 *     runtime store factories. Mixing keys across backfill runs
 *     would leave rows decryptable only with whichever key wrote
 *     each individual ciphertext.
 *   - Does NOT touch plaintext columns. Phase B is purely additive
 *     enc fill; Phase C will drop plaintext.
 */
export async function backfillWhoopTokenEncryption(
  db: NodePgDatabase<Record<string, unknown>>,
  encryptionKey: string,
  batchSize: number,
): Promise<number> {
  if (typeof encryptionKey !== "string" || encryptionKey.trim() === "") {
    throw new Error(
      "backfillWhoopTokenEncryption: encryptionKey must be a non-empty string",
    );
  }
  if (!Number.isFinite(batchSize) || batchSize <= 0) {
    throw new Error(
      "backfillWhoopTokenEncryption: batchSize must be a positive number",
    );
  }
  // COALESCE on each enc column so a mixed row (one side already
  // encrypted, the other NULL) doesn't get its non-NULL side
  // needlessly re-encrypted with a fresh IV. The plaintext value of
  // a non-NULL encrypted column never changes here, so reads stay
  // byte-stable.
  // The batch is chosen ONCE, in a materialized CTE, and the update then
  // joins to it. Written as `where user_id in (select ... limit N)`, the
  // planner may run the subquery as the inner side of a nested-loop semi
  // join and re-evaluate it per row; `for update skip locked` then skips
  // the row the previous evaluation locked and picks the next one, so one
  // call could encrypt far more than `batchSize` rows.
  const result = await db.execute<{ user_id: string }>(sql`
    with batch as materialized (
       select user_id from aforce_whoop_tokens
        where (access_token_enc is null and access_token <> '')
           or (refresh_token_enc is null and refresh_token <> '')
        limit ${batchSize}
        for update skip locked
    )
    update aforce_whoop_tokens as t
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
 * Operational readout — count rows by encryption status. Used by the
 * admin endpoint so ops can watch Phase B backfill progress and
 * decide when it's safe to move to Phase C (flip reads to enc-only).
 *
 *   - total: every row in the table
 *   - encrypted: both enc cols populated
 *   - plaintextOnly: both enc cols NULL (pre-Phase-A legacy rows)
 *   - halfEncrypted: exactly one enc col NULL (should be 0 in
 *     steady state; non-zero means a partial write somewhere — the
 *     backfill's COALESCE will fill the gap on next tick)
 *
 * Single SQL roundtrip via FILTER aggregates so the four counts are
 * computed from one table scan.
 */
export async function getWhoopTokenEncryptionStatus(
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
    from aforce_whoop_tokens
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
export function createDrizzleWhoopTokenStoreForUser(
  db: NodePgDatabase<Record<string, unknown>>,
  userId: string,
  opts: DrizzleWhoopTokenStoreOptions = {},
): WhoopTokenStore {
  if (!userId) {
    // Refuse to bind to an empty user id — would otherwise let one
    // caller's tokens be read/written under the empty-string key
    // and cross-contaminate users at the row level.
    throw new Error(
      "createDrizzleWhoopTokenStoreForUser: userId must be non-empty",
    );
  }

  // Strict opt-in: only non-empty string keys enable encryption.
  // Empty/whitespace-only keys are a misconfiguration that would
  // otherwise yield trivially-decryptable ciphertext; refuse.
  const encryptionKey = normalizeTokenEncryptionKey(opts.encryptionKey);
  const log = opts.log;

  return {
    async read() {
      // Ciphertext when a key is set; a row written before encryption was
      // on is read from plaintext until its next write. See
      // providerTokenCrypto.ts (stop-ship SS-03).
      return readProviderTokens(db, "aforce_whoop_tokens", userId, encryptionKey, log);
    },
    async write(t) {
      // Production never stores a token without a key. Checked before any
      // statement so a refused write leaves an existing row untouched.
      assertProviderTokenWriteAllowed("aforce_whoop_tokens", encryptionKey);
      // UPSERT — first connect writes the row; refreshes UPDATE in
      // place. `updated_at` bumps on every write for ops visibility.
      //
      // When a key is configured the token is stored as ciphertext only
      // and the plaintext columns hold an empty string (stop-ship SS-03).
      const upsert = async (): Promise<void> => {
        if (encryptionKey) {
          await writeEncryptedProviderTokens(db, "aforce_whoop_tokens", userId, t, encryptionKey);
          return;
        }

        await db
          .insert(aforceWhoopTokens)
          .values({
            userId,
            accessToken: t.accessToken,
            refreshToken: t.refreshToken,
            expiresAt: new Date(t.expiresAt),
            scope: t.scope ?? null,
          })
          .onConflictDoUpdate({
            target: aforceWhoopTokens.userId,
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
      };

      try {
        await upsert();
      } catch (err) {
        // Self-heal: a stale/unreconcilable EXISTING row must never block a
        // fresh token write. The classic case is a row left encrypted under a
        // rotated WHOOP_TOKEN_ENCRYPTION_KEY — a re-authorization would then be
        // stuck forever ("token_persist_failed") because the bad row can't be
        // reconciled. Clear the row and write clean; a fresh OAuth token has no
        // dependence on the old one. If this SECOND write also fails, it's a
        // real DB fault and rightly propagates.
        // Name and SQLSTATE only: the message of a failed write would
        // carry the tokens and the key.
        log?.warn(
          { ...describeProviderTokenError(err), userId },
          "whoopTokenStore: token write failed; clearing stale row and re-writing",
        );
        await db.delete(aforceWhoopTokens).where(eq(aforceWhoopTokens.userId, userId));
        await upsert();
      }
    },
    async clear() {
      await db
        .delete(aforceWhoopTokens)
        .where(eq(aforceWhoopTokens.userId, userId));
    },
  };
}
