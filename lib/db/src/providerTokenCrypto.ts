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
import { sql } from "drizzle-orm";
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
      log?.warn(
        { err: err instanceof Error ? err.message : String(err), userId, table },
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
