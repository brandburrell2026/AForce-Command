/**
 * Circle safety: block, unblock and report (SS-08, F-S6).
 *
 * BLOCK ends the connection for both members exactly as removing does, and
 * records that the blocker refuses contact. While the record exists, neither
 * member can connect to the other again (`acceptInvitation` asks
 * `blockBetween`). The blocked member is never told.
 *
 * REPORT saves what the reporter chose and typed, with a copy of what they
 * could see of the other member at that moment: the Circle name and the
 * titles of Moments that member had shared with them. Blocking removes both,
 * so they are copied here first. No member can read a report back, not the
 * reporter and not the member it is about. Only the review functions at the
 * bottom of this file read reports, and only admin routes call those.
 *
 * Every write runs under the pair lock, the same lock connecting and
 * removing take, so a block cannot interleave with an invitation being
 * accepted. Before the additive migration is installed every function here
 * answers `circle_safety_unavailable` (503) and writes nothing.
 */
import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, gt, isNull, sql } from "drizzle-orm";
import {
  db,
  aforceCircleBlocks as blocks,
  aforceCircleReports as reports,
  aforceCircleUsers as members,
  aforceCircleMomentShares as shares,
  type CircleReportReason,
  type CircleReportSharedMoment,
} from "@workspace/db";
import { lockCirclePair } from "./circleSharing";
import { removeCirclePair } from "./circleMembership";
import { circleSafetyTablesExist } from "./circleBlocks";

export class CircleSafetyError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

/** Reports one member may send in any 24 hours. Stops one account flooding review. */
export const CIRCLE_REPORTS_PER_DAY = 20;
/** Shared Moments copied onto a report: the most recent ones, never all history. */
export const CIRCLE_REPORT_MOMENT_LIMIT = 20;

const unavailable = () =>
  new CircleSafetyError("circle_safety_unavailable", 503);
const notAvailable = () => new CircleSafetyError("member_not_available", 404);

async function requireTables(tx: Pick<typeof db, "execute">) {
  if (!(await circleSafetyTablesExist(tx))) throw unavailable();
}

/** Whether block and report can be used on this deployment. Reads no member data. */
export async function circleSafetyAvailable() {
  return circleSafetyTablesExist(db);
}

function blockToWire(row: typeof blocks.$inferSelect) {
  return {
    userId: row.blockedUserId,
    name: row.blockedName,
    blockedAt: row.createdAt.toISOString(),
  };
}

/** The caller's own connection row for another member, in any status. */
async function connectionTo(
  tx: Pick<typeof db, "select">,
  userId: string,
  memberUserId: string,
) {
  const [row] = await tx
    .select()
    .from(members)
    .where(
      and(
        eq(members.ownerUserId, userId),
        eq(members.memberUserId, memberUserId),
      ),
    )
    .limit(1);
  return row;
}

/**
 * Blocks a member of the caller's Circle. Repeating it changes nothing and
 * answers with the same block (`created: false`).
 */
export async function blockMember(userId: string, memberUserId: string) {
  if (userId === memberUserId) throw notAvailable();
  return db.transaction(async (tx) => {
    await lockCirclePair(tx, userId, memberUserId);
    await requireTables(tx);
    const [existing] = await tx
      .select()
      .from(blocks)
      .where(
        and(
          eq(blocks.blockerUserId, userId),
          eq(blocks.blockedUserId, memberUserId),
        ),
      )
      .limit(1);
    if (existing) return { block: blockToWire(existing), created: false };
    // Only someone in your Circle: an id nobody gave you cannot be blocked.
    const connection = await connectionTo(tx, userId, memberUserId);
    if (!connection) throw notAvailable();
    const [row] = await tx
      .insert(blocks)
      .values({
        id: randomUUID(),
        blockerUserId: userId,
        blockedUserId: memberUserId,
        blockedName: connection.name,
        createdAt: new Date(),
      })
      .returning();
    await removeCirclePair(tx, userId, memberUserId);
    return { block: blockToWire(row), created: true };
  });
}

/**
 * Lifts the caller's own block. Never reconnects the two members: connecting
 * again takes a new invitation. Unblocking someone who is not blocked is not
 * an error, so a repeated tap is safe.
 */
export async function unblockMember(userId: string, blockedUserId: string) {
  await db.transaction(async (tx) => {
    await lockCirclePair(tx, userId, blockedUserId);
    await requireTables(tx);
    await tx
      .delete(blocks)
      .where(
        and(
          eq(blocks.blockerUserId, userId),
          eq(blocks.blockedUserId, blockedUserId),
        ),
      );
  });
}

/** The people the caller has blocked, newest first. Never who blocked the caller. */
export async function listBlocks(userId: string) {
  await requireTables(db);
  const rows = await db
    .select()
    .from(blocks)
    .where(eq(blocks.blockerUserId, userId))
    .orderBy(desc(blocks.createdAt));
  return rows.map(blockToWire);
}

export type CircleReportInput = {
  memberUserId: string;
  reason: CircleReportReason;
  details: string | null;
  /** Chosen by the app once per report and repeated on a retry. */
  requestKey: string;
};

/** All the reporter is ever told about a report: that it was saved, and when. */
function reportReceipt(row: typeof reports.$inferSelect) {
  return { id: row.id, sentAt: row.createdAt.toISOString() };
}

async function momentSharesInstalled(tx: Pick<typeof db, "execute">) {
  const result = await tx.execute(
    sql`select to_regclass('public.aforce_circle_moment_shares') is not null as present`,
  );
  return result.rows[0]?.present === true;
}

/**
 * Saves a report about a member of the caller's Circle. A repeated send with
 * the same `requestKey` saves nothing new and answers with the first receipt.
 */
export async function reportMember(userId: string, input: CircleReportInput) {
  if (userId === input.memberUserId) throw notAvailable();
  return db.transaction(async (tx) => {
    await lockCirclePair(tx, userId, input.memberUserId);
    await requireTables(tx);
    const sent = () =>
      tx
        .select()
        .from(reports)
        .where(
          and(
            eq(reports.reporterUserId, userId),
            eq(reports.requestKey, input.requestKey),
          ),
        )
        .limit(1);
    const [already] = await sent();
    if (already) return { report: reportReceipt(already), created: false };
    const connection = await connectionTo(tx, userId, input.memberUserId);
    if (!connection) throw notAvailable();
    const now = new Date();
    const [recent] = await tx
      .select({ n: count() })
      .from(reports)
      .where(
        and(
          eq(reports.reporterUserId, userId),
          gt(reports.createdAt, new Date(now.getTime() - 86_400_000)),
        ),
      );
    if ((recent?.n ?? 0) >= CIRCLE_REPORTS_PER_DAY)
      throw new CircleSafetyError("report_limit_reached", 429);
    // What the reporter can see of this member right now. Only Moments the
    // reported member chose to share with the reporter, never the reverse.
    const sharedMoments: CircleReportSharedMoment[] = (await momentSharesInstalled(tx))
      ? (
          await tx
            .select({ title: shares.title, startsAt: shares.startsAt })
            .from(shares)
            .where(
              and(
                eq(shares.sourceUserId, input.memberUserId),
                eq(shares.recipientUserId, userId),
                isNull(shares.revokedAt),
              ),
            )
            .orderBy(desc(shares.startsAt))
            .limit(CIRCLE_REPORT_MOMENT_LIMIT)
        ).map((share) => ({
          title: share.title,
          startsAt: share.startsAt.toISOString(),
        }))
      : [];
    const [row] = await tx
      .insert(reports)
      .values({
        id: randomUUID(),
        reporterUserId: userId,
        reportedUserId: input.memberUserId,
        reason: input.reason,
        details: input.details,
        reportedName: connection.name,
        sharedMoments,
        requestKey: input.requestKey,
        createdAt: now,
      })
      .onConflictDoNothing({
        target: [reports.reporterUserId, reports.requestKey],
      })
      .returning();
    if (row) return { report: reportReceipt(row), created: true };
    // The same key arrived for another member while this one waited: one row.
    const [first] = await sent();
    if (!first) throw new CircleSafetyError("circle_report_failed", 500);
    return { report: reportReceipt(first), created: false };
  });
}

/* ─── Review. Admin routes only: no member route may call these. ─────────── */

function reportForReview(row: typeof reports.$inferSelect) {
  return {
    id: row.id,
    /** null once the reporter has deleted their account. */
    reporterUserId: row.reporterUserId,
    reportedUserId: row.reportedUserId,
    reportedName: row.reportedName,
    reason: row.reason,
    details: row.details,
    sharedMoments: row.sharedMoments,
    sentAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
  };
}

/** Reports for a person at AFORCE to read. Waiting ones come oldest first. */
export async function listReportsForReview(options: {
  include: "waiting" | "all";
  limit: number;
}) {
  await requireTables(db);
  const rows =
    options.include === "waiting"
      ? await db
          .select()
          .from(reports)
          .where(isNull(reports.reviewedAt))
          .orderBy(asc(reports.createdAt))
          .limit(options.limit)
      : await db
          .select()
          .from(reports)
          .orderBy(desc(reports.createdAt))
          .limit(options.limit);
  return rows.map(reportForReview);
}

/** How many reports nobody has read yet. */
export async function countReportsWaiting() {
  await requireTables(db);
  const [row] = await db
    .select({ n: count() })
    .from(reports)
    .where(isNull(reports.reviewedAt));
  return row?.n ?? 0;
}

/**
 * Marks a report as read. The first time sets the moment; later calls leave
 * it as it was. Answers false when there is no such report.
 */
export async function markReportReviewed(reportId: string) {
  await requireTables(db);
  await db
    .update(reports)
    .set({ reviewedAt: new Date() })
    .where(and(eq(reports.id, reportId), isNull(reports.reviewedAt)));
  const [row] = await db
    .select({ id: reports.id })
    .from(reports)
    .where(eq(reports.id, reportId))
    .limit(1);
  return row !== undefined;
}
