/**
 * The two questions every Circle code path may ask about blocks (SS-08):
 * are the safety tables installed, and has either of these two members
 * blocked the other. Kept apart from `circleSafety` so that connecting
 * (`circleMembership`) can ask without importing the block and report writes.
 */
import { and, eq, or, sql } from "drizzle-orm";
import { db, aforceCircleBlocks as blocks } from "@workspace/db";

type Reader = Pick<typeof db, "execute" | "select">;

/** Safe before the additive migration is installed: answers false, never throws. */
export async function circleSafetyTablesExist(tx: Pick<typeof db, "execute">) {
  const result = await tx.execute(
    sql`select to_regclass('public.aforce_circle_blocks') is not null
          and to_regclass('public.aforce_circle_reports') is not null as present`,
  );
  return result.rows[0]?.present === true;
}

/**
 * Who has blocked whom between `userId` and `otherUserId`.
 *   "mine"   — `userId` blocked the other member (also when both did)
 *   "theirs" — only the other member blocked `userId`
 *   null     — neither, or the tables are not installed yet
 * Caller holds the pair lock when the answer gates a write.
 */
export async function blockBetween(
  tx: Reader,
  userId: string,
  otherUserId: string,
): Promise<"mine" | "theirs" | null> {
  if (!(await circleSafetyTablesExist(tx))) return null;
  const rows = await tx
    .select({ blockerUserId: blocks.blockerUserId })
    .from(blocks)
    .where(
      or(
        and(
          eq(blocks.blockerUserId, userId),
          eq(blocks.blockedUserId, otherUserId),
        ),
        and(
          eq(blocks.blockerUserId, otherUserId),
          eq(blocks.blockedUserId, userId),
        ),
      ),
    );
  if (rows.some((row) => row.blockerUserId === userId)) return "mine";
  return rows.length > 0 ? "theirs" : null;
}
