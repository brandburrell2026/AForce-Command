/**
 * Circle reports for review (SS-08, F-S6): only an admin can read a report,
 * and reading one changes nothing. Uses the real `requireAdmin` with a
 * replaced sign-in provider, so the gate itself is what is tested.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";

const mock = vi.hoisted(() => ({
  auth: { userId: null as string | null, orgRole: null as string | null },
  metadata: {} as Record<string, unknown>,
  list: vi.fn(),
  mark: vi.fn(),
}));

vi.mock("@clerk/express", () => ({
  getAuth: () => mock.auth,
  clerkClient: {
    users: {
      getUser: async () => ({ publicMetadata: mock.metadata, privateMetadata: {}, emailAddresses: [] }),
      getOrganizationMembershipList: async () => [],
    },
  },
}));
vi.mock("../../lib/circleSafety", async (original) => ({
  ...(await original<typeof import("../../lib/circleSafety")>()),
  listReportsForReview: mock.list,
  markReportReviewed: mock.mark,
}));

import router from "../circleReportsAdmin";
import { CircleSafetyError } from "../../lib/circleSafety";

let server: http.Server;
let base: string;
const logged: unknown[][] = [];
const REPORT_ID = "3f0c1a52-7c1e-4c0a-9a53-0d3c8a2b6e11";
const REPORT = {
  id: REPORT_ID,
  reporterUserId: "user_ana",
  reportedUserId: "user_ben",
  reportedName: "Ben Synthetic",
  reason: "harassment",
  details: "SENTINEL-DETAILS will not stop inviting me",
  sharedMoments: [{ title: "SENTINEL-MOMENT", startsAt: "2026-12-28T00:00:00.000Z" }],
  sentAt: "2026-12-27T00:00:00.000Z",
  reviewedAt: null,
};

beforeEach(async () => {
  vi.clearAllMocks();
  logged.length = 0;
  vi.stubEnv("CLERK_SECRET_KEY", "configured");
  vi.stubEnv("ADMIN_EMAILS", "");
  mock.auth = { userId: "user_admin", orgRole: null };
  mock.metadata = { role: "admin" };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const record = (...args: unknown[]) => void logged.push(args);
    (req as unknown as { log: unknown }).log = { info: record, error: record, warn: record };
    next();
  });
  app.use(router);
  server = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});

afterEach(async () => {
  vi.unstubAllEnvs();
  if (server?.listening)
    await new Promise<void>((resolve) => server.close(() => resolve()));
});

const call = (path: string, method = "GET") => fetch(base + path, { method });
const ROUTES: Array<[string, string]> = [
  ["/admin/circle-reports", "GET"],
  [`/admin/circle-reports/${REPORT_ID}/reviewed`, "POST"],
];

describe("Circle reports for review", () => {
  it("refuses a visitor who is not signed in", async () => {
    mock.auth = { userId: null, orgRole: null };
    for (const [path, method] of ROUTES) expect((await call(path, method)).status).toBe(401);
    expect(mock.list).not.toHaveBeenCalled();
    expect(mock.mark).not.toHaveBeenCalled();
  });

  it("refuses a signed-in member who is not an admin, including the people in the report", async () => {
    mock.metadata = {};
    for (const userId of ["user_ana", "user_ben", "user_someone"]) {
      mock.auth = { userId, orgRole: null };
      for (const [path, method] of ROUTES)
        expect((await call(path, method)).status, `${userId} ${method} ${path}`).toBe(403);
    }
    expect(mock.list).not.toHaveBeenCalled();
    expect(mock.mark).not.toHaveBeenCalled();
  });

  it("gives an admin the waiting reports by default, never cached", async () => {
    mock.list.mockResolvedValue([REPORT]);
    const response = await call("/admin/circle-reports");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ reports: [REPORT] });
    expect(mock.list).toHaveBeenCalledWith({ include: "waiting", limit: 50 });
  });

  it("takes include=all and a limit, and refuses anything else", async () => {
    mock.list.mockResolvedValue([]);
    await call("/admin/circle-reports?include=all&limit=200");
    expect(mock.list).toHaveBeenLastCalledWith({ include: "all", limit: 200 });
    for (const query of ["include=mine", "limit=0", "limit=201", "limit=lots"])
      expect((await call(`/admin/circle-reports?${query}`)).status, query).toBe(400);
    expect(mock.list).toHaveBeenCalledTimes(1);
  });

  it("marks a report as read, and says so only when there is such a report", async () => {
    mock.mark.mockResolvedValueOnce(true);
    const done = await call(`/admin/circle-reports/${REPORT_ID}/reviewed`, "POST");
    expect([done.status, await done.json()]).toEqual([200, { reviewed: REPORT_ID }]);
    expect(mock.mark).toHaveBeenCalledWith(REPORT_ID);
    mock.mark.mockResolvedValueOnce(false);
    expect((await call(`/admin/circle-reports/${REPORT_ID}/reviewed`, "POST")).status).toBe(404);
    // Not an id at all: never reaches the database.
    expect((await call("/admin/circle-reports/not-an-id/reviewed", "POST")).status).toBe(404);
    expect(mock.mark).toHaveBeenCalledTimes(2);
  });

  it("says plainly when the report table is not installed", async () => {
    mock.list.mockRejectedValueOnce(new CircleSafetyError("circle_safety_unavailable", 503));
    const response = await call("/admin/circle-reports");
    expect([response.status, await response.json()]).toEqual([503, { error: "circle_safety_unavailable" }]);
  });

  it("logs a count or an id, never what a report says", async () => {
    mock.list.mockResolvedValue([REPORT]);
    mock.mark.mockResolvedValue(true);
    await call("/admin/circle-reports");
    await call(`/admin/circle-reports/${REPORT_ID}/reviewed`, "POST");
    mock.list.mockRejectedValueOnce(new Error("SENTINEL-DETAILS in an error"));
    await call("/admin/circle-reports");
    const text = JSON.stringify(logged);
    expect(logged.length).toBe(3);
    for (const secret of ["SENTINEL", "user_ana", "user_ben", "Ben Synthetic", "harassment"])
      expect(text).not.toContain(secret);
  });
});
