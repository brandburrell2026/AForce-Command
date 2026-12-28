/**
 * Pre-migration readiness check for the wearable token tables (SS-03, Beta
 * Sprint 005).
 *
 * Deploying the "plaintext closed" token code (Sprint 004) disconnects every
 * member whose token row has no usable ciphertext. Before that deploy a
 * person has to know, per provider: is a key set, how many rows still hold
 * plaintext, how many have no ciphertext, and does the ciphertext decrypt
 * with the key that is set. This module answers from a SUMMARY: counts and
 * booleans only.
 *
 * Two parts:
 *   - `summarizeProviderTokenRows` reads one table and returns counts. It
 *     never selects a token, a ciphertext or a member id into the result,
 *     and the key is used only inside the database's decrypt call.
 *   - `assessProviderTokenMigrationReadiness` is pure. It takes a summary and
 *     lists what blocks the migration.
 *
 * It never approves anything. `deployAllowed` is the literal `false`: the
 * best answer is "ready for founder review". A summary marked `synthetic`
 * (every summary this repository's tests build) is always blocked, whatever
 * its numbers: it says nothing about any real database.
 *
 * Nothing here is called by the server. Nothing here writes.
 */
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import {
  PROVIDER_TOKEN_TABLES,
  RETIRED_PLAINTEXT,
  normalizeTokenEncryptionKey,
  type ProviderTokenTable,
} from "./providerTokenCrypto";

type Db = NodePgDatabase<Record<string, unknown>>;

/** Counts for one provider token table. No token, key or member id. */
export interface ProviderTokenRowSummary {
  readonly table: ProviderTokenTable;
  /** Whether an encryption key is configured for this provider. Never the key. */
  readonly keyConfigured: boolean;
  readonly totalRows: number;
  /** Rows with a non-empty value in either plaintext column. */
  readonly plaintextRows: number;
  /** Rows missing ciphertext for either token: "not connected" after the deploy. */
  readonly missingCiphertextRows: number;
  /** Rows whose ciphertext was tried against the key. `null`: not tried. */
  readonly decryptCheckedRows: number | null;
  /** Of those, rows that did not decrypt. `null`: not tried. */
  readonly decryptFailedRows: number | null;
}

export interface ProviderTokenMigrationSummary {
  /**
   * Where the numbers came from. `synthetic`: made up for a test or a
   * rehearsal. `database`: read from the database the migration targets.
   */
  readonly source: "synthetic" | "database";
  /** ISO time the counts were read. Required for `database`. */
  readonly capturedAt?: string;
  readonly providers: readonly ProviderTokenRowSummary[];
}

export type ProviderTokenMigrationBlockerCode =
  | "invalid_summary"
  | "synthetic_summary"
  | "summary_time_missing"
  | "summary_stale"
  | "provider_missing"
  | "key_not_configured"
  | "plaintext_rows_remain"
  | "rows_without_ciphertext"
  | "decrypt_not_checked"
  | "decrypt_failed";

export interface ProviderTokenMigrationBlocker {
  readonly code: ProviderTokenMigrationBlockerCode;
  readonly table?: ProviderTokenTable;
  /** Plain words, counts only. */
  readonly detail: string;
}

export interface ProviderTokenMigrationReadiness {
  /** `blocked` while any blocker stands. Never "approved". */
  readonly status: "blocked" | "ready_for_founder_review";
  /** This check authorises nothing. A founder does, in writing. */
  readonly deployAllowed: false;
  readonly blockers: readonly ProviderTokenMigrationBlocker[];
}

export interface ProviderTokenMigrationReadinessOptions {
  readonly now?: () => Date;
  /** Oldest a `database` summary may be. Default 24 hours. */
  readonly maxAgeMs?: number;
}

export const PROVIDER_TOKEN_SUMMARY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const SUMMARY_KEYS = new Set(["source", "capturedAt", "providers"]);
const PROVIDER_KEYS = new Set([
  "table",
  "keyConfigured",
  "totalRows",
  "plaintextRows",
  "missingCiphertextRows",
  "decryptCheckedRows",
  "decryptFailedRows",
]);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

const blocked = (blockers: ProviderTokenMigrationBlocker[]): ProviderTokenMigrationReadiness => ({
  status: "blocked",
  deployAllowed: false,
  blockers,
});

/**
 * The shape check. A summary carries counts, booleans, table names and one
 * timestamp, and nothing else: an unknown field is refused rather than
 * ignored, so a summary can never be a carrier for a token or a key.
 */
function shapeProblems(summary: unknown): string[] {
  if (!isPlainObject(summary)) return ["the summary is not an object"];
  const problems: string[] = [];
  for (const key of Object.keys(summary)) {
    if (!SUMMARY_KEYS.has(key)) problems.push("the summary has a field this check does not know");
  }
  if (summary["source"] !== "synthetic" && summary["source"] !== "database") {
    problems.push("source must be 'synthetic' or 'database'");
  }
  if (summary["capturedAt"] !== undefined && typeof summary["capturedAt"] !== "string") {
    problems.push("capturedAt must be a string");
  }
  const providers = summary["providers"];
  if (!Array.isArray(providers)) return [...problems, "providers must be a list"];
  const seen = new Set<string>();
  providers.forEach((entry, index) => {
    const at = `providers[${index}]`;
    if (!isPlainObject(entry)) {
      problems.push(`${at} is not an object`);
      return;
    }
    for (const key of Object.keys(entry)) {
      if (!PROVIDER_KEYS.has(key)) problems.push(`${at} has a field this check does not know`);
    }
    const table = entry["table"];
    if (typeof table !== "string" || !(PROVIDER_TOKEN_TABLES as readonly string[]).includes(table)) {
      problems.push(`${at}.table is not a provider token table`);
      return;
    }
    if (seen.has(table)) problems.push(`${table} is listed more than once`);
    seen.add(table);
    if (typeof entry["keyConfigured"] !== "boolean") problems.push(`${table}: keyConfigured must be true or false`);
    for (const field of ["totalRows", "plaintextRows", "missingCiphertextRows"] as const) {
      if (!isCount(entry[field])) problems.push(`${table}: ${field} must be a whole number, zero or more`);
    }
    for (const field of ["decryptCheckedRows", "decryptFailedRows"] as const) {
      if (entry[field] !== null && !isCount(entry[field])) {
        problems.push(`${table}: ${field} must be a whole number, zero or more, or null`);
      }
    }
    const total = entry["totalRows"];
    if (isCount(total)) {
      for (const field of ["plaintextRows", "missingCiphertextRows", "decryptCheckedRows"] as const) {
        const value = entry[field];
        if (isCount(value) && value > total) problems.push(`${table}: ${field} is more than totalRows`);
      }
    }
    const checked = entry["decryptCheckedRows"];
    const failed = entry["decryptFailedRows"];
    if ((checked === null) !== (failed === null)) {
      problems.push(`${table}: decryptCheckedRows and decryptFailedRows must both be set or both be null`);
    }
    if (isCount(checked) && isCount(failed) && failed > checked) {
      problems.push(`${table}: decryptFailedRows is more than decryptCheckedRows`);
    }
  });
  return problems;
}

/**
 * What blocks the wearable token migration, given a summary. Pure.
 *
 * `ready_for_founder_review` needs ALL of, for all four providers:
 *   - a summary read from the database, with a time, no older than the limit;
 *   - a key configured;
 *   - no row holding plaintext (the clearing pass has finished);
 *   - no row without ciphertext;
 *   - every row's ciphertext tried against the key, and none failing.
 * Anything missing, malformed or unknown is a blocker. The check fails
 * closed: it cannot be made to say more than "ready for founder review".
 */
export function assessProviderTokenMigrationReadiness(
  summary: unknown,
  options: ProviderTokenMigrationReadinessOptions = {},
): ProviderTokenMigrationReadiness {
  const problems = shapeProblems(summary);
  if (problems.length > 0) {
    return blocked(problems.map((detail) => ({ code: "invalid_summary" as const, detail })));
  }
  const valid = summary as ProviderTokenMigrationSummary;
  const blockers: ProviderTokenMigrationBlocker[] = [];

  if (valid.source === "synthetic") {
    blockers.push({
      code: "synthetic_summary",
      detail: "The summary is synthetic. It says nothing about any real database.",
    });
  } else {
    const captured = valid.capturedAt === undefined ? Number.NaN : Date.parse(valid.capturedAt);
    if (Number.isNaN(captured)) {
      blockers.push({ code: "summary_time_missing", detail: "The summary does not say when the counts were read." });
    } else {
      const age = (options.now?.() ?? new Date()).getTime() - captured;
      const limit = options.maxAgeMs ?? PROVIDER_TOKEN_SUMMARY_MAX_AGE_MS;
      // A time in the future is as untrustworthy as an old one.
      if (!(age >= 0 && age <= limit)) {
        blockers.push({ code: "summary_stale", detail: "The counts are too old, or dated in the future. Read them again." });
      }
    }
  }

  for (const table of PROVIDER_TOKEN_TABLES) {
    const row = valid.providers.find((p) => p.table === table);
    if (!row) {
      blockers.push({ code: "provider_missing", table, detail: `${table}: no counts supplied.` });
      continue;
    }
    if (!row.keyConfigured) {
      blockers.push({ code: "key_not_configured", table, detail: `${table}: no encryption key is configured.` });
    }
    if (row.plaintextRows > 0) {
      blockers.push({
        code: "plaintext_rows_remain",
        table,
        detail: `${table}: ${row.plaintextRows} row(s) still hold a plaintext token.`,
      });
    }
    if (row.missingCiphertextRows > 0) {
      blockers.push({
        code: "rows_without_ciphertext",
        table,
        detail: `${table}: ${row.missingCiphertextRows} row(s) have no ciphertext and would be disconnected.`,
      });
    }
    const withCiphertext = row.totalRows - row.missingCiphertextRows;
    if (row.decryptCheckedRows === null || row.decryptFailedRows === null || row.decryptCheckedRows < withCiphertext) {
      blockers.push({
        code: "decrypt_not_checked",
        table,
        detail: `${table}: not every row's ciphertext was tried against the configured key.`,
      });
    } else if (row.decryptFailedRows > 0) {
      blockers.push({
        code: "decrypt_failed",
        table,
        detail: `${table}: ${row.decryptFailedRows} row(s) do not decrypt with the configured key and would be disconnected.`,
      });
    }
  }

  return blockers.length > 0
    ? blocked(blockers)
    : { status: "ready_for_founder_review", deployAllowed: false, blockers: [] };
}

interface CountsRow extends Record<string, unknown> {
  total: string;
  plaintext: string;
  missing: string;
}
interface CandidateRow extends Record<string, unknown> {
  user_id: string;
}
interface DecryptRow extends Record<string, unknown> {
  ok: boolean | null;
}

/**
 * Counts for one provider token table. SELECT only.
 *
 * With a key, every row that has both ciphertexts is tried against it, one
 * row per statement so a row that raises (wrong key, corrupt data) is
 * counted and does not stop the walk. The decrypted value never leaves the
 * database: the statement returns only whether it was non-empty. No error
 * is logged or returned, because its message would carry the key.
 *
 * Without a key the decrypt counts are `null` ("not tried"), which the
 * readiness check treats as a blocker.
 */
export async function summarizeProviderTokenRows(
  db: Db,
  table: ProviderTokenTable,
  encryptionKey: string | null,
  pageSize = 500,
): Promise<ProviderTokenRowSummary> {
  if (!Number.isInteger(pageSize) || pageSize <= 0) {
    throw new Error("summarizeProviderTokenRows: pageSize must be a positive integer");
  }
  const t = sql.identifier(table);
  const key = normalizeTokenEncryptionKey(encryptionKey);
  const counts = await db.execute<CountsRow>(sql`
    select
      count(*)::text as total,
      count(*) filter (
        where access_token <> ${RETIRED_PLAINTEXT} or refresh_token <> ${RETIRED_PLAINTEXT}
      )::text as plaintext,
      count(*) filter (
        where access_token_enc is null or refresh_token_enc is null
      )::text as missing
    from ${t}
  `);
  const row = counts.rows[0];
  const base = {
    table,
    keyConfigured: key !== null,
    totalRows: Number(row?.total ?? 0),
    plaintextRows: Number(row?.plaintext ?? 0),
    missingCiphertextRows: Number(row?.missing ?? 0),
  };
  if (key === null) return { ...base, decryptCheckedRows: null, decryptFailedRows: null };

  let checked = 0;
  let failed = 0;
  let after = "";
  for (;;) {
    const page = await db.execute<CandidateRow>(sql`
      select user_id from ${t}
       where access_token_enc is not null and refresh_token_enc is not null
         and user_id > ${after}
       order by user_id
       limit ${pageSize}
    `);
    for (const { user_id: userId } of page.rows) {
      checked += 1;
      try {
        const result = await db.execute<DecryptRow>(sql`
          select (
            coalesce(pgp_sym_decrypt(access_token_enc, ${key}), '') <> ''
            and coalesce(pgp_sym_decrypt(refresh_token_enc, ${key}), '') <> ''
          ) as ok
          from ${t}
          where user_id = ${userId}
        `);
        // No row: deleted since the page was read. Not a failure.
        if (result.rows[0] && result.rows[0].ok !== true) failed += 1;
      } catch {
        // Wrong key or corrupt ciphertext. Counted, never described.
        failed += 1;
      }
    }
    const last = page.rows[page.rows.length - 1];
    if (!last || page.rows.length < pageSize) break;
    after = last.user_id;
  }
  return { ...base, decryptCheckedRows: checked, decryptFailedRows: failed };
}
