/**
 * Sprint 006 — Circle containment at the server.
 *
 * Circle membership, invitations and sharing are an internal pilot. The app
 * hides them in an outside build, but a hidden screen is not a boundary, so
 * the router itself refuses every account that is not on the explicit pilot
 * list (`CIRCLE_PILOT_MEMBER_IDS`).
 *
 * Offline and synthetic: the real router and the real gate run over a local
 * HTTP server, with Clerk and every Circle library function mocked. Nothing
 * here reads a database, a network or a secret. The ids are made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";

const mock = vi.hoisted(() => ({
  auth: { userId: "user_pilotA" } as {
    userId: string | null;
    sessionClaims?: Record<string, unknown> | null;
  } | null,
  throwOnAuth: false,
  db: vi.fn(),
  createInvitation: vi.fn(),
  acceptInvitation: vi.fn(),
  listInvitations: vi.fn(),
  revokeInvitation: vi.fn(),
  removeMembership: vi.fn(),
  listSharingGrants: vi.fn(),
  updateSharingGrant: vi.fn(),
  readCircleActivity: vi.fn(),
  listIncomingMomentShares: vi.fn(),
  shareMoment: vi.fn(),
  revokeMomentShare: vi.fn(),
  circleSafetyAvailable: vi.fn(),
  listBlocks: vi.fn(),
  blockMember: vi.fn(),
  unblockMember: vi.fn(),
  reportMember: vi.fn(),
}));

vi.mock("@clerk/express", () => ({
  getAuth: () => {
    if (mock.throwOnAuth) throw new Error("clerk middleware not mounted");
    return mock.auth;
  },
}));

// Any database touch is recorded, so "denied before any read" is provable.
vi.mock("@workspace/db", async (original) => {
  const chain: any = {};
  for (const step of ["from", "where", "set", "values", "limit", "returning"])
    chain[step] = () => chain;
  chain.orderBy = async () => [];
  chain.then = (resolve: (rows: unknown[]) => void) => resolve([]);
  const touch = (kind: string) => () => {
    mock.db(kind);
    return chain;
  };
  return {
    ...(await original<typeof import("@workspace/db")>()),
    db: {
      select: touch("select"),
      insert: touch("insert"),
      update: touch("update"),
      delete: touch("delete"),
      transaction: touch("transaction"),
      execute: touch("execute"),
    },
  };
});
vi.mock("../../lib/circleMembership", async (original) => ({
  ...(await original<typeof import("../../lib/circleMembership")>()),
  createInvitation: mock.createInvitation,
  acceptInvitation: mock.acceptInvitation,
  listInvitations: mock.listInvitations,
  revokeInvitation: mock.revokeInvitation,
  removeMembership: mock.removeMembership,
}));
vi.mock("../../lib/circleSharing", async (original) => ({
  ...(await original<typeof import("../../lib/circleSharing")>()),
  listSharingGrants: mock.listSharingGrants,
  updateSharingGrant: mock.updateSharingGrant,
  readCircleActivity: mock.readCircleActivity,
}));
vi.mock("../../lib/circleMoments", async (original) => ({
  ...(await original<typeof import("../../lib/circleMoments")>()),
  listIncomingMomentShares: mock.listIncomingMomentShares,
  shareMoment: mock.shareMoment,
  revokeMomentShare: mock.revokeMomentShare,
}));
vi.mock("../../lib/circleSafety", async (original) => ({
  ...(await original<typeof import("../../lib/circleSafety")>()),
  circleSafetyAvailable: mock.circleSafetyAvailable,
  listBlocks: mock.listBlocks,
  blockMember: mock.blockMember,
  unblockMember: mock.unblockMember,
  reportMember: mock.reportMember,
}));

import circleRouter from "../circle";
import {
  CIRCLE_PILOT_DENIED,
  parseCirclePilotMemberIds,
  resolveCirclePilotDecision,
} from "../../lib/circlePilotAccess";

const PILOT_A = "user_pilotA";
const PILOT_B = "user_pilotB";
const OUTSIDE = "user_outsideTester";
const CODE = "A".repeat(43);

const LIBRARY_MOCKS = [
  "createInvitation",
  "acceptInvitation",
  "listInvitations",
  "revokeInvitation",
  "removeMembership",
  "listSharingGrants",
  "updateSharingGrant",
  "readCircleActivity",
  "listIncomingMomentShares",
  "shareMoment",
  "revokeMomentShare",
  "circleSafetyAvailable",
  "listBlocks",
  "blockMember",
  "unblockMember",
  "reportMember",
] as const;

/** Every non-DELETE Circle route, with a body that would otherwise succeed. */
const GATED: ReadonlyArray<readonly [string, string, unknown?]> = [
  // membership and invitations
  ["GET", "/members"],
  ["GET", "/invitations"],
  ["POST", "/invitations", { displayName: "Outside Tester" }],
  ["POST", "/invitations/accept", { displayName: "Outside Tester", code: CODE }],
  // Moment sharing
  ["GET", "/moment-shares"],
  [
    "POST",
    "/moment-shares",
    {
      memberUserId: PILOT_A,
      momentId: "moment_1",
      title: "Dinner",
      startsAt: "2026-12-28T19:00:00.000Z",
    },
  ],
  // legacy score/state sharing and activity
  ["GET", "/sharing"],
  ["PUT", `/sharing/${PILOT_A}`, { fields: [], expectedVersion: 0 }],
  ["GET", "/activity"],
  // safety
  ["GET", "/safety/status"],
  ["GET", "/blocks"],
  ["POST", "/blocks", { memberUserId: PILOT_A }],
  [
    "POST",
    "/reports",
    { memberUserId: PILOT_A, reason: "other", requestId: "request_0001" },
  ],
  // legacy reads and writes
  ["GET", "/"],
  ["GET", "/pending"],
  ["GET", "/feed"],
  ["GET", "/challenges"],
  ["GET", "/notifications"],
  ["POST", `/users/${PILOT_A}/status`, { status: "active" }],
  ["POST", `/users/${PILOT_A}/group`, { group: "friends" }],
  ["POST", "/challenges/ch_1/accept"],
  ["POST", "/notifications/n1/read"],
];

let server: http.Server;
let base: string;

async function call(method: string, path: string, body?: unknown) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: response.status,
    cache: response.headers.get("cache-control"),
    json: await response.json().catch(() => undefined),
  };
}

function nothingRan() {
  for (const name of LIBRARY_MOCKS) expect(mock[name], name).not.toHaveBeenCalled();
  expect(mock.db).not.toHaveBeenCalled();
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv("CLERK_SECRET_KEY", "configured");
  vi.stubEnv("CIRCLE_MEMBERSHIP_ENABLED", "true");
  vi.stubEnv("CIRCLE_PILOT_MEMBER_IDS", `${PILOT_A}, ${PILOT_B}`);
  mock.auth = { userId: PILOT_A };
  mock.throwOnAuth = false;
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as any).log = { error: () => {}, debug: () => {} };
    next();
  });
  app.use("/api/circle", circleRouter);
  server = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  base = `http://127.0.0.1:${(server.address() as any).port}/api/circle`;
});

afterEach(async () => {
  vi.unstubAllEnvs();
  if (server?.listening)
    await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("an outside tester (signed in, not on the pilot list)", () => {
  beforeEach(() => {
    mock.auth = { userId: OUTSIDE };
  });

  it.each(GATED)("%s %s is refused before anything runs", async (method, path, body) => {
    const response = await call(method, path, body);
    expect(response.status).toBe(403);
    expect(response.json).toEqual({ error: CIRCLE_PILOT_DENIED });
    expect(response.cache).toBe("private, no-store");
    nothingRan();
  });

  it("cannot redeem a pilot member's invitation code", async () => {
    mock.acceptInvitation.mockResolvedValue({ memberUserId: PILOT_A });
    const response = await call("POST", "/invitations/accept", {
      displayName: "Outside Tester",
      code: CODE,
    });
    expect(response.status).toBe(403);
    expect(mock.acceptInvitation).not.toHaveBeenCalled();
  });

  it("is refused the same way whatever the body says", async () => {
    for (const body of [
      { displayName: "x", ownerUserId: PILOT_A },
      { displayName: "x", userId: PILOT_A, pilot: true },
      undefined,
    ]) {
      expect((await call("POST", "/invitations", body)).status).toBe(403);
    }
    nothingRan();
  });

  it("learns nothing about the list from the refusal", async () => {
    const outside = await call("GET", "/members");
    vi.stubEnv("CIRCLE_PILOT_MEMBER_IDS", "");
    const nobody = await call("GET", "/members");
    expect(outside.json).toEqual(nobody.json);
    expect(JSON.stringify(outside.json)).not.toMatch(/user_/);
  });
});

describe("fails closed when the pilot list or the caller is ambiguous", () => {
  it.each([
    ["unset", undefined],
    ["empty", ""],
    ["blank entries", " , ,"],
    ["a wildcard", "*"],
    ["the word true", "true"],
    ["an email", "tester@example.com"],
    ["the demo identity", "default"],
    ["a different member", PILOT_B],
    ["a prefix of the caller", "user_pilot"],
    ["the caller in other casing", PILOT_A.toUpperCase()],
  ])("list is %s: a signed-in caller is refused", async (_label, list) => {
    if (list === undefined) delete process.env["CIRCLE_PILOT_MEMBER_IDS"];
    else vi.stubEnv("CIRCLE_PILOT_MEMBER_IDS", list);
    expect((await call("GET", "/members")).status).toBe(403);
    expect((await call("POST", "/invitations", { displayName: "A" })).status).toBe(403);
    nothingRan();
  });

  it("no session: refused as signed out, never served", async () => {
    mock.auth = { userId: null };
    for (const [method, path, body] of GATED) {
      expect((await call(method, path, body)).status, `${method} ${path}`).toBe(401);
    }
    nothingRan();
  });

  it("the demo identity is never a pilot member, even if someone lists it", async () => {
    vi.stubEnv("CIRCLE_PILOT_MEMBER_IDS", `default,${PILOT_A}`);
    mock.auth = { userId: "default" };
    expect((await call("GET", "/")).status).toBe(401);
    expect((await call("GET", "/members")).status).toBe(401);
    nothingRan();
  });

  it("auth not configured: nobody is a pilot member", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "");
    expect((await call("GET", "/")).status).toBe(401);
    expect((await call("GET", "/notifications")).status).toBe(401);
    nothingRan();
  });

  it("Clerk not mounted: nobody is a pilot member", async () => {
    mock.throwOnAuth = true;
    expect((await call("GET", "/")).status).toBe(401);
    expect((await call("POST", "/invitations", { displayName: "A" })).status).toBe(401);
    nothingRan();
  });

  it("uses the verified token subject, not a looser id beside it", async () => {
    mock.auth = { userId: PILOT_A, sessionClaims: { sub: OUTSIDE } };
    expect((await call("GET", "/members")).status).toBe(403);
    nothingRan();
  });

  it("the membership switch on its own admits nobody", async () => {
    mock.auth = { userId: OUTSIDE };
    vi.stubEnv("CIRCLE_MEMBERSHIP_ENABLED", "true");
    vi.stubEnv("CIRCLE_SHARING_ENABLED", "true");
    expect((await call("POST", "/invitations", { displayName: "A" })).status).toBe(403);
    nothingRan();
  });
});

describe("the internal pilot still works for a listed member", () => {
  it("invites, lists and accepts", async () => {
    mock.createInvitation.mockResolvedValue({ invitation: { id: "i1" }, code: "c" });
    mock.listInvitations.mockResolvedValue([]);
    mock.acceptInvitation.mockResolvedValue({
      memberUserId: PILOT_B,
      name: "B",
      initials: "B",
      city: null,
      group: "friends",
      status: "active",
      joinedAt: new Date("2026-12-28T00:00:00Z"),
    });
    expect((await call("POST", "/invitations", { displayName: "A" })).status).toBe(201);
    expect(mock.createInvitation).toHaveBeenCalledWith(PILOT_A, {
      displayName: "A",
      group: "friends",
    });
    expect((await call("GET", "/invitations")).status).toBe(200);
    expect(
      (await call("POST", "/invitations/accept", { displayName: "A", code: CODE })).status,
    ).toBe(200);
    expect((await call("GET", "/members")).status).toBe(200);
  });

  it("shares a Moment and reads what was shared", async () => {
    mock.shareMoment.mockResolvedValue({ id: "s1" });
    mock.listIncomingMomentShares.mockResolvedValue([]);
    const [, path, body] = GATED.find(([m, p]) => m === "POST" && p === "/moment-shares")!;
    expect((await call("POST", path, body)).status).toBe(201);
    expect((await call("GET", "/moment-shares")).status).toBe(200);
  });

  it("the second listed member is admitted too, and whitespace in the list is ignored", async () => {
    mock.auth = { userId: PILOT_B };
    mock.listInvitations.mockResolvedValue([]);
    expect((await call("GET", "/invitations")).status).toBe(200);
    expect(mock.listInvitations).toHaveBeenCalledWith(PILOT_B);
  });

  it("the membership kill switch still closes invitations for a pilot member", async () => {
    vi.stubEnv("CIRCLE_MEMBERSHIP_ENABLED", "false");
    expect((await call("POST", "/invitations", { displayName: "A" })).status).toBe(503);
    expect(mock.createInvitation).not.toHaveBeenCalled();
  });

  it("removing a member from the list closes Circle on the next request", async () => {
    mock.listInvitations.mockResolvedValue([]);
    expect((await call("GET", "/invitations")).status).toBe(200);
    vi.stubEnv("CIRCLE_PILOT_MEMBER_IDS", PILOT_B);
    expect((await call("GET", "/invitations")).status).toBe(403);
  });
});

describe("withdrawal is never held behind the pilot list", () => {
  beforeEach(() => {
    mock.auth = { userId: OUTSIDE };
  });

  it("an outside account can still take back what is its own", async () => {
    mock.removeMembership.mockResolvedValue(undefined);
    mock.revokeInvitation.mockResolvedValue(undefined);
    mock.revokeMomentShare.mockResolvedValue(undefined);
    mock.updateSharingGrant.mockResolvedValue({ fields: [] });
    mock.unblockMember.mockResolvedValue(undefined);

    expect((await call("DELETE", `/users/${PILOT_A}`)).status).toBe(200);
    expect(mock.removeMembership).toHaveBeenCalledWith(OUTSIDE, PILOT_A);
    expect((await call("DELETE", "/invitations/i1")).status).toBe(200);
    expect(mock.revokeInvitation).toHaveBeenCalledWith(OUTSIDE, "i1");
    expect((await call("DELETE", "/moment-shares/s1")).status).toBe(204);
    expect(mock.revokeMomentShare).toHaveBeenCalledWith(OUTSIDE, "s1");
    expect(
      (await call("DELETE", `/sharing/${PILOT_A}`, { expectedVersion: 0 })).status,
    ).toBe(200);
    expect(mock.updateSharingGrant).toHaveBeenCalledWith(OUTSIDE, PILOT_A, {
      expectedVersion: 0,
      fields: [],
    });
    expect((await call("DELETE", `/blocks/${PILOT_A}`)).status).toBe(204);
    expect(mock.unblockMember).toHaveBeenCalledWith(OUTSIDE, PILOT_A);
  });

  it("only ever acts as the caller; no DELETE creates or reads anything", async () => {
    await call("DELETE", `/users/${PILOT_A}`);
    await call("DELETE", "/invitations/i1");
    for (const name of [
      "createInvitation",
      "acceptInvitation",
      "listInvitations",
      "shareMoment",
      "listIncomingMomentShares",
      "listSharingGrants",
      "readCircleActivity",
      "blockMember",
      "reportMember",
      "listBlocks",
    ] as const)
      expect(mock[name], name).not.toHaveBeenCalled();
  });

  it("still needs a real signed-in account", async () => {
    mock.auth = { userId: null };
    for (const path of [
      `/users/${PILOT_A}`,
      "/invitations/i1",
      "/moment-shares/s1",
      `/sharing/${PILOT_A}`,
      `/blocks/${PILOT_A}`,
    ]) {
      expect((await call("DELETE", path, { expectedVersion: 0 })).status, path).toBe(401);
    }
    nothingRan();
  });
});

describe("pilot list parsing and decision (pure)", () => {
  it("keeps only Clerk user ids", () => {
    expect([
      ...parseCirclePilotMemberIds(
        " user_abc123 ,,*, default, true, a@b.co, user_, user_has-dash, user_ok9 ",
      ),
    ]).toEqual(["user_abc123", "user_ok9"]);
    expect(parseCirclePilotMemberIds(undefined).size).toBe(0);
  });

  it("denies unless the exact id is listed", () => {
    const list = parseCirclePilotMemberIds(PILOT_A);
    expect(resolveCirclePilotDecision({ userId: PILOT_A, pilotMemberIds: list })).toEqual({
      allowed: true,
      reason: "PILOT_MEMBER",
    });
    for (const userId of [null, undefined, ""])
      expect(resolveCirclePilotDecision({ userId, pilotMemberIds: list })).toEqual({
        allowed: false,
        reason: "NO_VERIFIED_ACCOUNT",
      });
    expect(resolveCirclePilotDecision({ userId: OUTSIDE, pilotMemberIds: list })).toEqual({
      allowed: false,
      reason: "NOT_A_PILOT_MEMBER",
    });
    expect(
      resolveCirclePilotDecision({ userId: PILOT_A, pilotMemberIds: new Set() }),
    ).toEqual({ allowed: false, reason: "PILOT_LIST_EMPTY" });
  });
});

describe("every Circle route is behind the gate", () => {
  it("the gate is mounted before any route or sub-router", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const source = readFileSync(join(__dirname, "..", "circle.ts"), "utf8");
    const gate = source.indexOf("router.use(requireCirclePilot);");
    expect(gate).toBeGreaterThan(source.indexOf("router.use(requireAuth);"));
    for (const later of [
      "router.use(circleSharingRouter);",
      "router.use(circleMomentsRouter);",
      "router.use(circleSafetyRouter);",
      "router.get(",
      "router.post(",
      "router.delete(",
    ]) {
      expect(source.indexOf(later), later).toBeGreaterThan(gate);
    }
  });

  it("the table above covers every non-DELETE route the routers declare", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const declared = new Set<string>();
    for (const file of ["circle.ts", "circleSharing.ts", "circleMoments.ts", "circleSafety.ts"]) {
      const source = readFileSync(join(__dirname, "..", file), "utf8");
      for (const match of source.matchAll(/router\.(get|post|put|patch)\(\s*"([^"]+)"/g))
        declared.add(`${match[1]!.toUpperCase()} ${match[2]}`);
    }
    const shape = (path: string) =>
      path
        .replace(/^\/users\/[^/]+/, "/users/:memberUserId")
        .replace(/^\/sharing\/[^/]+/, "/sharing/:memberUserId")
        .replace(/^\/(challenges|notifications)\/[^/]+/, "/$1/:id");
    const covered = new Set(GATED.map(([method, path]) => `${method} ${shape(path)}`));
    expect([...declared].filter((route) => !covered.has(route))).toEqual([]);
    expect(declared.size).toBeGreaterThanOrEqual(GATED.length);
  });
});
