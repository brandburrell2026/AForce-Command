/**
 * Circle block and report (SS-08, F-S6) against a real PostgreSQL engine
 * (PGlite, in this process's memory). The safety tables are created by the
 * reviewed migration file, not by a copy of it, and the production functions
 * run unchanged: the same transactions, the same pair lock, the same SQL.
 *
 * Members are synthetic. Report text and Moment titles carry sentinel
 * strings so the checks can prove where they do and do not end up.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { getTableConfig } from "drizzle-orm/pg-core";

const holder = vi.hoisted(() => ({ db: null as any }));
vi.mock("@workspace/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  return {
    ...actual,
    db: new Proxy(
      {},
      {
        get: (_target, key) => {
          if (!holder.db) throw new Error("The test database has not started");
          const value = holder.db[key];
          return typeof value === "function" ? value.bind(holder.db) : value;
        },
      },
    ),
  };
});

import { aforceCircleBlocks, aforceCircleReports } from "@workspace/db";
import {
  acceptInvitation,
  createInvitation,
  removeMembership,
} from "../circleMembership";
import { shareMoment, listIncomingMomentShares } from "../circleMoments";
import {
  CIRCLE_REPORTS_PER_DAY,
  blockMember,
  circleSafetyAvailable,
  countReportsWaiting,
  listBlocks,
  listReportsForReview,
  markReportReviewed,
  reportMember,
  unblockMember,
} from "../circleSafety";
import { blockBetween } from "../circleBlocks";

const pg = new PGlite();
const migration = (name: string) =>
  readFileSync(
    new URL(`../../../../../lib/db/migrations/${name}`, import.meta.url),
    "utf8",
  );
const rows = async <T = Record<string, unknown>>(sql: string, params?: unknown[]) =>
  (await pg.query<T>(sql, params)).rows;

const ANA = "user_synthetic_ana";
const BEN = "user_synthetic_ben";
const CY = "user_synthetic_cy";
const ANA_NAME = "Ana Synthetic";
const BEN_NAME = "Ben Synthetic";
const SENTINEL_DETAILS = "SENTINEL-DETAILS keeps sending me invites after I said no";
const SENTINEL_BEN_MOMENT = "SENTINEL-BEN-MOMENT Marathon start";
const SENTINEL_ANA_MOMENT = "SENTINEL-ANA-MOMENT Board review";

/** Connects two members the way the app does: one invites, the other accepts. */
async function connect(inviter: string, inviterName: string, accepter: string, accepterName: string) {
  const { code } = await createInvitation(inviter, { displayName: inviterName, group: "friends" });
  await acceptInvitation(accepter, code, { displayName: accepterName, group: "friends" });
}
const tomorrow = () => new Date(Date.now() + 86_400_000);
const report = (requestKey: string, extra: Partial<Parameters<typeof reportMember>[1]> = {}) =>
  reportMember(ANA, {
    memberUserId: BEN,
    reason: "harassment",
    details: SENTINEL_DETAILS,
    requestKey,
    ...extra,
  });

beforeAll(async () => {
  holder.db = drizzle(pg);
  await pg.exec(migration("20261005_circle_invitations.sql"));
  await pg.exec(migration("20261106_circle_moment_shares.sql"));
  // The two long-standing Circle tables predate dated migration files.
  await pg.exec(`CREATE TABLE aforce_circle_users (
    id serial PRIMARY KEY, owner_user_id text NOT NULL, member_user_id text NOT NULL,
    name text NOT NULL, initials text NOT NULL, city text,
    "group" text NOT NULL DEFAULT 'friends', status text NOT NULL DEFAULT 'active',
    joined_at timestamptz NOT NULL DEFAULT now(), UNIQUE(owner_user_id, member_user_id));
    CREATE TABLE aforce_circle_statuses (
    id serial PRIMARY KEY, owner_user_id text NOT NULL, member_user_id text NOT NULL,
    score integer NOT NULL DEFAULT 0, state text NOT NULL DEFAULT 'Balanced',
    streak_days integer NOT NULL DEFAULT 0, protocol_complete boolean NOT NULL DEFAULT false,
    trend text NOT NULL DEFAULT 'flat', updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(owner_user_id, member_user_id));`);
});
afterAll(() => pg.close());

describe("before the safety tables are installed", () => {
  beforeEach(async () => {
    await pg.exec(
      "TRUNCATE aforce_circle_invitations, aforce_circle_users, aforce_circle_statuses, aforce_circle_moment_shares",
    );
  });

  it("says block and report are not available, and writes nothing", async () => {
    await connect(ANA, ANA_NAME, BEN, BEN_NAME);
    expect(await circleSafetyAvailable()).toBe(false);
    const unavailable = { code: "circle_safety_unavailable", status: 503 };
    await expect(blockMember(ANA, BEN)).rejects.toMatchObject(unavailable);
    await expect(unblockMember(ANA, BEN)).rejects.toMatchObject(unavailable);
    await expect(listBlocks(ANA)).rejects.toMatchObject(unavailable);
    await expect(report("request-0001")).rejects.toMatchObject(unavailable);
    await expect(listReportsForReview({ include: "waiting", limit: 50 })).rejects.toMatchObject(unavailable);
    await expect(countReportsWaiting()).rejects.toMatchObject(unavailable);
    // The connection the refused block would have ended is still there.
    expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(2);
  });

  it("leaves connecting and removing working exactly as before", async () => {
    await connect(ANA, ANA_NAME, BEN, BEN_NAME);
    expect(await blockBetween(holder.db, ANA, BEN)).toBeNull();
    await removeMembership(ANA, BEN);
    expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(0);
    await connect(BEN, BEN_NAME, ANA, ANA_NAME);
    expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(2);
  });
});

describe("with the safety tables installed", () => {
  beforeAll(async () => {
    await pg.exec(migration("20261227_circle_blocks_reports.sql"));
  });
  beforeEach(async () => {
    await pg.exec(
      `TRUNCATE aforce_circle_invitations, aforce_circle_users, aforce_circle_statuses,
         aforce_circle_moment_shares, aforce_circle_blocks, aforce_circle_reports`,
    );
    await connect(ANA, ANA_NAME, BEN, BEN_NAME);
  });

  it("the migration creates exactly the columns the code reads and writes", async () => {
    for (const table of [aforceCircleBlocks, aforceCircleReports]) {
      const config = getTableConfig(table);
      const installed = await rows<{ column_name: string; is_nullable: string }>(
        "SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = $1",
        [config.name],
      );
      expect(installed.map((c) => c.column_name).sort(), config.name).toEqual(
        config.columns.map((c) => c.name).sort(),
      );
      for (const column of config.columns) {
        const nullable = installed.find((c) => c.column_name === column.name)?.is_nullable === "YES";
        expect(nullable, `${config.name}.${column.name}`).toBe(!column.notNull);
      }
    }
    expect(await circleSafetyAvailable()).toBe(true);
  });

  describe("block", () => {
    it("ends the connection for both people, and anything shared between them", async () => {
      await pg.query(
        `INSERT INTO aforce_circle_statuses(owner_user_id, member_user_id) VALUES ($1,$2),($2,$1)`,
        [ANA, BEN],
      );
      await shareMoment(BEN, { memberUserId: ANA, momentId: "m-ben", title: SENTINEL_BEN_MOMENT, startsAt: tomorrow() });
      await shareMoment(ANA, { memberUserId: BEN, momentId: "m-ana", title: SENTINEL_ANA_MOMENT, startsAt: tomorrow() });

      const { block, created } = await blockMember(ANA, BEN);

      expect(created).toBe(true);
      expect(block).toEqual({ userId: BEN, name: BEN_NAME, blockedAt: expect.any(String) });
      expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(0);
      expect(await rows("SELECT 1 FROM aforce_circle_statuses")).toHaveLength(0);
      expect(await listIncomingMomentShares(ANA)).toEqual([]);
      expect(await listIncomingMomentShares(BEN)).toEqual([]);
      // Nothing can be shared again while they are not connected.
      await expect(
        shareMoment(BEN, { memberUserId: ANA, momentId: "m-ben-2", title: "Again", startsAt: tomorrow() }),
      ).rejects.toMatchObject({ code: "member_not_available" });
    });

    it("shows the block only to the person who made it", async () => {
      await blockMember(ANA, BEN);
      expect(await listBlocks(ANA)).toEqual([
        { userId: BEN, name: BEN_NAME, blockedAt: expect.any(String) },
      ]);
      expect(await listBlocks(BEN)).toEqual([]);
    });

    it("done twice, saves one block and answers the same", async () => {
      const first = await blockMember(ANA, BEN);
      const second = await blockMember(ANA, BEN);
      expect(second).toEqual({ block: first.block, created: false });
      expect(await rows("SELECT 1 FROM aforce_circle_blocks")).toHaveLength(1);
    });

    it("refuses someone who is not in your Circle, and yourself", async () => {
      const refused = { code: "member_not_available", status: 404 };
      await expect(blockMember(ANA, CY)).rejects.toMatchObject(refused);
      await expect(blockMember(CY, ANA)).rejects.toMatchObject(refused);
      await expect(blockMember(ANA, ANA)).rejects.toMatchObject(refused);
      expect(await rows("SELECT 1 FROM aforce_circle_blocks")).toHaveLength(0);
      expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(2);
    });

    it("the database itself refuses a block on yourself", async () => {
      await expect(
        pg.query(
          `INSERT INTO aforce_circle_blocks(id, blocker_user_id, blocked_user_id, blocked_name) VALUES ('x', $1, $1, 'Me')`,
          [ANA],
        ),
      ).rejects.toThrow(/aforce_circle_blocks_not_self/);
    });
  });

  describe("connecting again while blocked", () => {
    const unused = async (owner: string) =>
      rows("SELECT 1 FROM aforce_circle_invitations WHERE owner_user_id = $1 AND accepted_at IS NULL", [owner]);

    it("the blocked person cannot use the blocker's code, and is not told why", async () => {
      await blockMember(ANA, BEN);
      const { code } = await createInvitation(ANA, { displayName: ANA_NAME, group: "friends" });

      const refusal = await acceptInvitation(BEN, code, { displayName: BEN_NAME, group: "friends" }).catch((e) => e);
      // Exactly what a code that does not exist gets.
      const noSuchCode = await acceptInvitation(BEN, "x".repeat(43), { displayName: BEN_NAME, group: "friends" }).catch((e) => e);

      expect({ code: refusal.code, status: refusal.status }).toEqual({ code: "invitation_unavailable", status: 404 });
      expect({ code: refusal.code, status: refusal.status }).toEqual({ code: noSuchCode.code, status: noSuchCode.status });
      expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(0);
      // The refused attempt did not use the invitation up.
      expect(await unused(ANA)).toHaveLength(1);
    });

    it("the blocker cannot use the blocked person's code either, and is told to unblock first", async () => {
      await blockMember(ANA, BEN);
      const { code } = await createInvitation(BEN, { displayName: BEN_NAME, group: "friends" });

      await expect(
        acceptInvitation(ANA, code, { displayName: ANA_NAME, group: "friends" }),
      ).rejects.toMatchObject({ code: "member_blocked", status: 409 });

      expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(0);
      expect(await unused(BEN)).toHaveLength(1);
    });

    it("a block does not stop either person connecting with someone else", async () => {
      await blockMember(ANA, BEN);
      await connect(ANA, ANA_NAME, CY, "Cy Synthetic");
      await connect(BEN, BEN_NAME, CY, "Cy Synthetic");
      expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(4);
    });
  });

  describe("unblock", () => {
    it("lifts the block without reconnecting; a new invitation then works", async () => {
      await blockMember(ANA, BEN);
      await unblockMember(ANA, BEN);

      expect(await listBlocks(ANA)).toEqual([]);
      expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(0);

      await connect(BEN, BEN_NAME, ANA, ANA_NAME);
      expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(2);
    });

    it("cannot be done by the person who was blocked", async () => {
      await blockMember(ANA, BEN);
      await unblockMember(BEN, ANA);
      expect(await listBlocks(ANA)).toHaveLength(1);
      expect(await blockBetween(holder.db, BEN, ANA)).toBe("theirs");
    });

    it("done twice, or for someone never blocked, is not an error", async () => {
      await blockMember(ANA, BEN);
      await unblockMember(ANA, BEN);
      await expect(unblockMember(ANA, BEN)).resolves.toBeUndefined();
      await expect(unblockMember(ANA, CY)).resolves.toBeUndefined();
    });

    it("when both blocked each other, one unblock leaves the other block standing", async () => {
      await blockMember(ANA, BEN);
      await pg.query(
        `INSERT INTO aforce_circle_blocks(id, blocker_user_id, blocked_user_id, blocked_name) VALUES ('b', $1, $2, $3)`,
        [BEN, ANA, ANA_NAME],
      );
      expect(await blockBetween(holder.db, ANA, BEN)).toBe("mine");
      await unblockMember(ANA, BEN);
      expect(await blockBetween(holder.db, ANA, BEN)).toBe("theirs");
      const { code } = await createInvitation(BEN, { displayName: BEN_NAME, group: "friends" });
      await expect(
        acceptInvitation(ANA, code, { displayName: ANA_NAME, group: "friends" }),
      ).rejects.toMatchObject({ code: "invitation_unavailable" });
    });
  });

  describe("report", () => {
    it("saves the reason, the words, and what the reporter could see of the other person", async () => {
      await shareMoment(BEN, { memberUserId: ANA, momentId: "m-ben", title: SENTINEL_BEN_MOMENT, startsAt: tomorrow() });
      // Not copied: what the reporter shared, and a share already withdrawn.
      await shareMoment(ANA, { memberUserId: BEN, momentId: "m-ana", title: SENTINEL_ANA_MOMENT, startsAt: tomorrow() });
      await shareMoment(BEN, { memberUserId: ANA, momentId: "m-old", title: "Withdrawn", startsAt: tomorrow() });
      await pg.query("UPDATE aforce_circle_moment_shares SET revoked_at = now() WHERE moment_id = 'm-old'");

      const { report: receipt, created } = await report("request-0001");

      expect(created).toBe(true);
      // The reporter is told it was saved and when. Nothing else.
      expect(Object.keys(receipt).sort()).toEqual(["id", "sentAt"]);
      const [saved] = await rows<Record<string, any>>("SELECT * FROM aforce_circle_reports");
      expect(saved).toMatchObject({
        id: receipt.id,
        reporter_user_id: ANA,
        reported_user_id: BEN,
        reason: "harassment",
        details: SENTINEL_DETAILS,
        reported_name: BEN_NAME,
        request_key: "request-0001",
        reviewed_at: null,
      });
      expect(saved!["shared_moments"]).toEqual([
        { title: SENTINEL_BEN_MOMENT, startsAt: expect.any(String) },
      ]);
    });

    it("sent twice with the same key, saves one report and answers the same", async () => {
      const first = await report("request-0001");
      const second = await report("request-0001");
      expect(second).toEqual({ report: first.report, created: false });
      expect(await rows("SELECT 1 FROM aforce_circle_reports")).toHaveLength(1);
    });

    it("the same key for a different person still saves one report", async () => {
      await connect(ANA, ANA_NAME, CY, "Cy Synthetic");
      const first = await report("request-0001");
      const second = await report("request-0001", { memberUserId: CY });
      expect(second).toEqual({ report: first.report, created: false });
      expect(await rows("SELECT 1 FROM aforce_circle_reports")).toHaveLength(1);
    });

    it("refuses someone who is not in your Circle, and yourself", async () => {
      const refused = { code: "member_not_available", status: 404 };
      await expect(report("request-0001", { memberUserId: CY })).rejects.toMatchObject(refused);
      await expect(report("request-0002", { memberUserId: ANA })).rejects.toMatchObject(refused);
      expect(await rows("SELECT 1 FROM aforce_circle_reports")).toHaveLength(0);
    });

    it("keeps what was copied after the reporter also blocks", async () => {
      await shareMoment(BEN, { memberUserId: ANA, momentId: "m-ben", title: SENTINEL_BEN_MOMENT, startsAt: tomorrow() });
      await report("request-0001");
      await blockMember(ANA, BEN);
      const [saved] = await rows<Record<string, any>>("SELECT * FROM aforce_circle_reports");
      expect(saved!["reported_name"]).toBe(BEN_NAME);
      expect(saved!["shared_moments"]).toHaveLength(1);
      // Once blocked they are no longer in the Circle, so there is nothing more to report.
      await expect(report("request-0002")).rejects.toMatchObject({ code: "member_not_available" });
    });

    it("stops one member sending more than the daily limit", async () => {
      for (let i = 0; i < CIRCLE_REPORTS_PER_DAY; i += 1) await report(`request-${1000 + i}`);
      await expect(report("request-over")).rejects.toMatchObject({ code: "report_limit_reached", status: 429 });
      // A retry of one that was already saved is still answered.
      await expect(report("request-1000")).resolves.toMatchObject({ created: false });
      // Yesterday's reports do not count against today.
      await pg.query("UPDATE aforce_circle_reports SET created_at = now() - interval '25 hours'");
      await expect(report("request-next-day")).resolves.toMatchObject({ created: true });
    });

    it("the database itself refuses an unknown reason, a self-report and over-long words", async () => {
      const insert = (reporter: string, reported: string, reason: string, details: string) =>
        pg.query(
          `INSERT INTO aforce_circle_reports(id, reporter_user_id, reported_user_id, reason, details, reported_name, request_key)
           VALUES ('x', $1, $2, $3, $4, 'Name', 'key-00001')`,
          [reporter, reported, reason, details],
        );
      await expect(insert(ANA, BEN, "made_up", "ok")).rejects.toThrow(/aforce_circle_reports_reason_known/);
      await expect(insert(ANA, ANA, "other", "ok")).rejects.toThrow(/aforce_circle_reports_not_self/);
      await expect(insert(ANA, BEN, "other", "x".repeat(1001))).rejects.toThrow(/aforce_circle_reports_details_length/);
    });
  });

  describe("review", () => {
    it("lists what is waiting, oldest first, with everything a reviewer needs", async () => {
      await shareMoment(BEN, { memberUserId: ANA, momentId: "m-ben", title: SENTINEL_BEN_MOMENT, startsAt: tomorrow() });
      const older = await report("request-0001");
      const newer = await report("request-0002", { reason: "other", details: null });
      await pg.query("UPDATE aforce_circle_reports SET created_at = now() - interval '1 hour' WHERE id = $1", [older.report.id]);

      const waiting = await listReportsForReview({ include: "waiting", limit: 50 });

      expect(waiting.map((r) => r.id)).toEqual([older.report.id, newer.report.id]);
      expect(waiting[0]).toEqual({
        id: older.report.id,
        reporterUserId: ANA,
        reportedUserId: BEN,
        reportedName: BEN_NAME,
        reason: "harassment",
        details: SENTINEL_DETAILS,
        sharedMoments: [{ title: SENTINEL_BEN_MOMENT, startsAt: expect.any(String) }],
        sentAt: expect.any(String),
        reviewedAt: null,
      });
      expect(waiting[1]).toMatchObject({ reason: "other", details: null });
      expect(await countReportsWaiting()).toBe(2);
      expect(await listReportsForReview({ include: "waiting", limit: 1 })).toHaveLength(1);
    });

    it("marking one as read takes it off the waiting list and keeps the first time", async () => {
      const { report: receipt } = await report("request-0001");
      await report("request-0002");

      expect(await markReportReviewed(receipt.id)).toBe(true);
      const [first] = await rows<{ reviewed_at: Date }>("SELECT reviewed_at FROM aforce_circle_reports WHERE id = $1", [receipt.id]);
      expect(await markReportReviewed(receipt.id)).toBe(true);
      const [again] = await rows<{ reviewed_at: Date }>("SELECT reviewed_at FROM aforce_circle_reports WHERE id = $1", [receipt.id]);

      expect(again!.reviewed_at).toEqual(first!.reviewed_at);
      expect(await countReportsWaiting()).toBe(1);
      expect((await listReportsForReview({ include: "waiting", limit: 50 })).map((r) => r.id)).not.toContain(receipt.id);
      const all = await listReportsForReview({ include: "all", limit: 50 });
      expect(all).toHaveLength(2);
      expect(all.find((r) => r.id === receipt.id)?.reviewedAt).toEqual(expect.any(String));
    });

    it("answers false for a report that does not exist", async () => {
      expect(await markReportReviewed("00000000-0000-4000-8000-000000000000")).toBe(false);
    });

    it("reading or marking a report changes nothing about either member", async () => {
      const { report: receipt } = await report("request-0001");
      await listReportsForReview({ include: "all", limit: 50 });
      await markReportReviewed(receipt.id);
      expect(await rows("SELECT 1 FROM aforce_circle_users")).toHaveLength(2);
      expect(await rows("SELECT 1 FROM aforce_circle_blocks")).toHaveLength(0);
    });
  });
});
