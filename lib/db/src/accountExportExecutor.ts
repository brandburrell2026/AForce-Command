/**
 * Member data export (SS-04, stage 5): reads one member's rows from every
 * table the export registry includes and returns them as one document.
 *
 * It only ever runs SELECT. The caller owns the transaction and should make
 * it read-only, so every table is read at the same moment and a mistake here
 * could not write anything.
 *
 * What is removed from every row before it is returned:
 *   - any column the entry lists in `omit`;
 *   - any column whose name matches `SECRET_COLUMN`, listed or not;
 *   - any other member's id, replaced with the words "another member".
 * The same three rules are applied inside JSON columns, at any depth.
 *
 * A row matched only by the account email is left out when another account
 * holds the same email, and the file says so: it may be the other account's.
 *
 * A table the registry leaves out is named in `leftOut` with its reason. A
 * table that is not present in this database is named in `notInDatabase`.
 * A table cut short by the row limit is marked `truncated`. Nothing is
 * dropped in silence.
 */
import { sql, type SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { readExclusiveAccountEmail } from "./accountDeletionExecutor";
import { MEMBER_ID_COLUMN } from "./accountDeletionRegistry";
import {
  ACCOUNT_EXPORT_REGISTRY,
  LEFT_OUT_TEXT,
  OTHER_MEMBER,
  SECRET_COLUMN,
  isExported,
  type ExportKey,
  type ExportTableEntry,
} from "./accountExportRegistry";

export const ACCOUNT_EXPORT_FORMAT = "aforce-member-data";
export const ACCOUNT_EXPORT_VERSION = 1;

/** Most rows read from one table. A table with more is marked `truncated`. */
export const ACCOUNT_EXPORT_MAX_ROWS_PER_TABLE = 50_000;

const ACCOUNT_TABLE = "aforce_users";

export interface AccountExportDocument {
  readonly format: typeof ACCOUNT_EXPORT_FORMAT;
  readonly version: typeof ACCOUNT_EXPORT_VERSION;
  readonly generatedAt: string;
  /** Plain-language notes on what this file is and is not. */
  readonly about: readonly string[];
  /** What is in `data`, in order. */
  readonly contents: ReadonlyArray<{
    readonly section: string;
    readonly label: string;
    readonly rows: number;
    readonly truncated?: true;
  }>;
  /** What AFORCE holds and did not put in this file, and why. */
  readonly leftOut: ReadonlyArray<{ readonly label: string; readonly reason: string }>;
  /** Sections this server has no table for. Operational, not member data. */
  readonly notInDatabase: readonly string[];
  readonly data: Readonly<Record<string, ReadonlyArray<Record<string, unknown>>>>;
}

export interface AccountExportOptions {
  readonly now?: () => Date;
  readonly maxRowsPerTable?: number;
}

type Rows = { rows?: Array<Record<string, unknown>> };

const ABOUT: readonly string[] = [
  "This file holds the information AFORCE keeps about you on its servers.",
  "Information kept only on your phone is not in this file.",
  "Other members' identities are replaced with the words \"another member\".",
  "Card details are held by the payment provider, not by AFORCE, and are not in this file.",
];

function condition(key: ExportKey, userId: string, email: string | null): SQL | null {
  const column = sql.identifier(key.column);
  const match = key.match ?? "member_id";
  if (match === "email") return email ? sql`lower(${column}) = lower(${email})` : null;
  if (match === "indirect") {
    const via = key.via;
    if (!via) throw new Error(`account export: ${key.column} has no parent`);
    return sql`${column} in (select ${sql.identifier(via.joinColumn)} from ${sql.identifier(
      via.table,
    )} where ${sql.identifier(via.memberColumn)} = ${userId})`;
  }
  // `derived` keys need a server secret and are never exported.
  if (match === "derived") return null;
  return sql`${column} = ${userId}`;
}

/** What the file says when email-matched rows were left out. Member-facing. */
export const SHARED_EMAIL_LEFT_OUT = {
  label: "Records matched by your email address",
  reason:
    "Another account uses the same email address, so these could not be matched to you alone. " +
    "They are not included.",
} as const;

/** The shape of a sign-in account id. */
const ACCOUNT_ID_VALUE = /^user_[0-9A-Za-z]{16,}$/;

/** `accessToken` and `access_token` are the same name. */
const snake = (key: string): string => key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

/**
 * A value as the member receives it. JSON columns are open-ended, so the
 * column rules are applied to every key and value inside them too: a key
 * that names a secret is dropped, and another account's id is unnamed
 * whether it sits under a member-id key or anywhere else as a whole value.
 */
function cleanValue(value: unknown, key: string, userId: string, depth = 0): unknown {
  if (typeof value === "string") {
    const isOther = value !== userId && (MEMBER_ID_COLUMN.test(key) || ACCOUNT_ID_VALUE.test(value));
    return isOther ? OTHER_MEMBER : value;
  }
  if (value === null || typeof value !== "object" || depth > 32) return value;
  if (Array.isArray(value)) return value.map((item) => cleanValue(item, key, userId, depth + 1));
  // Dates, byte arrays and the like are values, not containers.
  if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const name = snake(k);
    if (SECRET_COLUMN.test(name)) continue;
    out[k] = cleanValue(v, name, userId, depth + 1);
  }
  return out;
}

/** The row as the member receives it: secrets gone, other members unnamed. */
function clean(row: Record<string, unknown>, omit: ReadonlySet<string>, userId: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [column, value] of Object.entries(row)) {
    if (omit.has(column) || SECRET_COLUMN.test(column)) continue;
    out[column] = cleanValue(value, column, userId);
  }
  return out;
}

/**
 * Reads one member's export. Read-only. Call inside a read-only transaction.
 */
export async function buildAccountExport(
  dbx: Pick<NodePgDatabase<Record<string, unknown>>, "execute">,
  userId: string,
  registry: Readonly<Record<string, ExportTableEntry>> = ACCOUNT_EXPORT_REGISTRY,
  options: AccountExportOptions = {},
): Promise<AccountExportDocument> {
  if (typeof userId !== "string" || userId.trim() === "") {
    // An empty id must never reach a WHERE clause.
    throw new Error("account export: a member id is required");
  }
  const limit = options.maxRowsPerTable ?? ACCOUNT_EXPORT_MAX_ROWS_PER_TABLE;

  const existing = (await dbx.execute(
    sql`select tablename from pg_tables where schemaname = 'public'`,
  )) as Rows;
  const present = new Set((existing.rows ?? []).map((r) => String(r["tablename"])));

  const entries = Object.entries(registry);
  let email: string | null = null;
  let emailShared = false;
  const needsEmail = entries.some(([, e]) => isExported(e) && e.keys.some((k) => k.match === "email"));
  if (needsEmail && present.has(ACCOUNT_TABLE)) {
    ({ email, shared: emailShared } = await readExclusiveAccountEmail(dbx, userId));
  }

  const contents: Array<AccountExportDocument["contents"][number]> = [];
  const leftOut: Array<AccountExportDocument["leftOut"][number]> = [];
  if (emailShared) leftOut.push({ ...SHARED_EMAIL_LEFT_OUT });
  const notInDatabase: string[] = [];
  const data: Record<string, Array<Record<string, unknown>>> = {};

  for (const [table, entry] of entries) {
    if (!isExported(entry)) {
      // Tables with nothing about any member are not listed: there is nothing to say.
      if (entry.leftOut !== "no_member_data") leftOut.push({ label: entry.label, reason: LEFT_OUT_TEXT[entry.leftOut] });
      continue;
    }
    if (!present.has(table) || entry.keys.some((k) => k.via && !present.has(k.via.table))) {
      notInDatabase.push(table);
      continue;
    }
    const conditions = entry.keys
      .map((k) => condition(k, userId, email))
      .filter((c): c is SQL => c !== null);
    let rows: Array<Record<string, unknown>> = [];
    if (conditions.length > 0) {
      const result = (await dbx.execute(
        sql`select * from ${sql.identifier(table)} where ${sql.join(conditions, sql` or `)} limit ${limit + 1}`,
      )) as Rows;
      rows = result.rows ?? [];
    }
    const truncated = rows.length > limit;
    const omit = new Set(entry.omit ?? []);
    data[table] = rows.slice(0, limit).map((row) => clean(row, omit, userId));
    contents.push({ section: table, label: entry.label, rows: data[table].length, ...(truncated ? { truncated: true as const } : {}) });
  }

  return {
    format: ACCOUNT_EXPORT_FORMAT,
    version: ACCOUNT_EXPORT_VERSION,
    generatedAt: (options.now?.() ?? new Date()).toISOString(),
    about: ABOUT,
    contents,
    leftOut,
    notInDatabase: notInDatabase.sort(),
    data,
  };
}
