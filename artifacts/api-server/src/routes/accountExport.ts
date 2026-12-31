/**
 * Member data export (SS-04, stage 5 of 5).
 *
 *   GET /api/account/export
 *     Answers with one JSON document holding what this server keeps about
 *     the signed-in member, built from `ACCOUNT_EXPORT_REGISTRY`
 *     (`@workspace/db`). The document is sent to the member and nowhere
 *     else: nothing is written, stored, queued or emailed.
 *
 *   GET /api/account/export/status
 *     Answers `{ available }`: whether the export is switched on for this
 *     signed-in member. Reads no member data. It has its own rate-limit
 *     bucket, so asking never uses one of the member's export attempts. The
 *     app asks this before it shows the "Download my data" row.
 *
 * SWITCHED OFF. It answers 503 unless `ACCOUNT_DATA_EXPORT_ENABLED` is
 * exactly "true", and that variable is set nowhere. It stays off until
 * counsel has reviewed the export registry (what is included, and the
 * trainer and clinician records it leaves out). Only Brandon sets it.
 *
 * Guards, in order: origin allow-list, rate limit, REAL auth (no dev
 * fallback identity, in any environment). The member id comes from the
 * verified session only; nothing in the request can name another member.
 *
 * The read runs in one read-only, repeatable-read transaction, so every
 * table is read as of the same moment and the endpoint cannot write.
 *
 * Logs carry counts only: never a row, a column value or the document.
 */
import { Router, type IRouter } from "express";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Logger } from "pino";
import { buildAccountExport, type AccountExportDocument } from "@workspace/db";

import { destructiveGuards, type DestructiveRouteDeps } from "../middlewares/destructiveGuards";

export interface AccountExportDeps extends DestructiveRouteDeps {
  /**
   * Builds the member's document inside a read-only transaction. Absent in
   * DB-free harnesses, in which case `GET /export` answers 503.
   */
  runExportReadOnly?: (userId: string) => Promise<AccountExportDocument>;
  /** Whether the endpoint is switched on. Defaults to `accountDataExportEnabled`. */
  exportEnabled?: () => boolean;
  /** Test seam: the status route's own limiter. Never shared with `/export`. */
  statusRateLimit?: { limit?: number; windowMs?: number };
}

/** `GET /export` stays OFF until this is set to exactly "true". */
export function accountDataExportEnabled(): boolean {
  return process.env["ACCOUNT_DATA_EXPORT_ENABLED"] === "true";
}

const errName = (err: unknown): string => (err instanceof Error ? err.name : "unknown_error");

export function buildAccountExportRouter(deps: AccountExportDeps): IRouter {
  const router: IRouter = Router();
  const available = (): boolean =>
    (deps.exportEnabled ?? accountDataExportEnabled)() && deps.runExportReadOnly !== undefined;

  router.get(
    "/export/status",
    // Same origin and sign-in checks as the export. A separate limiter
    // instance, so a status check is never counted as an export attempt.
    ...destructiveGuards({
      scope: "account_export_status",
      limit: deps.statusRateLimit?.limit ?? 60,
      windowMs: deps.statusRateLimit?.windowMs ?? 60_000,
      auth: deps.destructiveAuth,
    }),
    (req, res): void => {
      if (!req.userId) {
        res.status(401).json({ error: "unauthorized" });
        return;
      }
      res.setHeader("cache-control", "no-store");
      res.status(200).json({ available: available() });
    },
  );

  router.get(
    "/export",
    ...destructiveGuards({
      scope: "account_export",
      // A member needs this rarely. The bucket is small because each call
      // reads every table the member has rows in.
      limit: deps.destructiveRateLimit?.limit ?? 3,
      windowMs: deps.destructiveRateLimit?.windowMs ?? 10 * 60_000,
      auth: deps.destructiveAuth,
    }),
    async (req, res): Promise<void> => {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "unauthorized" });
        return;
      }
      if (!available() || !deps.runExportReadOnly) {
        res.status(503).json({ error: "account_export_unavailable" });
        return;
      }
      try {
        const document = await deps.runExportReadOnly(userId);
        req.log?.info(
          {
            sections: document.contents.length,
            rows: document.contents.reduce((n, c) => n + c.rows, 0),
            truncated: document.contents.filter((c) => c.truncated).length,
            leftOut: document.leftOut.length,
            notInDatabase: document.notInDatabase.length,
            // Fail closed: only an explicit `true` is complete.
            complete: document.complete === true,
          },
          // "sent", not "complete": the file may leave records out.
          "accountExport:export sent",
        );
        // The member's own data: never cached by anything between here and them.
        res.setHeader("cache-control", "no-store");
        res.setHeader("content-disposition", 'attachment; filename="aforce-my-data.json"');
        res.status(200).json(document);
      } catch (err) {
        req.log?.error({ err: errName(err) }, "accountExport:export failed");
        res.status(500).json({ error: "account_export_failed" });
      }
    },
  );

  return router;
}

/** The production mount: one read-only, repeatable-read transaction per export. */
export function buildDefaultAccountExportDeps(
  db: NodePgDatabase<Record<string, unknown>>,
  _log?: Logger,
): AccountExportDeps {
  return {
    runExportReadOnly: (userId) =>
      db.transaction((tx) => buildAccountExport(tx, userId), {
        accessMode: "read only",
        isolationLevel: "repeatable read",
      }),
  };
}
