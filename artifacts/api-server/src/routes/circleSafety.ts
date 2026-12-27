/**
 * Circle safety — block, unblock and report (SS-08, F-S6). Mounted inside
 * the Circle router, so every path below is under `/api/circle`.
 *
 *   GET    /safety/status          → { available }: can block and report be used here
 *   GET    /blocks                 → the people the caller has blocked
 *   POST   /blocks                 → block a member of the caller's Circle
 *   DELETE /blocks/:blockedUserId  → lift the caller's own block
 *   POST   /reports                → report a member of the caller's Circle to AFORCE
 *
 * There is no route that reads a report back. A member can never see a
 * report, their own included, and never learns who blocked or reported them.
 *
 * Every route needs a real signed-in account (no demo identity in any
 * environment) and answers `Cache-Control: private, no-store`. The member is
 * always the verified session: nothing in a request can act for another one.
 *
 * NOT switched by `CIRCLE_MEMBERSHIP_ENABLED`. Stopping new invitations in an
 * incident must not take away the way to block or report someone.
 *
 * Logs carry an event name only: never a member id, a name, a reason or the
 * words of a report.
 */
import { Router, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { CIRCLE_REPORT_REASONS } from "@workspace/db";
import { requireRealAuth } from "../middlewares/requireRealAuth";
import {
  CircleSafetyError,
  blockMember,
  circleSafetyAvailable,
  listBlocks,
  reportMember,
  unblockMember,
} from "../lib/circleSafety";

const router = Router();
router.use(["/safety", "/blocks", "/reports"], requireRealAuth, (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

const limiter = (limit: number) =>
  rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => req.userId!,
    message: { error: "circle_rate_limited" },
  });
const statusLimiter = limiter(60);
const blockLimiter = limiter(30);
const reportLimiter = limiter(10);

const memberUserId = z.string().trim().min(1).max(256);
const blockSchema = z.object({ memberUserId }).strict();
const reportSchema = z
  .object({
    memberUserId,
    reason: z.enum(CIRCLE_REPORT_REASONS),
    details: z.string().trim().max(1000).optional(),
    // Made up by the app once per report and repeated when it retries, so a
    // double tap or a retry after a lost reply saves one report.
    requestId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
  })
  .strict();

const errName = (err: unknown): string =>
  err instanceof Error ? err.name : "unknown_error";

function failure(
  req: import("express").Request,
  res: Response,
  err: unknown,
  what: string,
) {
  if (err instanceof CircleSafetyError) {
    res.status(err.status).json({ error: err.code });
    return;
  }
  // Never the request body: it can hold the words of a report.
  req.log?.error({ err: errName(err) }, `circleSafety:${what} failed`);
  res.status(500).json({ error: "circle_safety_failed" });
}

router.get("/safety/status", statusLimiter, async (req, res) => {
  try {
    res.json({ available: await circleSafetyAvailable() });
  } catch (err) {
    failure(req, res, err, "status");
  }
});

router.get("/blocks", async (req, res) => {
  try {
    res.json({ blocks: await listBlocks(req.userId!) });
  } catch (err) {
    failure(req, res, err, "list blocks");
  }
});

router.post("/blocks", blockLimiter, async (req, res) => {
  const parsed = blockSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body" });
    return;
  }
  try {
    const { block, created } = await blockMember(
      req.userId!,
      parsed.data.memberUserId,
    );
    res.status(created ? 201 : 200).json({ block });
  } catch (err) {
    failure(req, res, err, "block");
  }
});

router.delete("/blocks/:blockedUserId", blockLimiter, async (req, res) => {
  const parsed = memberUserId.safeParse(req.params["blockedUserId"]);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_member" });
    return;
  }
  try {
    await unblockMember(req.userId!, parsed.data);
    res.status(204).end();
  } catch (err) {
    failure(req, res, err, "unblock");
  }
});

router.post("/reports", reportLimiter, async (req, res) => {
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body" });
    return;
  }
  try {
    const { report, created } = await reportMember(req.userId!, {
      memberUserId: parsed.data.memberUserId,
      reason: parsed.data.reason,
      details: parsed.data.details ? parsed.data.details : null,
      requestKey: parsed.data.requestId,
    });
    // Said only after the row is saved. `report` holds an id and a time.
    res.status(created ? 201 : 200).json({ report });
  } catch (err) {
    failure(req, res, err, "report");
  }
});

export default router;
