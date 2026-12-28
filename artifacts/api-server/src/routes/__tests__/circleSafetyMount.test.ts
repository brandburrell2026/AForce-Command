/**
 * Wiring for Circle block and report (SS-08, F-S6): the routes are really
 * mounted where the app will call them, the membership kill switch does not
 * take them away, and the admin snapshot carries the unread count.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import { readFileSync } from "node:fs";

const mock = vi.hoisted(() => ({
  block: vi.fn(),
  waiting: vi.fn(),
}));

vi.mock("@clerk/express", () => ({
  getAuth: () => ({ userId: "user_ana" }),
  clerkClient: {},
}));
vi.mock("../../middlewares/requireFounder", () => ({
  requireFounder: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../../lib/circleSafety", async (original) => ({
  ...(await original<typeof import("../../lib/circleSafety")>()),
  blockMember: mock.block,
  countReportsWaiting: mock.waiting,
}));

import circleRouter from "../circle";
import adminMetricsRouter from "../adminMetrics";

let server: http.Server;
let base: string;

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv("CLERK_SECRET_KEY", "configured");
  // The caller is a pilot member; containment has its own test file.
  vi.stubEnv("CIRCLE_PILOT_MEMBER_IDS", "user_ana");
  const app = express();
  app.use(express.json());
  app.use("/api/circle", circleRouter);
  app.use("/api", adminMetricsRouter);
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

const block = () =>
  fetch(`${base}/api/circle/blocks`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ memberUserId: "user_ben" }),
  });

describe("Circle safety wiring", () => {
  it("block is reachable under /api/circle", async () => {
    mock.block.mockResolvedValue({ block: { userId: "user_ben" }, created: true });
    expect((await block()).status).toBe(201);
    expect(mock.block).toHaveBeenCalledWith("user_ana", "user_ben");
  });

  it("stays reachable when Circle invitations are switched off", async () => {
    vi.stubEnv("CIRCLE_MEMBERSHIP_ENABLED", "false");
    mock.block.mockResolvedValue({ block: { userId: "user_ben" }, created: true });
    expect((await fetch(`${base}/api/circle/members`)).status).toBe(503);
    expect((await block()).status).toBe(201);
  });

  it("the review routes are mounted on the API", () => {
    const index = readFileSync(new URL("../index.ts", import.meta.url), "utf8");
    expect(index).toContain('import circleReportsAdminRouter from "./circleReportsAdmin";');
    expect(index).toContain("router.use(circleReportsAdminRouter);");
  });

  it("the admin snapshot carries how many reports are unread", async () => {
    mock.waiting.mockResolvedValue(3);
    const body = await (await fetch(`${base}/api/admin/metrics`)).json();
    expect(body.circleReports).toEqual({ waiting: 3 });
    expect(body.flags).toBeDefined();
  });

  it("the admin snapshot does not wait on a slow count", async () => {
    mock.waiting.mockReturnValue(new Promise(() => {}));
    const started = Date.now();
    const body = await (await fetch(`${base}/api/admin/metrics`)).json();
    expect(body.circleReports).toEqual({ waiting: null });
    expect(Date.now() - started).toBeLessThan(4_000);
  });

  it("the admin snapshot still answers when the count cannot be read", async () => {
    mock.waiting.mockRejectedValue(new Error("table missing"));
    const response = await fetch(`${base}/api/admin/metrics`);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.circleReports).toEqual({ waiting: null });
    expect(body.flags).toBeDefined();
  });
});
