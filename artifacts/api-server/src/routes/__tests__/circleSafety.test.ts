/**
 * Circle block and report (SS-08, F-S6) at the HTTP boundary: who may call,
 * what a body may hold, and what an answer may say. The database behaviour
 * is covered against real PostgreSQL in `lib/__tests__/circleSafety.test.ts`;
 * here the library is replaced so each rule is tested on its own.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import { readFileSync } from "node:fs";

const mock = vi.hoisted(() => ({
  userId: "ana" as string | null,
  available: vi.fn(),
  block: vi.fn(),
  unblock: vi.fn(),
  list: vi.fn(),
  report: vi.fn(),
}));

vi.mock("@clerk/express", () => ({ getAuth: () => ({ userId: mock.userId }) }));
vi.mock("../../lib/circleSafety", async (original) => ({
  ...(await original<typeof import("../../lib/circleSafety")>()),
  circleSafetyAvailable: mock.available,
  blockMember: mock.block,
  unblockMember: mock.unblock,
  listBlocks: mock.list,
  reportMember: mock.report,
}));

import router from "../circleSafety";
import { CircleSafetyError } from "../../lib/circleSafety";

let server: http.Server;
let base: string;
const logged: unknown[][] = [];
// A new member for every test: the rate limits count per member and the
// router (with its counters) is shared by the whole file.
let me = "";
let members = 0;

beforeEach(async () => {
  vi.clearAllMocks();
  logged.length = 0;
  vi.stubEnv("CLERK_SECRET_KEY", "configured");
  members += 1;
  me = `member-${members}`;
  mock.userId = me;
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

function call(path: string, method = "GET", body?: unknown) {
  return fetch(base + path, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const REPORT = {
  memberUserId: "ben",
  reason: "harassment",
  details: "SENTINEL-DETAILS will not stop inviting me",
  requestId: "request-0001",
};
const EVERY_ROUTE: Array<[string, string, unknown?]> = [
  ["/safety/status", "GET"],
  ["/blocks", "GET"],
  ["/blocks", "POST", { memberUserId: "ben" }],
  ["/blocks/ben", "DELETE"],
  ["/reports", "POST", REPORT],
];

describe("Circle safety HTTP boundary", () => {
  it("needs a real signed-in account on every route", async () => {
    mock.userId = null;
    for (const [path, method, body] of EVERY_ROUTE)
      expect((await call(path, method, body)).status, `${method} ${path}`).toBe(401);
    mock.userId = "default";
    for (const [path, method, body] of EVERY_ROUTE)
      expect((await call(path, method, body)).status, `${method} ${path}`).toBe(401);
    for (const fn of [mock.available, mock.block, mock.unblock, mock.list, mock.report])
      expect(fn).not.toHaveBeenCalled();
  });

  it("refuses everyone when sign-in cannot be verified on this server", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "");
    for (const [path, method, body] of EVERY_ROUTE)
      expect((await call(path, method, body)).status, `${method} ${path}`).toBe(503);
    expect(mock.block).not.toHaveBeenCalled();
    expect(mock.report).not.toHaveBeenCalled();
  });

  it("never lets an answer be cached", async () => {
    mock.available.mockResolvedValue(true);
    mock.list.mockResolvedValue([]);
    mock.block.mockResolvedValue({ block: {}, created: true });
    mock.report.mockResolvedValue({ report: {}, created: true });
    for (const [path, method, body] of EVERY_ROUTE)
      expect((await call(path, method, body)).headers.get("cache-control"), `${method} ${path}`).toBe(
        "private, no-store",
      );
  });

  it("says whether block and report can be used here", async () => {
    mock.available.mockResolvedValue(false);
    expect(await (await call("/safety/status")).json()).toEqual({ available: false });
    mock.available.mockResolvedValue(true);
    expect(await (await call("/safety/status")).json()).toEqual({ available: true });
  });

  it("always acts as the signed-in member, whatever the request names", async () => {
    mock.block.mockResolvedValue({ block: { userId: "ben" }, created: true });
    mock.report.mockResolvedValue({ report: { id: "r1" }, created: true });
    mock.list.mockResolvedValue([]);
    await call("/blocks", "POST", { memberUserId: "ben" });
    await call("/blocks/ben", "DELETE");
    await call("/blocks");
    await call("/reports", "POST", REPORT);
    expect(mock.block).toHaveBeenCalledWith(me, "ben");
    expect(mock.unblock).toHaveBeenCalledWith(me, "ben");
    expect(mock.list).toHaveBeenCalledWith(me);
    expect(mock.report).toHaveBeenCalledWith(me, {
      memberUserId: "ben",
      reason: "harassment",
      details: REPORT.details,
      requestKey: "request-0001",
    });
    // A body that tries to name who is acting is refused outright.
    for (const extra of [{ userId: "cy" }, { blockerUserId: "cy" }, { reporterUserId: "cy" }]) {
      expect((await call("/blocks", "POST", { memberUserId: "ben", ...extra })).status).toBe(400);
      expect((await call("/reports", "POST", { ...REPORT, ...extra })).status).toBe(400);
    }
    expect(mock.block).toHaveBeenCalledTimes(1);
    expect(mock.report).toHaveBeenCalledTimes(1);
  });

  it("answers 201 for a new block and 200 for a repeated one", async () => {
    const block = { userId: "ben", name: "Ben", blockedAt: "2026-12-27T00:00:00.000Z" };
    mock.block.mockResolvedValueOnce({ block, created: true });
    const first = await call("/blocks", "POST", { memberUserId: "ben" });
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ block });
    mock.block.mockResolvedValueOnce({ block, created: false });
    expect((await call("/blocks", "POST", { memberUserId: "ben" })).status).toBe(200);
  });

  it("refuses a block with no member, an empty one or an over-long one", async () => {
    for (const body of [{}, { memberUserId: "" }, { memberUserId: "   " }, { memberUserId: "x".repeat(257) }, []])
      expect((await call("/blocks", "POST", body)).status).toBe(400);
    expect(mock.block).not.toHaveBeenCalled();
  });

  it("unblocking answers 204 with nothing in it", async () => {
    mock.unblock.mockResolvedValue(undefined);
    const response = await call("/blocks/ben", "DELETE");
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
  });

  it("says 'report sent' only after it is saved, and tells the reporter nothing else", async () => {
    const report = { id: "r1", sentAt: "2026-12-27T00:00:00.000Z" };
    mock.report.mockResolvedValueOnce({ report, created: true });
    const first = await call("/reports", "POST", REPORT);
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ report });
    mock.report.mockResolvedValueOnce({ report, created: false });
    const again = await call("/reports", "POST", REPORT);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ report });
    // Not saved: no success answer.
    mock.report.mockRejectedValueOnce(new Error("database is down"));
    const failed = await call("/reports", "POST", REPORT);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: "circle_safety_failed" });
  });

  it("accepts only the four reasons, optional words up to 1000 characters, and a request id", async () => {
    mock.report.mockResolvedValue({ report: { id: "r1" }, created: true });
    for (const reason of ["unwanted_invites", "harassment", "impersonation", "other"])
      expect((await call("/reports", "POST", { ...REPORT, reason })).status, reason).toBe(201);
    const { details: _details, ...withoutDetails } = REPORT;
    expect((await call("/reports", "POST", withoutDetails)).status).toBe(201);
    expect(mock.report).toHaveBeenLastCalledWith(me, expect.objectContaining({ details: null }));
    // Only spaces is the same as nothing.
    expect((await call("/reports", "POST", { ...REPORT, details: "   " })).status).toBe(201);
    expect(mock.report).toHaveBeenLastCalledWith(me, expect.objectContaining({ details: null }));
    expect((await call("/reports", "POST", { ...REPORT, details: "x".repeat(1000) })).status).toBe(201);
  });

  it("refuses a report with anything else in it", async () => {
    const { requestId: _requestId, ...withoutRequestId } = REPORT;
    const { reason: _reason, ...withoutReason } = REPORT;
    for (const body of [
      { ...REPORT, reason: "made_up" },
      withoutReason,
      { ...REPORT, details: "x".repeat(1001) },
      { ...REPORT, details: 7 },
      withoutRequestId,
      { ...REPORT, requestId: "short" },
      { ...REPORT, requestId: "has spaces in it" },
      { ...REPORT, requestId: "x".repeat(65) },
      { ...REPORT, memberUserId: "" },
      { ...REPORT, severity: "high" },
    ])
      expect((await call("/reports", "POST", body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    expect(mock.report).not.toHaveBeenCalled();
  });

  it("passes the library's refusals through by code", async () => {
    mock.block.mockRejectedValueOnce(new CircleSafetyError("member_not_available", 404));
    const missing = await call("/blocks", "POST", { memberUserId: "stranger" });
    expect([missing.status, await missing.json()]).toEqual([404, { error: "member_not_available" }]);
    mock.report.mockRejectedValueOnce(new CircleSafetyError("report_limit_reached", 429));
    const limited = await call("/reports", "POST", REPORT);
    expect([limited.status, await limited.json()]).toEqual([429, { error: "report_limit_reached" }]);
    mock.list.mockRejectedValueOnce(new CircleSafetyError("circle_safety_unavailable", 503));
    const off = await call("/blocks");
    expect([off.status, await off.json()]).toEqual([503, { error: "circle_safety_unavailable" }]);
  });

  it("has no route that reads a report back", async () => {
    for (const path of ["/reports", "/reports/r1", "/reports/mine", "/blocks/ben", "/blocks/ben/reports"])
      expect((await call(path)).status, `GET ${path}`).toBe(404);
    // And the member routes cannot reach the review functions at all.
    const source = readFileSync(new URL("../circleSafety.ts", import.meta.url), "utf8");
    const imported = source.slice(source.indexOf('} from "../lib/circleSafety"') - 400, source.indexOf('} from "../lib/circleSafety"'));
    for (const reviewOnly of ["listReportsForReview", "markReportReviewed", "countReportsWaiting"])
      expect(imported).not.toContain(reviewOnly);
  });

  it("never logs who, why or the words of a report", async () => {
    mock.report.mockRejectedValueOnce(new Error("SENTINEL-DETAILS leaked through an error message"));
    mock.block.mockRejectedValueOnce(new Error("ben"));
    await call("/reports", "POST", REPORT);
    await call("/blocks", "POST", { memberUserId: "ben" });
    const text = JSON.stringify(logged);
    expect(logged.length).toBe(2);
    for (const secret of ["SENTINEL-DETAILS", "harassment", "ben", me, "request-0001"])
      expect(text).not.toContain(secret);
  });

  it("slows a member who sends reports too fast", async () => {
    mock.report.mockResolvedValue({ report: { id: "r1" }, created: true });
    const statuses: number[] = [];
    for (let i = 0; i < 12; i += 1)
      statuses.push((await call("/reports", "POST", { ...REPORT, requestId: `request-${1000 + i}` })).status);
    expect(statuses.slice(0, 10).every((status) => status === 201)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);
    expect(mock.report).toHaveBeenCalledTimes(10);
  });
});
