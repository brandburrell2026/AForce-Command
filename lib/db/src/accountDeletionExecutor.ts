/**
 * Full account deletion (SS-04, stage 2): turns the registry into ordered
 * statements and runs them on the handle it is given.
 *
 * The caller owns the transaction. Run this inside `db.transaction` so a
 * failure on any table leaves the account untouched; the function itself
 * never commits, and never touches the sign-in provider or billing (stage 3).
 *
 * Order matters, and is fixed by `buildAccountDeletionPlan`:
 *   1. indirect keys   (their parent rows must still exist to be matched)
 *   2. email keys      (counted and held, never deleted; the account email is
 *                       read before `aforce_users` goes)
 *   3. every other table
 *   4. `aforce_users`  (the account row, last)
 *
 * An email is not proof of ownership (Beta Sprint 004). The address on the
 * account row may be stale, the mailbox may have passed to someone else, or
 * another account may have held it before. A row that can be tied to this
 * member only by an email address is therefore never deleted here: it is
 * counted, left exactly as it was, and reported in `heldForReview` and
 * `unresolvedTables` for a person to resolve.
 *
 * Retained keys produce no statement. A table that is not present in the
 * database is skipped and reported, never treated as success by silence:
 * some tables ship by separate migration and may not exist everywhere.
 */

import { sql, type SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import {
  ACCOUNT_DELETION_REGISTRY,
  type DeletionKey,
  type DeletionTableEntry,
} from "./accountDeletionRegistry";

export const ACCOUNT_TABLE = "aforce_users";

export interface DeletionStep {
  readonly table: string;
  readonly column: string;
  readonly kind: "purge" | "anonymise";
  readonly match: "member_id" | "email" | "indirect" | "derived";
  readonly via?: DeletionKey["via"];
  readonly derivedFrom?: string;
}

/** The ordered statements full deletion runs. Pure; no database. */
export function buildAccountDeletionPlan(
  registry: Readonly<Record<string, DeletionTableEntry>> = ACCOUNT_DELETION_REGISTRY,
): DeletionStep[] {
  const steps: DeletionStep[] = [];
  for (const [table, entry] of Object.entries(registry)) {
    for (const key of entry.keys) {
      if (key.action === "retain") continue;
      steps.push({
        table,
        column: key.column,
        kind: key.action,
        match: key.match ?? "member_id",
        via: key.via,
        derivedFrom: key.derivedFrom,
      });
    }
  }
  const rank = (s: DeletionStep): number =>
    s.match === "indirect" ? 0 : s.match === "email" ? 1 : s.table === ACCOUNT_TABLE ? 3 : 2;
  // Stable sort: registry order is kept within each rank.
  return steps
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i)
    .map(({ s }) => s);
}

function statementFor(
  step: DeletionStep,
  userId: string,
  derived: readonly string[] | null = null,
): SQL | null {
  const table = sql.identifier(step.table);
  const column = sql.identifier(step.column);
  let where: SQL;
  if (step.match === "email") {
    // Never a delete or an update. See `countEmailOnlyRows`.
    return null;
  } else if (step.match === "derived") {
    // Nothing supplied, or nothing to match: no statement. An empty IN list
    // must never be built, and the member id itself is never the match.
    if (!derived || derived.length === 0) return null;
    where = sql`${column} in (${sql.join(
      derived.map((v) => sql`${v}`),
      sql`, `,
    )})`;
  } else if (step.match === "indirect") {
    const via = step.via;
    if (!via) throw new Error(`account deletion: ${step.table}.${step.column} has no parent`);
    where = sql`${column} in (select ${sql.identifier(via.joinColumn)} from ${sql.identifier(
      via.table,
    )} where ${sql.identifier(via.memberColumn)} = ${userId})`;
  } else {
    where = sql`${column} = ${userId}`;
  }
  return step.kind === "purge"
    ? sql`delete from ${table} where ${where}`
    : sql`update ${table} set ${column} = null where ${where}`;
}

/**
 * The account email, for counting `email`-keyed rows held for review, and
 * whether it is this member's alone. An exclusive email is still not proof
 * of ownership: no caller may delete or export on it.
 *
 * `aforce_users.email` is not unique. It is written once, from the verified
 * sign-in email, and never updated, so a member who later changes their
 * sign-in email leaves the old address on their row while another account
 * can verify and store the same address. An email match would then select
 * the OTHER account's rows. When any other account row holds the same email
 * (compared without case), `shared` is true and `email` is null: the caller
 * must not even look rows up by it, and must say that it did not.
 */
export async function readExclusiveAccountEmail(
  dbx: Pick<NodePgDatabase<Record<string, unknown>>, "execute">,
  userId: string,
): Promise<{ email: string | null; shared: boolean }> {
  const account = sql.identifier(ACCOUNT_TABLE);
  const found = (await dbx.execute(sql`select email from ${account} where id = ${userId}`)) as Rows;
  const value = found.rows?.[0]?.["email"];
  const email = typeof value === "string" && value.trim() !== "" ? value : null;
  if (email === null) return { email: null, shared: false };
  const others = (await dbx.execute(
    sql`select 1 as other from ${account} where lower(email) = lower(${email}) and id <> ${userId} limit 1`,
  )) as Rows;
  return (others.rows?.length ?? 0) > 0 ? { email: null, shared: true } : { email, shared: false };
}

/**
 * How many rows of an email-keyed table carry this account's email. A SELECT
 * only: the rows are evidence for a reviewer, not a deletion target.
 */
async function countEmailOnlyRows(
  dbx: Pick<NodePgDatabase<Record<string, unknown>>, "execute">,
  step: DeletionStep,
  email: string,
): Promise<number> {
  const found = (await dbx.execute(
    sql`select count(*)::int as n from ${sql.identifier(step.table)} where lower(${sql.identifier(
      step.column,
    )}) = lower(${email})`,
  )) as Rows;
  return Number(found.rows?.[0]?.["n"] ?? 0);
}

export interface AccountDeletionResult {
  /** Rows deleted, per table. Tables with nothing to delete are omitted. */
  readonly purged: Readonly<Record<string, number>>;
  /** Rows whose member id was cleared, per table. */
  readonly anonymised: Readonly<Record<string, number>>;
  /** Registry tables that do not exist in this database. */
  readonly skippedTables: readonly string[];
  /**
   * Tables whose rows could not be matched to this member alone, so nothing
   * was deleted from them: a caller-supplied value that was not supplied, or
   * rows tied to the account by an email address only. Never empty by
   * silence: the table is named here and the rows wait for a person to
   * resolve them.
   */
  readonly unresolvedTables: readonly string[];
  /**
   * Rows left in place because only an email address ties them to this
   * account, per table. Counts only: no address is returned. A table is
   * absent when it holds no such row. When another account holds the same
   * address the rows are not counted at all and the table appears in
   * `unresolvedTables` alone.
   */
  readonly heldForReview: Readonly<Record<string, number>>;
  /** False when no account row existed (already deleted, or never created). */
  readonly accountRowDeleted: boolean;
}

export interface AccountDeletionOptions {
  /**
   * Values for `derived` keys, by the name the registry gives them. Pass an
   * empty list when the member provably has none (for example, the secret
   * that produces them was never configured). Omit a name only by mistake:
   * the table is then reported in `unresolvedTables`.
   */
  readonly derived?: Readonly<Record<string, readonly string[]>>;
}

/** node-postgres reports `rowCount`; PGlite reports `affectedRows`. */
type Rows = {
  rows?: Array<Record<string, unknown>>;
  rowCount?: number | null;
  affectedRows?: number | null;
};

/**
 * Runs the plan for one member. Idempotent: a second run finds nothing and
 * returns empty counts. Call inside a transaction.
 */
export async function executeAccountDeletion(
  dbx: Pick<NodePgDatabase<Record<string, unknown>>, "execute">,
  userId: string,
  registry: Readonly<Record<string, DeletionTableEntry>> = ACCOUNT_DELETION_REGISTRY,
  options: AccountDeletionOptions = {},
): Promise<AccountDeletionResult> {
  if (typeof userId !== "string" || userId.trim() === "") {
    // An empty id must never reach a WHERE clause.
    throw new Error("account deletion: a member id is required");
  }

  const existing = (await dbx.execute(
    sql`select tablename from pg_tables where schemaname = 'public'`,
  )) as Rows;
  const present = new Set((existing.rows ?? []).map((r) => String(r["tablename"])));

  const plan = buildAccountDeletionPlan(registry);

  let email: string | null = null;
  let emailShared = false;
  if (present.has(ACCOUNT_TABLE) && plan.some((s) => s.match === "email")) {
    ({ email, shared: emailShared } = await readExclusiveAccountEmail(dbx, userId));
  }

  const purged: Record<string, number> = {};
  const anonymised: Record<string, number> = {};
  const skipped = new Set<string>();
  const unresolved = new Set<string>();
  const held: Record<string, number> = {};

  for (const step of plan) {
    if (!present.has(step.table) || (step.via && !present.has(step.via.table))) {
      skipped.add(step.table);
      continue;
    }
    if (step.match === "email") {
      if (emailShared) {
        // Another account holds the same email: these rows may be theirs.
        unresolved.add(step.table);
      } else if (email) {
        // An email alone proves nothing about whose row this is. Count, hold.
        const rows = await countEmailOnlyRows(dbx, step, email);
        if (rows > 0) {
          held[step.table] = (held[step.table] ?? 0) + rows;
          unresolved.add(step.table);
        }
      }
      continue;
    }
    let derived: readonly string[] | null = null;
    if (step.match === "derived") {
      const supplied = step.derivedFrom ? options.derived?.[step.derivedFrom] : undefined;
      if (!supplied) {
        unresolved.add(step.table);
        continue;
      }
      derived = supplied.filter((v) => typeof v === "string" && v !== "");
    }
    const statement = statementFor(step, userId, derived);
    if (!statement) continue;
    const result = (await dbx.execute(statement)) as Rows;
    const count = result.rowCount ?? result.affectedRows ?? 0;
    if (count === 0) continue;
    const bucket = step.kind === "purge" ? purged : anonymised;
    bucket[step.table] = (bucket[step.table] ?? 0) + count;
  }

  return {
    purged,
    anonymised,
    skippedTables: [...skipped].sort(),
    unresolvedTables: [...unresolved].sort(),
    heldForReview: held,
    accountRowDeleted: (purged[ACCOUNT_TABLE] ?? 0) > 0,
  };
}
