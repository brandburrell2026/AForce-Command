/**
 * Shared read/write for the four provider token tables (WHOOP, Garmin,
 * Oura, Strava). Stop-ship SS-03, founder decision 2026-12-10.
 *
 * Before this module every keyed write stored the token twice: plaintext
 * and `pgp_sym_encrypt` ciphertext. Now:
 *
 *   - A keyed write stores the ciphertext and an EMPTY STRING in the
 *     plaintext columns. (They are still `NOT NULL`; dropping them is a
 *     later, founder-run schema change.) Each token refresh rewrites its
 *     row, so a live connection loses its stored plaintext on its next
 *     refresh.
 *   - A keyed read uses the ciphertext. A row written before encryption
 *     was turned on has no ciphertext and is still read from plaintext
 *     until its next write.
 *   - In production a write WITHOUT a key is refused. A missing key is a
 *     visible connection error, never a silent plaintext row.
 *
 * What is lost: once a row's plaintext is empty there is nothing to fall
 * back to. A wrong or lost key means that member reconnects the provider.
 */
import { DrizzleQueryError, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

export type ProviderTokenTable =
  | "aforce_whoop_tokens"
  | "aforce_garmin_tokens"
  | "aforce_oura_tokens"
  | "aforce_strava_tokens";

/** What the plaintext columns hold once a row is written with a key. */
export const RETIRED_PLAINTEXT = "";

export interface ProviderTokenBundle {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms. */
  expiresAt: number;
  scope?: string | null;
}

export interface ProviderTokenLogger {
  warn: (obj: Record<string, unknown>, msg?: string) => void;
}

type Db = NodePgDatabase<Record<string, unknown>>;

/** Only a non-empty, non-whitespace string is a key. */
export function normalizeTokenEncryptionKey(
  raw: string | null | undefined,
): string | null {
  return typeof raw === "string" && raw.trim() !== "" ? raw : null;
}

export class ProviderTokenEncryptionRequiredError extends Error {
  readonly code = "provider_token_encryption_required";
  constructor(readonly table: ProviderTokenTable) {
    super(
      `${table}: refusing to store provider tokens without an encryption key in production`,
    );
    this.name = "ProviderTokenEncryptionRequiredError";
  }
}

/**
 * Refuses a keyless token write in production. Call it BEFORE any
 * statement runs, so a refused write never touches an existing row.
 */
export function assertProviderTokenWriteAllowed(
  table: ProviderTokenTable,
  encryptionKey: string | null,
  nodeEnv: string | undefined = process.env["NODE_ENV"],
): void {
  if (!encryptionKey && nodeEnv === "production") {
    throw new ProviderTokenEncryptionRequiredError(table);
  }
}

/** What is safe to log about a failed token statement. */
export interface ProviderTokenErrorSummary {
  /** The error's class name, e.g. `DrizzleQueryError`. */
  errorName: string;
  /** The five-character Postgres SQLSTATE, when the driver reported one. */
  sqlState?: string;
}

const SAFE_ERROR_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const SQL_STATE = /^[0-9A-Z]{5}$/;

/**
 * The ONLY description of a failed token statement that may be logged.
 *
 * Never log the error itself, its `message`, `stack` or `cause`: the
 * query builder's message for a failed query ends with the statement and
 * its bound parameters, and for these statements the parameters are the
 * encryption key and the tokens. This returns the error's class name and
 * the Postgres SQLSTATE, both checked against a fixed shape, and nothing
 * taken from the message.
 */
export function describeProviderTokenError(err: unknown): ProviderTokenErrorSummary {
  const field = (source: unknown, key: string): unknown =>
    (typeof source === "object" && source !== null) || typeof source === "function"
      ? (source as unknown as Record<string, unknown>)[key]
      : undefined;
  // The query builder's error class leaves `name` as the default "Error",
  // so prefer the class name when `name` says nothing.
  const safe = (value: unknown): string | null =>
    typeof value === "string" && SAFE_ERROR_NAME.test(value) ? value : null;
  const name = safe(field(err, "name"));
  const className = safe(field(field(err, "constructor"), "name"));
  const summary: ProviderTokenErrorSummary = {
    errorName:
      (name !== null && name !== "Error" ? name : null) ??
      (className !== null && className !== "Object" ? className : null) ??
      name ??
      "UnknownError",
  };
  for (const source of [err, field(err, "cause")]) {
    const code = field(source, "code");
    if (typeof code === "string" && SQL_STATE.test(code)) {
      summary.sqlState = code;
      break;
    }
  }
  return summary;
}

/**
 * True when `err`, or an error in its `cause` chain, is a failed database
 * statement: its message carries the statement and its bound parameters.
 *
 * For a catch that also sees other failures (an HTTP refresh, say) and
 * wants to keep logging those as before: log
 * `describeProviderTokenError(err)` when this is true.
 */
export function isDatabaseQueryError(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 8; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    if (current instanceof DrizzleQueryError) return true;
    const shape = current as { query?: unknown; params?: unknown; cause?: unknown };
    if (typeof shape.query === "string" && Array.isArray(shape.params)) return true;
    current = shape.cause;
  }
  return false;
}

const present = (value: string | null | undefined): string | null =>
  typeof value === "string" && value !== RETIRED_PLAINTEXT ? value : null;

interface PlainRow extends Record<string, unknown> {
  access_token: string | null;
  refresh_token: string | null;
  expires_at: Date | string;
  scope: string | null;
  has_enc: boolean;
}

interface DecryptedRow extends Record<string, unknown> {
  access_token_dec: string | null;
  refresh_token_dec: string | null;
}

/**
 * Reads one member's tokens, or `null` when there is no usable token:
 * no row, a row whose ciphertext cannot be decrypted and whose plaintext
 * is already retired, or an encrypted row read with no key configured.
 */
export async function readProviderTokens(
  db: Db,
  table: ProviderTokenTable,
  userId: string,
  encryptionKey: string | null,
  log?: ProviderTokenLogger,
): Promise<ProviderTokenBundle | null> {
  const t = sql.identifier(table);
  const plainRows = await db.execute<PlainRow>(sql`
    select
      access_token,
      refresh_token,
      expires_at,
      scope,
      (access_token_enc is not null or refresh_token_enc is not null) as has_enc
    from ${t}
    where user_id = ${userId}
    limit 1
  `);
  const row = plainRows.rows[0];
  if (!row) return null;

  let accessDec: string | null = null;
  let refreshDec: string | null = null;
  if (encryptionKey && row.has_enc) {
    try {
      const decRows = await db.execute<DecryptedRow>(sql`
        select
          case when access_token_enc is not null
            then pgp_sym_decrypt(access_token_enc, ${encryptionKey})
            else null end as access_token_dec,
          case when refresh_token_enc is not null
            then pgp_sym_decrypt(refresh_token_enc, ${encryptionKey})
            else null end as refresh_token_dec
        from ${t}
        where user_id = ${userId}
        limit 1
      `);
      accessDec = decRows.rows[0]?.access_token_dec ?? null;
      refreshDec = decRows.rows[0]?.refresh_token_dec ?? null;
    } catch (err) {
      // Wrong key or corrupted ciphertext. A row written before this
      // change still holds its plaintext and keeps working; a row written
      // since has none, and the member must reconnect.
      // Name and SQLSTATE only: the message would carry the key.
      log?.warn(
        { ...describeProviderTokenError(err), userId, table },
        "providerTokenStore: pgp_sym_decrypt failed",
      );
    }
  }

  const accessToken = accessDec ?? present(row.access_token);
  const refreshToken = refreshDec ?? present(row.refresh_token);
  if (accessToken === null || refreshToken === null) {
    log?.warn(
      { userId, table, hasCiphertext: row.has_enc, keyConfigured: encryptionKey !== null },
      "providerTokenStore: stored token is not readable; treating the provider as not connected",
    );
    return null;
  }
  return {
    accessToken,
    refreshToken,
    expiresAt: new Date(row.expires_at).getTime(),
    scope: row.scope,
  };
}

/**
 * Keyed upsert: ciphertext in the enc columns, the retired marker in the
 * plaintext columns. The token value is never bound to a plaintext column.
 */
export async function writeEncryptedProviderTokens(
  db: Db,
  table: ProviderTokenTable,
  userId: string,
  tokens: ProviderTokenBundle,
  encryptionKey: string,
): Promise<void> {
  const t = sql.identifier(table);
  await db.execute(sql`
    insert into ${t}
      (user_id, access_token, refresh_token,
       access_token_enc, refresh_token_enc,
       expires_at, scope)
    values
      (${userId}, ${RETIRED_PLAINTEXT}, ${RETIRED_PLAINTEXT},
       pgp_sym_encrypt(${tokens.accessToken}, ${encryptionKey}),
       pgp_sym_encrypt(${tokens.refreshToken}, ${encryptionKey}),
       ${new Date(tokens.expiresAt)}, ${tokens.scope ?? null})
    on conflict (user_id) do update set
      access_token = excluded.access_token,
      refresh_token = excluded.refresh_token,
      access_token_enc = excluded.access_token_enc,
      refresh_token_enc = excluded.refresh_token_enc,
      expires_at = excluded.expires_at,
      scope = excluded.scope,
      updated_at = now()
  `);
}

// ── SS-03 step 2: clear plaintext left on rows that have not been
//    rewritten since keyed writes stopped storing it ──────────────────

export const PROVIDER_TOKEN_TABLES: readonly ProviderTokenTable[] = [
  "aforce_whoop_tokens",
  "aforce_garmin_tokens",
  "aforce_oura_tokens",
  "aforce_strava_tokens",
];

export interface RetirePlaintextResult {
  /** Rows looked at in this page. */
  scanned: number;
  /** Rows whose plaintext is now fully cleared. */
  cleared: number;
  /** Rows left alone because the ciphertext did not decrypt back to the
   *  stored plaintext (the two disagree). */
  skipped: number;
  /** Rows whose statements raised (wrong key, corrupt ciphertext). */
  failed: number;
  /** Pass back as `afterUserId` for the next page; `null` once the
   *  table has been walked to the end. */
  nextAfterUserId: string | null;
}

interface CandidateRow extends Record<string, unknown> {
  user_id: string;
}
interface ClearedRow extends Record<string, unknown> {
  cleared: boolean;
}

/**
 * One page of "encrypt, verify, then clear" over a provider token table.
 *
 * For each row that still holds plaintext: fill any missing ciphertext,
 * then blank a plaintext column ONLY when its ciphertext decrypts, with
 * this key, to exactly that plaintext. A wrong key raises inside
 * `pgp_sym_decrypt` (counted `failed`) and a disagreeing value is left
 * alone (counted `skipped`); neither clears anything.
 *
 * Rows are handled one at a time so a single undecryptable row cannot
 * block the rest, and pages are walked by `user_id` so such a row is not
 * re-picked ahead of the others on every call. Safe to re-run and safe
 * beside live token writes: every statement re-checks the row.
 *
 * `updated_at` is not touched — clearing is not a token change.
 */
export async function retireProviderTokenPlaintext(
  db: Db,
  table: ProviderTokenTable,
  encryptionKey: string,
  batchSize: number,
  afterUserId: string | null = null,
  log?: ProviderTokenLogger,
): Promise<RetirePlaintextResult> {
  if (normalizeTokenEncryptionKey(encryptionKey) === null) {
    throw new Error(
      "retireProviderTokenPlaintext: encryptionKey must be a non-empty string",
    );
  }
  if (!Number.isInteger(batchSize) || batchSize <= 0) {
    throw new Error(
      "retireProviderTokenPlaintext: batchSize must be a positive integer",
    );
  }
  const t = sql.identifier(table);
  const candidates = await db.execute<CandidateRow>(sql`
    select user_id from ${t}
     where (access_token <> ${RETIRED_PLAINTEXT} or refresh_token <> ${RETIRED_PLAINTEXT})
       and user_id > ${afterUserId ?? ""}
     order by user_id
     limit ${batchSize}
  `);

  let cleared = 0;
  let skipped = 0;
  let failed = 0;
  for (const { user_id: userId } of candidates.rows) {
    try {
      await db.execute(sql`
        update ${t}
           set access_token_enc = coalesce(
                 access_token_enc,
                 case when access_token <> ${RETIRED_PLAINTEXT}
                   then pgp_sym_encrypt(access_token, ${encryptionKey}) end
               ),
               refresh_token_enc = coalesce(
                 refresh_token_enc,
                 case when refresh_token <> ${RETIRED_PLAINTEXT}
                   then pgp_sym_encrypt(refresh_token, ${encryptionKey}) end
               )
         where user_id = ${userId}
           and ((access_token_enc is null and access_token <> ${RETIRED_PLAINTEXT})
             or (refresh_token_enc is null and refresh_token <> ${RETIRED_PLAINTEXT}))
      `);
      const result = await db.execute<ClearedRow>(sql`
        update ${t}
           set access_token = case
                 when access_token <> ${RETIRED_PLAINTEXT}
                  and access_token_enc is not null
                  and pgp_sym_decrypt(access_token_enc, ${encryptionKey}) = access_token
                 then ${RETIRED_PLAINTEXT} else access_token end,
               refresh_token = case
                 when refresh_token <> ${RETIRED_PLAINTEXT}
                  and refresh_token_enc is not null
                  and pgp_sym_decrypt(refresh_token_enc, ${encryptionKey}) = refresh_token
                 then ${RETIRED_PLAINTEXT} else refresh_token end
         where user_id = ${userId}
           and (access_token <> ${RETIRED_PLAINTEXT} or refresh_token <> ${RETIRED_PLAINTEXT})
        returning (access_token = ${RETIRED_PLAINTEXT} and refresh_token = ${RETIRED_PLAINTEXT}) as cleared
      `);
      const row = result.rows[0];
      // No row: a live write retired the plaintext first. Nothing to do.
      if (row?.cleared === true) cleared += 1;
      else if (row) {
        skipped += 1;
        log?.warn(
          { userId, table },
          "providerTokenStore: stored plaintext does not match its ciphertext; left in place",
        );
      }
    } catch (err) {
      failed += 1;
      // Name and SQLSTATE only: the message would carry the key.
      log?.warn(
        { ...describeProviderTokenError(err), userId, table },
        "providerTokenStore: could not verify ciphertext; plaintext left in place",
      );
    }
  }

  const last = candidates.rows[candidates.rows.length - 1];
  return {
    scanned: candidates.rows.length,
    cleared,
    skipped,
    failed,
    nextAfterUserId:
      last && candidates.rows.length === batchSize ? last.user_id : null,
  };
}

/** How many rows of a provider token table still hold plaintext. */
export async function countProviderTokenPlaintextRows(
  db: Db,
  table: ProviderTokenTable,
): Promise<number> {
  const result = await db.execute<{ n: string }>(sql`
    select count(*)::text as n from ${sql.identifier(table)}
     where access_token <> ${RETIRED_PLAINTEXT} or refresh_token <> ${RETIRED_PLAINTEXT}
  `);
  return Number(result.rows[0]?.n ?? 0);
}
