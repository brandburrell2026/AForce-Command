/**
 * AI usage ledger — the only code that reads or writes `aforce_ai_usage`.
 *
 * `record` is idempotent on `request_id`: a replayed call inserts nothing and
 * says so. It takes a ready-made pseudonym — this package never sees a member
 * id and never holds the secret that produces one.
 */
import { and, eq, gte, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { aforceAiUsage, type AiUsageStatus } from "./schema/aiUsage";

export interface AiUsageRecord {
  requestId: string;
  memberRef: string;
  provider: string;
  model: string;
  feature: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  /** null = the model has no known price. */
  estimatedCostMicroUsd: number | null;
  priceVersion: string | null;
  status: AiUsageStatus;
  errorCode: string | null;
}

export interface AiUsageTotals {
  calls: number;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  /** Sum of the rows that HAVE an estimate. */
  estimatedCostMicroUsd: number;
  /** Rows with no estimate — so a total is never mistaken for complete. */
  unpricedCalls: number;
}

export interface AiUsageRepo {
  /** Returns true when a row was written, false when `requestId` already existed. */
  record(row: AiUsageRecord): Promise<boolean>;
  /** Totals for one pseudonym in [from, to). */
  totalsForMember(memberRef: string, from: Date, to: Date): Promise<AiUsageTotals>;
  /** Totals across everyone in [from, to). */
  totalsForAll(from: Date, to: Date): Promise<AiUsageTotals>;
  /** Removes every row for one pseudonym. Returns the number removed. */
  purgeMember(memberRef: string): Promise<number>;
}

type Db = NodePgDatabase<Record<string, unknown>>;

const totalsSelection = {
  calls: sql<number>`count(*)::int`,
  inputTokens: sql<number>`coalesce(sum(${aforceAiUsage.inputTokens}), 0)::int`,
  cachedInputTokens: sql<number>`coalesce(sum(${aforceAiUsage.cachedInputTokens}), 0)::int`,
  outputTokens: sql<number>`coalesce(sum(${aforceAiUsage.outputTokens}), 0)::int`,
  // bigint sums arrive as strings; these totals stay far inside the safe range.
  estimatedCostMicroUsd: sql<string>`coalesce(sum(${aforceAiUsage.estimatedCostMicroUsd}), 0)::text`,
  unpricedCalls: sql<number>`(count(*) filter (where ${aforceAiUsage.estimatedCostMicroUsd} is null))::int`,
};

function toTotals(row: {
  calls: number;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  estimatedCostMicroUsd: string;
  unpricedCalls: number;
} | undefined): AiUsageTotals {
  return {
    calls: row?.calls ?? 0,
    inputTokens: row?.inputTokens ?? 0,
    cachedInputTokens: row?.cachedInputTokens ?? 0,
    outputTokens: row?.outputTokens ?? 0,
    estimatedCostMicroUsd: Number(row?.estimatedCostMicroUsd ?? 0),
    unpricedCalls: row?.unpricedCalls ?? 0,
  };
}

export function createAiUsageRepo(db: Db): AiUsageRepo {
  return {
    async record(row) {
      const inserted = await db
        .insert(aforceAiUsage)
        .values(row)
        .onConflictDoNothing({ target: aforceAiUsage.requestId })
        .returning({ requestId: aforceAiUsage.requestId });
      return inserted.length === 1;
    },

    async totalsForMember(memberRef, from, to) {
      const [row] = await db
        .select(totalsSelection)
        .from(aforceAiUsage)
        .where(
          and(
            eq(aforceAiUsage.memberRef, memberRef),
            gte(aforceAiUsage.createdAt, from),
            lt(aforceAiUsage.createdAt, to),
          ),
        );
      return toTotals(row);
    },

    async totalsForAll(from, to) {
      const [row] = await db
        .select(totalsSelection)
        .from(aforceAiUsage)
        .where(and(gte(aforceAiUsage.createdAt, from), lt(aforceAiUsage.createdAt, to)));
      return toTotals(row);
    },

    async purgeMember(memberRef) {
      const removed = await db
        .delete(aforceAiUsage)
        .where(eq(aforceAiUsage.memberRef, memberRef))
        .returning({ requestId: aforceAiUsage.requestId });
      return removed.length;
    },
  };
}
