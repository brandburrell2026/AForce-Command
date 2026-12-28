/**
 * Beta Sprint 004 — a stored Clutch flag is revalidated before it grants anything.
 *
 * THE DEFECT THESE PIN. Sprint 003 made turning Clutch ON need a Clutch plan.
 * It did nothing for a row that was already on, or for a member whose plan was
 * later canceled, paused or downgraded: the stored `clutchActive = true` kept
 * earning the `/confirm` decay boost and kept reaching the client's engine in
 * every state response and socket push, for as long as the row said so.
 *
 * WHAT IS PROVEN HERE
 *   1. Revocation: a stored flag with a plan that no longer grants Clutch
 *      earns nothing.
 *   2. Lookup failure: fails closed, and never fails the member's request.
 *   3. Records preserved: nothing is written to clear the flag, and the
 *      confirmation is still saved.
 *   4. Isolation: a member whose flag is off never reaches the resolver and
 *      gets exactly the row that was stored.
 *
 * Offline and synthetic, with no listening socket: requests are dispatched
 * straight into the real Express routers. The entitlement resolver, the state
 * helpers, the socket hub and the database are mocked at the module boundary.
 * No network, no database, no real identity. The Clerk variable is a
 * placeholder so the checks take their enforcing branch.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express, { type IRouter } from "express";
import http from "node:http";
import { Socket } from "node:net";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const resolveEntitlementMock = vi.fn();
vi.mock("../../../lib/entitlementResolver", () => ({
  resolveEntitlement: (...args: unknown[]) => resolveEntitlementMock(...args),
  ACTIVE_STATUSES: new Set(["active", "trialing", "past_due"]),
}));
vi.mock("../../../lib/logger", () => ({
  logger: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} },
}));
vi.mock("../../../lib/whoopForegroundRefresh", () => ({
  triggerWhoopRefreshIfStale: () => undefined,
}));

const publishMock = vi.fn();
vi.mock("../../../lib/aforceHub", () => ({
  publish: (...args: unknown[]) => publishMock(...args),
}));

/** The member's stored row. Tests set it; nothing in the code under test may. */
const BOOST = new Date("2026-12-28T12:10:00.000Z");
const stored: Record<string, unknown> = {};
function setStored(clutchActive: boolean) {
  for (const k of Object.keys(stored)) delete stored[k];
  Object.assign(stored, {
    userId: "member_a",
    energyState: "steady",
    language: "en",
    clutchActive,
    clutchDecayBoostUntil: clutchActive ? BOOST : null,
  });
}

/** Every write the routes attempted, so "nothing cleared the flag" is checkable. */
const writes: Array<Record<string, unknown>> = [];
let confirmation: Record<string, unknown> | null = null;

vi.mock("../../../lib/aforceState", () => ({
  DEFAULT_USER_ID: "default",
  getUserState: async () => ({ ...stored }),
  updateUserState: async (_userId: string, patch: Record<string, unknown>) => {
    writes.push(patch);
    return { ...stored, ...patch };
  },
}));

vi.mock("@workspace/db", () => {
  const tx = {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ ...stored }] }) }) }),
    update: () => ({
      set: (patch: Record<string, unknown>) => {
        writes.push(patch);
        return { where: () => ({ returning: async () => [{ ...stored, ...patch }] }) };
      },
    }),
    insert: () => ({
      values: async (values: Record<string, unknown>) => {
        confirmation = values;
      },
    }),
  };
  return {
    db: { transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) },
    aforceConfirmations: {},
    aforceAchievements: {},
    aforceUserState: { userId: "user_id" },
  };
});

const ENV = ["NODE_ENV", "CLERK_SECRET_KEY"] as const;
let prev: Record<string, string | undefined> = {};

beforeEach(() => {
  prev = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
  process.env["NODE_ENV"] = "production";
  process.env["CLERK_SECRET_KEY"] = "placeholder-not-a-key";
  resolveEntitlementMock.mockReset();
  publishMock.mockReset();
  setStored(false);
  writes.length = 0;
  confirmation = null;
});
afterEach(() => {
  for (const k of ENV) {
    if (prev[k] === undefined) delete process.env[k];
    else process.env[k] = prev[k];
  }
});

const plan = (planId: string, status = "active") => ({
  planId,
  status,
  currentPeriodEnd: null,
  stripeCustomerId: null,
});

/** Plans that do not grant Clutch right now. */
const REVOKED: Array<[string, ReturnType<typeof plan>]> = [
  ["no plan", plan("core", "none")],
  ["a consumer plan", plan("elite")],
  ["a team plan", plan("team_pro")],
  ["a Guardian plan", plan("guardian_elite")],
  ["a canceled Clutch plan", plan("clutch_elite", "canceled")],
  ["a paused Clutch plan", plan("clutch_pro", "paused")],
  ["a Clutch plan with status none", plan("clutch_starter", "none")],
  ["an unknown plan", plan("clutch_ultra")],
];
const GRANTED: Array<[string, ReturnType<typeof plan>]> = [
  ["clutch_starter", plan("clutch_starter")],
  ["clutch_pro, trialing", plan("clutch_pro", "trialing")],
  ["clutch_elite, past_due", plan("clutch_elite", "past_due")],
];

type Reply = { status: number; json: Record<string, unknown> | null };

/** Dispatch one request into a real router. No socket is opened. */
async function call(
  load: () => Promise<{ default: IRouter }>,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  userId: string | null = "member_a",
): Promise<Reply> {
  const { default: router } = await load();
  const app = express();
  app.use((req, _res, next) => {
    if (userId) (req as { userId?: string }).userId = userId;
    req.body = body;
    next();
  });
  app.use("/api/aforce", router);
  const req = new http.IncomingMessage(new Socket());
  req.method = method;
  req.url = `/api/aforce${path}`;
  req.headers = { "content-type": "application/json" };
  const res = new http.ServerResponse(req);
  return new Promise<Reply>((resolve) => {
    res.end = ((chunk?: unknown) => {
      const text = typeof chunk === "string" || Buffer.isBuffer(chunk) ? String(chunk) : "";
      resolve({ status: res.statusCode, json: text ? (JSON.parse(text) as Record<string, unknown>) : null });
      return res;
    }) as typeof res.end;
    (app as unknown as (q: http.IncomingMessage, s: http.ServerResponse) => void)(req, res);
  });
}
const status = () => import("../status");
const state = () => import("../state");
const sent = (r: Reply) => r.json?.["userState"] as Record<string, unknown>;
const tick = () => new Promise<void>((r) => setImmediate(r));
const clutchWrites = () => writes.filter((w) => "clutchActive" in w);

// ─── The decision itself ───────────────────────────────────────────────────────
describe("revalidateStoredClutch", () => {
  it.each([[false], [undefined], [null], ["true"], [1], [{}]])(
    "does not look anything up when the stored flag is %j",
    async (value) => {
      const { revalidateStoredClutch } = await import("../../../lib/clutchRevalidation");
      expect(await revalidateStoredClutch("member_a", value)).toBe("not_stored");
      expect(resolveEntitlementMock).not.toHaveBeenCalled();
    },
  );

  it.each(GRANTED)("keeps Clutch in effect for %s", async (_name, resolved) => {
    resolveEntitlementMock.mockResolvedValue(resolved);
    const { revalidateStoredClutch, clutchInEffect } = await import("../../../lib/clutchRevalidation");
    const outcome = await revalidateStoredClutch("member_a", true);
    expect(outcome).toBe("entitled");
    expect(clutchInEffect(outcome)).toBe(true);
    expect(resolveEntitlementMock).toHaveBeenCalledWith("member_a");
  });

  it.each(REVOKED)("withholds Clutch from a member with %s", async (_name, resolved) => {
    resolveEntitlementMock.mockResolvedValue(resolved);
    const { revalidateStoredClutch, clutchInEffect } = await import("../../../lib/clutchRevalidation");
    const outcome = await revalidateStoredClutch("member_a", true);
    expect(outcome).toBe("revoked");
    expect(clutchInEffect(outcome)).toBe(false);
  });

  it.each([
    ["the lookup rejects", () => resolveEntitlementMock.mockRejectedValue(new Error("db down"))],
    ["the lookup throws", () => resolveEntitlementMock.mockImplementation(() => { throw new Error("boom"); })],
    ["the lookup returns nothing", () => resolveEntitlementMock.mockResolvedValue(undefined)],
  ])("fails closed and does not throw when %s", async (_name, arrange) => {
    arrange();
    const { revalidateStoredClutch, clutchInEffect } = await import("../../../lib/clutchRevalidation");
    const outcome = await revalidateStoredClutch("member_a", true);
    expect(outcome).toBe("unavailable");
    expect(clutchInEffect(outcome)).toBe(false);
  });

  it.each([[undefined], [""], ["default"]])(
    "withholds Clutch with no lookup when the member is %j",
    async (userId) => {
      const { revalidateStoredClutch } = await import("../../../lib/clutchRevalidation");
      expect(await revalidateStoredClutch(userId, true)).toBe("no_member");
      expect(resolveEntitlementMock).not.toHaveBeenCalled();
    },
  );

  it("trusts the stored flag only on a development server with no Clerk, like the turn-on gate", async () => {
    const { revalidateStoredClutch } = await import("../../../lib/clutchRevalidation");
    process.env["NODE_ENV"] = "development";
    delete process.env["CLERK_SECRET_KEY"];
    expect(await revalidateStoredClutch("default", true)).toBe("entitled");
    expect(resolveEntitlementMock).not.toHaveBeenCalled();

    // Production without Clerk, and development with Clerk, both enforce.
    process.env["NODE_ENV"] = "production";
    expect(await revalidateStoredClutch("default", true)).toBe("no_member");
    process.env["NODE_ENV"] = "development";
    process.env["CLERK_SECRET_KEY"] = "placeholder-not-a-key";
    resolveEntitlementMock.mockResolvedValue(plan("core", "none"));
    expect(await revalidateStoredClutch("member_a", true)).toBe("revoked");
  });
});

describe("presentUserState", () => {
  it("never changes the row it was given", async () => {
    resolveEntitlementMock.mockResolvedValue(plan("core", "none"));
    const { presentUserState } = await import("../../../lib/clutchRevalidation");
    const row = { userId: "member_a", clutchActive: true, clutchDecayBoostUntil: BOOST, ozConsumedToday: 40 };
    const snapshot = structuredClone(row);
    const out = await presentUserState("member_a", row);
    expect(row).toEqual(snapshot);
    expect(out).not.toBe(row);
    expect(out).toEqual({ ...snapshot, clutchActive: false, clutchDecayBoostUntil: null });
  });

  it("returns the very same row when the flag is off or the plan still grants Clutch", async () => {
    const { presentUserState } = await import("../../../lib/clutchRevalidation");
    const off = { userId: "member_a", clutchActive: false, clutchDecayBoostUntil: BOOST };
    expect(await presentUserState("member_a", off)).toBe(off);
    expect(resolveEntitlementMock).not.toHaveBeenCalled();

    resolveEntitlementMock.mockResolvedValue(plan("clutch_pro"));
    const on = { userId: "member_a", clutchActive: true, clutchDecayBoostUntil: BOOST };
    expect(await presentUserState("member_a", on)).toBe(on);
  });

  it("looks a row up once, however many times it is presented", async () => {
    resolveEntitlementMock.mockResolvedValue(plan("clutch_pro"));
    const { presentUserState } = await import("../../../lib/clutchRevalidation");
    const row = { userId: "member_a", clutchActive: true };
    const first = await presentUserState("member_a", row);
    await presentUserState("member_a", first);
    await presentUserState("member_a", first);
    expect(resolveEntitlementMock).toHaveBeenCalledTimes(1);
  });

  it("does not let one member's answer stand in for another's", async () => {
    const { presentUserState } = await import("../../../lib/clutchRevalidation");
    resolveEntitlementMock.mockImplementation(async (userId: string) =>
      userId === "member_a" ? plan("clutch_pro") : plan("core", "none"),
    );
    const a = await presentUserState("member_a", { userId: "member_a", clutchActive: true });
    const b = await presentUserState("member_b", { userId: "member_b", clutchActive: true });
    expect(a.clutchActive).toBe(true);
    expect(b.clutchActive).toBe(false);
  });

  it("passes through values that are not rows", async () => {
    const { presentUserState } = await import("../../../lib/clutchRevalidation");
    expect(await presentUserState("member_a", null)).toBeNull();
    expect(await presentUserState("member_a", undefined)).toBeUndefined();
  });
});

// ─── POST /confirm — the decay boost ───────────────────────────────────────────
describe("POST /aforce/confirm — the stored flag is revalidated before the boost", () => {
  it.each(REVOKED)("gives no boost to a stored flag backed by %s", async (_name, resolved) => {
    setStored(true);
    resolveEntitlementMock.mockResolvedValue(resolved);
    const r = await call(status, "POST", "/confirm", { followed: false });
    expect(r.status).toBe(200);
    expect(writes).toHaveLength(1);
    expect(writes[0]).not.toHaveProperty("clutchDecayBoostUntil");
    // The confirmation itself is still recorded, and scored as before.
    expect(writes[0]).toMatchObject({ confirmationDelta: -3 });
    expect(confirmation).toMatchObject({ userId: "member_a", followed: false, inClutch: false });
    // Records preserved: nothing tried to clear the stored flag.
    expect(clutchWrites()).toHaveLength(0);
    expect(stored["clutchActive"]).toBe(true);
    // And the state handed back carries no Clutch.
    expect(sent(r)).toMatchObject({ clutchActive: false, clutchDecayBoostUntil: null });
  });

  it("gives no boost, and still answers 200, when the plan lookup fails", async () => {
    setStored(true);
    resolveEntitlementMock.mockRejectedValue(new Error("db down"));
    const r = await call(status, "POST", "/confirm", { followed: false, inClutch: true });
    expect(r.status).toBe(200);
    expect(writes[0]).not.toHaveProperty("clutchDecayBoostUntil");
    expect(writes[0]).toMatchObject({ confirmationDelta: -3 });
    expect(confirmation).toMatchObject({ followed: false, inClutch: false });
    expect(clutchWrites()).toHaveLength(0);
    expect(sent(r)).toMatchObject({ clutchActive: false, clutchDecayBoostUntil: null });
  });

  it.each(GRANTED)("still gives the boost for %s", async (_name, resolved) => {
    setStored(true);
    resolveEntitlementMock.mockResolvedValue(resolved);
    const r = await call(status, "POST", "/confirm", { followed: false });
    expect(r.status).toBe(200);
    expect(writes[0]?.["clutchDecayBoostUntil"]).toBeInstanceOf(Date);
    expect(confirmation).toMatchObject({ inClutch: true });
    expect(sent(r)).toMatchObject({ clutchActive: true });
    // One plan read covers both the decision and the answer.
    expect(resolveEntitlementMock).toHaveBeenCalledTimes(1);
  });

  it("gives no boost when there is no signed-in member, without a lookup", async () => {
    setStored(true);
    const r = await call(status, "POST", "/confirm", { followed: false }, null);
    expect(r.status).toBe(200);
    expect(writes[0]).not.toHaveProperty("clutchDecayBoostUntil");
    expect(confirmation).toMatchObject({ inClutch: false });
    expect(resolveEntitlementMock).not.toHaveBeenCalled();
  });

  it("a followed confirmation is unchanged either way", async () => {
    setStored(true);
    resolveEntitlementMock.mockResolvedValue(plan("core", "none"));
    const r = await call(status, "POST", "/confirm", { followed: true });
    expect(r.status).toBe(200);
    expect(writes[0]).toMatchObject({ confirmationDelta: 3 });
    expect(writes[0]).not.toHaveProperty("clutchDecayBoostUntil");
    expect(confirmation).toMatchObject({ followed: true, inClutch: false });
  });

  it("never reaches the resolver for a member whose flag is off", async () => {
    resolveEntitlementMock.mockRejectedValue(new Error("must not be called"));
    const r = await call(status, "POST", "/confirm", { followed: false });
    expect(r.status).toBe(200);
    expect(resolveEntitlementMock).not.toHaveBeenCalled();
    expect(confirmation).toMatchObject({ followed: false, inClutch: false });
    expect(sent(r)).toMatchObject({ clutchActive: false, confirmationDelta: -3 });
  });
});

// ─── Every state the server sends ──────────────────────────────────────────────
const STATE_ROUTES: Array<[string, "GET" | "POST", () => Promise<{ default: IRouter }>, string, unknown]> = [
  ["GET /state", "GET", state, "/state", undefined],
  ["POST /energy", "POST", status, "/energy", { energyState: "low" }],
  ["POST /signals", "POST", status, "/signals", { symptoms: ["cramp"] }],
  ["POST /urine", "POST", status, "/urine", { urineSignal: 4 }],
  ["POST /checkin", "POST", status, "/checkin", {}],
  ["POST /language", "POST", status, "/language", { language: "es" }],
];

describe.each(STATE_ROUTES)("%s — the state sent to the client", (_name, method, load, path, body) => {
  it("carries no Clutch when the plan was revoked, and clears nothing", async () => {
    setStored(true);
    resolveEntitlementMock.mockResolvedValue(plan("clutch_pro", "canceled"));
    const r = await call(load, method, path, body);
    expect(r.status).toBe(200);
    expect(sent(r)).toMatchObject({ userId: "member_a", clutchActive: false, clutchDecayBoostUntil: null });
    expect(clutchWrites()).toHaveLength(0);
    expect(stored["clutchActive"]).toBe(true);
  });

  it("carries no Clutch, and still answers 200, when the plan lookup fails", async () => {
    setStored(true);
    resolveEntitlementMock.mockRejectedValue(new Error("db down"));
    const r = await call(load, method, path, body);
    expect(r.status).toBe(200);
    expect(sent(r)).toMatchObject({ clutchActive: false, clutchDecayBoostUntil: null });
    expect(clutchWrites()).toHaveLength(0);
  });

  it("keeps Clutch when the plan still grants it", async () => {
    setStored(true);
    resolveEntitlementMock.mockResolvedValue(plan("clutch_elite"));
    const r = await call(load, method, path, body);
    expect(r.status).toBe(200);
    expect(sent(r)).toMatchObject({ clutchActive: true, clutchDecayBoostUntil: BOOST.toISOString() });
  });

  it("is untouched, with no lookup, for a member whose flag is off", async () => {
    resolveEntitlementMock.mockRejectedValue(new Error("must not be called"));
    const r = await call(load, method, path, body);
    expect(r.status).toBe(200);
    expect(resolveEntitlementMock).not.toHaveBeenCalled();
    expect(sent(r)).toMatchObject({ userId: "member_a", clutchActive: false, energyState: method === "POST" && path === "/energy" ? "low" : "steady" });
  });
});

describe("the socket push", () => {
  it("sends the revalidated state, not the stored row", async () => {
    setStored(true);
    resolveEntitlementMock.mockResolvedValue(plan("core", "none"));
    await call(status, "POST", "/energy", { energyState: "low" });
    await tick();
    expect(publishMock).toHaveBeenCalledTimes(1);
    const [userId, payload] = publishMock.mock.calls[0] as [string, { type: string; userState: Record<string, unknown> }];
    expect(userId).toBe("member_a");
    expect(payload.type).toBe("state");
    expect(payload.userState).toMatchObject({ clutchActive: false, clutchDecayBoostUntil: null, energyState: "low" });
    // One plan read served both the response and the push.
    expect(resolveEntitlementMock).toHaveBeenCalledTimes(1);
  });

  it("revalidates a row no route checked first", async () => {
    resolveEntitlementMock.mockRejectedValue(new Error("db down"));
    const { broadcastState } = await import("../shared");
    broadcastState("member_a", { userId: "member_a", clutchActive: true, clutchDecayBoostUntil: BOOST });
    await tick();
    expect(publishMock).toHaveBeenCalledTimes(1);
    expect((publishMock.mock.calls[0] as [string, { userState: unknown }])[1].userState).toMatchObject({
      clutchActive: false,
      clutchDecayBoostUntil: null,
    });
  });

  it("pushes the stored row as is, with no lookup, when the flag is off", async () => {
    const { broadcastState } = await import("../shared");
    const row = { userId: "member_a", clutchActive: false, ozConsumedToday: 12 };
    broadcastState("member_a", row);
    await tick();
    expect(resolveEntitlementMock).not.toHaveBeenCalled();
    expect((publishMock.mock.calls[0] as [string, { userState: unknown }])[1].userState).toBe(row);
  });
});

// ─── POST /flags is unchanged ──────────────────────────────────────────────────
describe("POST /aforce/flags — Sprint 003 behaviour is kept", () => {
  it("still lets a member with a revoked plan turn the stored flag off", async () => {
    setStored(true);
    resolveEntitlementMock.mockResolvedValue(plan("core", "none"));
    const r = await call(status, "POST", "/flags", { clutchActive: false });
    expect(r.status).toBe(200);
    expect(writes).toEqual([{ clutchActive: false }]);
    expect(resolveEntitlementMock).not.toHaveBeenCalled();
  });

  it("still refuses to turn it on without a plan", async () => {
    resolveEntitlementMock.mockResolvedValue(plan("core", "none"));
    const r = await call(status, "POST", "/flags", { clutchActive: true });
    expect(r.status).toBe(403);
    expect(writes).toHaveLength(0);
  });

  it("still answers 503 for turning it on when the plan lookup fails", async () => {
    resolveEntitlementMock.mockRejectedValue(new Error("db down"));
    const r = await call(status, "POST", "/flags", { clutchActive: true });
    expect(r.status).toBe(503);
    expect(writes).toHaveLength(0);
  });
});

// ─── Source law: no route hands out a stored row unchecked ─────────────────────
describe("every aforce route sends state through the revalidation", () => {
  const routesDir = join(dirname(fileURLToPath(import.meta.url)), "..");
  const sources = readdirSync(routesDir)
    .filter((f) => f.endsWith(".ts"))
    .map((f) => [f, readFileSync(join(routesDir, f), "utf8")] as const);

  it("finds the route files", () => {
    expect(sources.map(([f]) => f)).toEqual(expect.arrayContaining(["state.ts", "status.ts", "intake.ts", "social.ts", "shared.ts"]));
  });

  it.each(sources)("%s never puts an unchecked row under `userState`", (_file, src) => {
    // `userState: something` is how a raw row would be emitted. Every emit
    // uses the shorthand `{ userState }` on a variable assigned below.
    expect(src.match(/\buserState\s*:\s*(?!z\.|Record|unknown|\{)[A-Za-z_.]+\s*[,})]/g) ?? []).toEqual([]);
    const assignments = src.match(/const userState\s*=[^;]*;/g) ?? [];
    for (const a of assignments) {
      expect(a).toMatch(/presentUserState\(|applyClutchRevalidation\(/);
    }
    if (/\{\s*(?:[a-z]+:\s*[a-z]+,\s*)?userState\b/.test(src) && _file !== "shared.ts") {
      expect(assignments.length).toBeGreaterThan(0);
    }
  });

  it("the hub is only published to from the checked broadcast", () => {
    const callers = sources.filter(([, src]) => /\bpublish\(/.test(src)).map(([f]) => f);
    expect(callers).toEqual(["shared.ts"]);
    const shared = sources.find(([f]) => f === "shared.ts")![1];
    expect(shared).toMatch(/presentUserState\(userId, row\)\.then\(/);
  });

  it("the revalidation module has no way to write", () => {
    const lib = readFileSync(join(routesDir, "..", "..", "lib", "clutchRevalidation.ts"), "utf8");
    expect(lib).not.toMatch(/@workspace\/db|\.update\(|\.insert\(|\.delete\(|updateUserState/);
  });
});
