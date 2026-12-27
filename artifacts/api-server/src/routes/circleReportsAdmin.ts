/**
 * Circle reports, for the person at AFORCE who reviews them (SS-08, F-S6).
 *
 *   GET  /api/admin/circle-reports?include=waiting|all&limit=
 *     Reports members have sent. `waiting` (the default) is the ones nobody
 *     has read, oldest first.
 *   POST /api/admin/circle-reports/:id/reviewed
 *     Marks one as read. Changes nothing about either member.
 *
 * Admin only (`requireAdmin`: a Clerk admin role, or the bootstrap list).
 * This is the only place a report can be read. It shows the reporter's and
 * the reported member's ids, the name and shared Moment titles copied onto
 * the report, the reason and the reporter's words. Nothing here blocks,
 * warns, suspends or contacts anyone: acting on a report is done by a person.
 *
 * Logs carry the report id and a count only, never a report's content.
 */
import { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAdmin } from "../middlewares/requireAdmin";
import {
  CircleSafetyError,
  listReportsForReview,
  markReportReviewed,
} from "../lib/circleSafety";

const router: IRouter = Router();
router.use("/admin/circle-reports", requireAdmin, (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

const listQuery = z.object({
  include: z.enum(["waiting", "all"]).default("waiting"),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const errName = (err: unknown): string =>
  err instanceof Error ? err.name : "unknown_error";

router.get("/admin/circle-reports", async (req, res) => {
  const parsed = listQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_query" });
    return;
  }
  try {
    const reports = await listReportsForReview(parsed.data);
    req.log?.info({ count: reports.length }, "circleReports:listed for review");
    res.json({ reports });
  } catch (err) {
    if (err instanceof CircleSafetyError) {
      res.status(err.status).json({ error: err.code });
      return;
    }
    req.log?.error({ err: errName(err) }, "circleReports:list failed");
    res.status(500).json({ error: "circle_reports_failed" });
  }
});

router.post("/admin/circle-reports/:id/reviewed", async (req, res) => {
  const id = z.string().uuid().safeParse(req.params["id"]);
  if (!id.success) {
    res.status(404).json({ error: "report_not_found" });
    return;
  }
  try {
    if (!(await markReportReviewed(id.data))) {
      res.status(404).json({ error: "report_not_found" });
      return;
    }
    req.log?.info({ reportId: id.data }, "circleReports:marked reviewed");
    res.json({ reviewed: id.data });
  } catch (err) {
    if (err instanceof CircleSafetyError) {
      res.status(err.status).json({ error: err.code });
      return;
    }
    req.log?.error({ err: errName(err) }, "circleReports:review failed");
    res.status(500).json({ error: "circle_reports_failed" });
  }
});

export default router;
