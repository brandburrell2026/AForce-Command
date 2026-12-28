/**
 * SS-02 — Clutch state on the server needs a server-resolved Clutch plan.
 *
 * THE DEFECT THESE PIN. `POST /aforce/flags` stored whatever `clutchActive`
 * the client sent, and `POST /aforce/confirm` OR-ed a client `inClutch` claim
 * into the server's own answer. Clutch is an enterprise capability, so any
 * signed-in member could put their server state into it by sending a body.
 *
 * Offline and synthetic: the entitlement resolver, the state helpers and the
 * database are mocked at the module boundary. No network, no database, no
 * real identity. The Clerk variable is set to a placeholder only so the gate
 * takes its enforcing branch (the same switch requireEntitlement.test.ts uses).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const resolveEntitlementMock = vi.fn();
vi.mock("../../../lib/entitlementResolver", () => ({
  resolveEntitlement: (...args: unknown[]) => resolveEntitlementMock(...args),
  ACTIVE_STATUSES: new Set(["active", "trialing", "past_due"]),
}));
vi.mock("../../../lib/logger", () => ({
  logger: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} },
}));

const updateUserStateMock = vi.fn(async (userId: string, patch: Record<string, unknown>) => ({
  userId,
  ...patch,
}));
vi.mock("../../../lib/aforceState", () => ({
  DEFAULT_USER_ID: "default",
  // Sprint 004: `/confirm` reads the stored flag here before it revalidates.
  getUserState: vi.fn(async (userId: string) => ({ userId, ...row })),
  updateUserState: (userId: string, patch: Record<string, unknown>) =>
    updateUserStateMock(userId, patch),
}));

vi.mock("../shared", () => ({
  resolveUserId: (req: { userId?: string }) => req.userId ?? "default",
  broadcastState: () => undefined,
}));

/** The member's stored row, and what `/confirm` wrote inside its transaction. */
const row = { clutchActive: false };
const written: { patch: Record<string, unknown> | null; confirmation: Record<string, unknown> | null } = {
  patch: null,
  confirmation: null,
};
vi.mock("@workspace/db", () => {
  const tx = {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ userId: "member_a", ...row }] }) }) }),
    update: () => ({
      set: (patch: Record<string, unknown>) => {
        written.patch = patch;
        return { where: () => ({ returning: async () => [{ userId: "member_a", ...row, ...patch }] }) };
      },
    }),
    insert: () => ({
      values: async (values: Record<string, unknown>) => {
        written.confirmation = values;
      },
    }),
  };
  return {
    db: { transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) },
    aforceConfirmations: {},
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
  updateUserStateMock.mockClear();
  row.clutchActive = false;
  written.patch = null;
  written.confirmation = null;
});
afterEach(() => {
  for (const k of ENV) {
    if (prev[k] === undefined) delete process.env[k];
    else process.env[k] = prev[k];
  }
});

/** The real status router, behind a stand-in for requireAuth. */
async function boot(userId: string | null = "member_a") {
  const { default: statusRouter } = await import("../status");
  const app = express();
  app.use(express.json({ limit: "64kb" }));
  app.use((req, _res, next) => {
    if (userId) (req as { userId?: string }).userId = userId;
    next();
  });
  app.use("/api/aforce", statusRouter);
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  return {
    post: async (path: string, body: unknown, headers: Record<string, string> = {}) => {
      const res = await fetch(`http://127.0.0.1:${port}/api/aforce${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
      return { status: res.status, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
    },
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

const plan = (planId: string, status = "active") => ({
  planId,
  status,
  currentPeriodEnd: null,
  stripeCustomerId: null,
});

describe("POST /aforce/flags — turning Clutch on", () => {
  it.each([
    ["no plan", plan("core", "none")],
    ["a consumer plan", plan("elite")],
    ["a team plan", plan("team_pro")],
    ["a Guardian plan", plan("guardian_elite")],
    ["a canceled Clutch plan", plan("clutch_elite", "canceled")],
    ["a paused Clutch plan", plan("clutch_pro", "paused")],
    ["an unknown plan", plan("clutch_ultra")],
  ])("refuses a member with %s and writes nothing", async (_name, resolved) => {
    resolveEntitlementMock.mockResolvedValue(resolved);
    const app = await boot();
    try {
      const r = await app.post("/flags", { clutchActive: true });
      expect(r.status).toBe(403);
      expect(r.json).toMatchObject({
        error: "entitlement_required",
        featureId: "clutch_grid",
        requiredPlanId: "clutch_starter",
      });
      expect(updateUserStateMock).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it.each(["clutch_starter", "clutch_pro", "clutch_elite"])("allows an active %s plan", async (planId) => {
    resolveEntitlementMock.mockResolvedValue(plan(planId));
    const app = await boot();
    try {
      const r = await app.post("/flags", { clutchActive: true });
      expect(r.status).toBe(200);
      expect(updateUserStateMock).toHaveBeenCalledWith("member_a", { clutchActive: true });
    } finally {
      await app.close();
    }
  });

  it("ignores every claim the client makes about its own plan or flags", async () => {
    resolveEntitlementMock.mockResolvedValue(plan("core", "none"));
    const app = await boot();
    try {
      const r = await app.post(
        "/flags",
        {
          clutchActive: true,
          planId: "clutch_elite",
          status: "active",
          userId: "someone_else",
          featureFlags: { clutch_access_enabled: true },
        },
        { "x-plan-id": "clutch_elite", "x-feature-flags": "clutch_access_enabled" },
      );
      expect(r.status).toBe(403);
      expect(resolveEntitlementMock).toHaveBeenCalledWith("member_a");
      expect(updateUserStateMock).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it("fails closed when the entitlement lookup fails", async () => {
    resolveEntitlementMock.mockRejectedValue(new Error("connection terminated"));
    const app = await boot();
    try {
      const r = await app.post("/flags", { clutchActive: true });
      expect(r.status).toBe(503);
      expect(r.json).toMatchObject({ error: "entitlement_unavailable" });
      expect(updateUserStateMock).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it("answers 401 without an authenticated member", async () => {
    const app = await boot(null);
    try {
      const r = await app.post("/flags", { clutchActive: true });
      expect(r.status).toBe(401);
      expect(resolveEntitlementMock).not.toHaveBeenCalled();
      expect(updateUserStateMock).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });
});

describe("POST /aforce/flags — everything else is unchanged", () => {
  it("lets any member turn Clutch off, with no entitlement lookup", async () => {
    const app = await boot();
    try {
      const r = await app.post("/flags", { clutchActive: false });
      expect(r.status).toBe(200);
      expect(resolveEntitlementMock).not.toHaveBeenCalled();
      expect(updateUserStateMock).toHaveBeenCalledWith("member_a", { clutchActive: false });
    } finally {
      await app.close();
    }
  });

  it.each([[{ clutchActive: "true" }], [{ clutchActive: 1 }], [{}], [[true]]])(
    "still answers 400 for the malformed body %j",
    async (body) => {
      const app = await boot();
      try {
        const r = await app.post("/flags", body);
        expect(r.status).toBe(400);
        expect(r.json).toMatchObject({ code: "invalid_body" });
        expect(updateUserStateMock).not.toHaveBeenCalled();
      } finally {
        await app.close();
      }
    },
  );
});

describe("POST /aforce/confirm — Clutch comes from the server row only", () => {
  it("does not apply the Clutch decay boost on the client's word", async () => {
    row.clutchActive = false;
    const app = await boot();
    try {
      const r = await app.post("/confirm", { followed: false, inClutch: true });
      expect(r.status).toBe(200);
      expect(written.patch).not.toHaveProperty("clutchDecayBoostUntil");
      expect(written.confirmation).toMatchObject({ userId: "member_a", followed: false, inClutch: false });
    } finally {
      await app.close();
    }
  });

  it("still applies it when the server row says Clutch is on and the plan still grants it", async () => {
    row.clutchActive = true;
    // Sprint 004: the stored flag alone no longer earns the boost.
    resolveEntitlementMock.mockResolvedValue(plan("clutch_pro"));
    const app = await boot();
    try {
      const r = await app.post("/confirm", { followed: false });
      expect(r.status).toBe(200);
      expect(written.patch?.["clutchDecayBoostUntil"]).toBeInstanceOf(Date);
      expect(written.confirmation).toMatchObject({ inClutch: true });
    } finally {
      await app.close();
    }
  });

  it("still accepts a body from an older build that sends inClutch", async () => {
    const app = await boot();
    try {
      const r = await app.post("/confirm", { followed: true, inClutch: true });
      expect(r.status).toBe(200);
      expect(written.patch).toMatchObject({ confirmationDelta: 3 });
    } finally {
      await app.close();
    }
  });
});
