import { sql } from "drizzle-orm";
import {
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Circle safety: blocks and reports (SS-08, F-S6).
 *
 * Neither table accepts a hydration, score, state, goal or health field. A
 * block holds who blocked whom and the name the blocker knew them by. A
 * report holds what the reporter chose and typed, plus a copy of what the
 * reporter could see of the other member at that moment (their Circle name
 * and the titles of Moments they had shared), because blocking removes both.
 */

/**
 * One member refusing all Circle contact with another. Directional: the row
 * belongs to the blocker. Either direction stops a new connection.
 */
export const aforceCircleBlocks = pgTable(
  "aforce_circle_blocks",
  {
    id: text("id").primaryKey(),
    blockerUserId: text("blocker_user_id").notNull(),
    blockedUserId: text("blocked_user_id").notNull(),
    /** The Circle name the blocker saw, kept so their blocked list can show it. */
    blockedName: text("blocked_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    pairUq: uniqueIndex("aforce_circle_blocks_pair_uq").on(
      t.blockerUserId,
      t.blockedUserId,
    ),
    blockedIdx: index("aforce_circle_blocks_blocked_idx").on(t.blockedUserId),
    notSelf: check(
      "aforce_circle_blocks_not_self",
      sql`${t.blockerUserId} <> ${t.blockedUserId}`,
    ),
  }),
);

export type AforceCircleBlockRow = typeof aforceCircleBlocks.$inferSelect;

/** The reasons a member can pick. Mirrors the CHECK in the migration. */
export const CIRCLE_REPORT_REASONS = [
  "unwanted_invites",
  "harassment",
  "impersonation",
  "other",
] as const;
export type CircleReportReason = (typeof CIRCLE_REPORT_REASONS)[number];

/** One Moment the reported member had shared with the reporter. */
export type CircleReportSharedMoment = { title: string; startsAt: string };

/**
 * A member's report about another member, for AFORCE to review. Never
 * readable by the reported member, and never by the reporter after sending.
 *
 * `reporterUserId` is nullable: when the reporter deletes their account the
 * report is kept and this column is cleared (founder decision 2026-12-27,
 * awaiting counsel). When the reported member deletes their account the
 * report is removed.
 */
export const aforceCircleReports = pgTable(
  "aforce_circle_reports",
  {
    id: text("id").primaryKey(),
    reporterUserId: text("reporter_user_id"),
    reportedUserId: text("reported_user_id").notNull(),
    reason: text("reason").$type<CircleReportReason>().notNull(),
    details: text("details"),
    /** The reported member's Circle name as the reporter saw it. */
    reportedName: text("reported_name").notNull(),
    /** Moments the reported member had shared with the reporter. */
    sharedMoments: jsonb("shared_moments")
      .$type<CircleReportSharedMoment[]>()
      .notNull()
      .default([]),
    /** Sent by the app with each report, so a repeated send saves one row. */
    requestKey: text("request_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Set when someone at AFORCE has read it. NULL means still to review. */
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => ({
    reporterRequestUq: uniqueIndex("aforce_circle_reports_reporter_request_uq").on(
      t.reporterUserId,
      t.requestKey,
    ),
    reviewIdx: index("aforce_circle_reports_review_idx").on(
      t.reviewedAt,
      t.createdAt,
    ),
    reportedIdx: index("aforce_circle_reports_reported_idx").on(t.reportedUserId),
    reasonKnown: check(
      "aforce_circle_reports_reason_known",
      sql`${t.reason} in ('unwanted_invites', 'harassment', 'impersonation', 'other')`,
    ),
    notSelf: check(
      "aforce_circle_reports_not_self",
      sql`${t.reporterUserId} is null or ${t.reporterUserId} <> ${t.reportedUserId}`,
    ),
    detailsLength: check(
      "aforce_circle_reports_details_length",
      sql`${t.details} is null or char_length(${t.details}) <= 1000`,
    ),
  }),
);

export type AforceCircleReportRow = typeof aforceCircleReports.$inferSelect;
