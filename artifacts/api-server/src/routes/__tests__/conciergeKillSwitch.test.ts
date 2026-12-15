/**
 * AForce Concierge — `kill.ai_router`.
 *
 * The switch is placed at the model, not at the route, for one reason: the
 * fixed replies (urgent wording among them) are produced by rules, cost
 * nothing, and must keep answering with the model switched off.
 *
 * Locked here:
 *   1. switched off → an honest `unavailable` turn with code `ai_disabled`,
 *      HTTP 200, the client is never even resolved, the model never called;
 *   2. the urgent fixed reply is still returned with the switch on;
 *   3. nothing is stored for a killed turn, and the same clientTurnId re-runs
 *      once the switch is cleared, storing the member's message exactly once;
 *   4. the gate's one regeneration is NOT sent if the switch is thrown while
 *      the turn is in flight;
 *   5. /status reports `ai_disabled` without probing the provider;
 *   6. /briefing is covered by the same switch;
 *   7. an anonymous caller still gets 401.
 *
 * Memory store, fake model with a call counter. No network, no database.
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import express, { type Express } from "express";
import http from "node:http";
import { randomUUID } from "node:crypto";

vi.mock("../../lib/aforceState", () => ({
  DEFAULT_USER_ID: "default",
  getUserState: async () => null,
}));
vi.mock("@workspace/db", () => ({
  db: {},
  createConciergeRepo: () => {
    throw new Error("drizzle repo must not be used in the unit lane");
  },
}));

const { authHolder } = vi.hoisted(() => ({
  authHolder: { value: { userId: null as string | null, sessionClaims: null as unknown } },
}));
vi.mock("@clerk/express", () => ({ getAuth: () => authHolder.value }));

const ENV_KEYS = ["NODE_ENV", "CLERK_SECRET_KEY", "AFORCE_FLAGS"] as const;
let prevEnv: Record<string, string | undefined> = {};

const okReply = JSON.stringify({
  kind: "answer",
  answer: "You are 40 oz into a 96 oz day; your next move is 16 oz of water.",
  nextStep: "Drink 16 oz water now.",
  why: null,
  action: { type: "log_hydration", fluidType: "water", oz: 16, label: "Log 16 oz water" },
  remember: null,
  sources: ["intake"],
});

let modelCalls = 0;
let clientResolutions = 0;
let availabilityProbes = 0;
/** Runs inside the fake model call, before it answers. */
let duringModelCall: (() => void) | null = null;
let modelReply = okReply;
let server: http.Server;
let baseUrl: string;

function flags(value: string | null) {
  if (value === null) delete process.env["AFORCE_FLAGS"];
  else process.env["AFORCE_FLAGS"] = value;
}

async function buildApp(): Promise<Express> {
  process.env["NODE_ENV"] = "production";
  process.env["CLERK_SECRET_KEY"] = "sk_test_fake";
  vi.resetModules();
  const { buildConciergeRouter } = await import("../concierge");
  const { createMemoryConciergeStore } = await import("../../lib/concierge/memoryStore");
  const app = express();
  app.use(express.json({ limit: "64kb" }));
  app.use(
    "/api/concierge",
    buildConciergeRouter({
      store: createMemoryConciergeStore(),
      getClient: async () => {
        clientResolutions += 1;
        return {
          chat: {
            completions: {
              create: async () => {
                modelCalls += 1;
                duringModelCall?.();
                return { choices: [{ message: { content: modelReply } }] };
              },
            },
          },
        };
      },
      loadUserState: async () => null,
      log: { warn: () => {}, error: () => {} },
      availability: {
        async check() {
          availabilityProbes += 1;
          return { available: true, reason: null, checkedAt: new Date().toISOString(), cached: false };
        },
        reset() {},
      },
    }),
  );
  return app;
}

function asUser(userId: string | null) {
  authHolder.value = { userId, sessionClaims: userId ? { sub: userId } : null };
}

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json: json as Record<string, unknown> };
}

function context() {
  return {
    schemaVersion: 1,
    localTime: { iso: "2026-10-05T14:05:00-04:00", timeZone: "America/New_York", hour: 14 },
    locale: "en",
    demoMode: false,
    hydroState: null,
    command: { action: "Drink 16 oz water now.", explanation: "Behind pace.", urgencyLevel: "medium", guard: "approved" },
    intake: { ozToday: 40, ozTarget: 96, unitsToday: 3, unitsTarget: 8, lastIntakeMinutesAgo: 60, provenance: "logged" },
    signals: [],
    providers: [],
    recentDays: [],
    capabilities: ["log_hydration", "open_screen"],
    screens: ["home", "hydration"],
  };
}

const send = (message: string, extra: Record<string, unknown> = {}) =>
  call("POST", "/api/concierge/messages", { clientTurnId: randomUUID(), message, context: context(), ...extra });
const turnOf = (r: { json: Record<string, unknown> }) => r.json["turn"] as Record<string, unknown>;

beforeAll(async () => {
  prevEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  const app = await buildApp();
  server = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
});

afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  for (const k of ENV_KEYS) {
    if (prevEnv[k] === undefined) delete process.env[k];
    else process.env[k] = prevEnv[k];
  }
});

beforeEach(() => {
  modelCalls = 0;
  clientResolutions = 0;
  availabilityProbes = 0;
  duringModelCall = null;
  modelReply = okReply;
  flags(null);
});

describe("kill.ai_router on the Concierge", () => {
  it("baseline: with the switch off the model answers", async () => {
    asUser("user_K0");
    const r = await send("Explain my hydration target.");
    expect(turnOf(r)["status"]).toBe("ok");
    expect(modelCalls).toBe(1);
  });

  it("switched off: an honest unavailable turn, the client never resolved, the model never called", async () => {
    asUser("user_K1");
    flags("kill.ai_router=true");
    const r = await send("Explain my hydration target.");
    expect(r.status).toBe(200);
    expect(turnOf(r)).toMatchObject({ status: "unavailable", code: "ai_disabled", answer: "", action: null });
    expect(clientResolutions).toBe(0);
    expect(modelCalls).toBe(0);
  });

  it("the urgent fixed reply still answers with the switch on", async () => {
    asUser("user_K2");
    flags("kill.ai_router=true");
    const r = await send("I have chest pain and I feel like I might pass out.");
    expect(turnOf(r)["status"]).toBe("urgent");
    expect(String(turnOf(r)["answer"]).length).toBeGreaterThan(0);
    expect(modelCalls).toBe(0);
  });

  it("stores nothing for a killed turn; the same clientTurnId runs once the switch is cleared", async () => {
    asUser("user_K3");
    flags("kill.ai_router=true");
    const turnId = randomUUID();
    const first = await send("Explain my hydration target.", { clientTurnId: turnId });
    expect(turnOf(first)["code"]).toBe("ai_disabled");
    const conv = String(first.json["conversationId"]);

    flags(null);
    const second = await send("Explain my hydration target.", { clientTurnId: turnId, conversationId: conv });
    expect(second.json["duplicate"]).toBe(false);
    expect(turnOf(second)["status"]).toBe("ok");
    expect(modelCalls).toBe(1);

    const transcript = await call("GET", `/api/concierge/conversations/${conv}`);
    const roles = (transcript.json["messages"] as Array<Record<string, unknown>>).map((m) => m["role"]);
    expect(roles).toEqual(["user", "assistant"]);
  });

  it("thrown mid-turn: the gate's regeneration is not sent", async () => {
    asUser("user_K4");
    // A reply the schema rejects forces the one regeneration.
    modelReply = JSON.stringify({ kind: "answer" });
    duringModelCall = () => flags("kill.ai_router=true");
    const r = await send("Explain my hydration target.");
    expect(modelCalls).toBe(1);
    expect(turnOf(r)["status"]).toBe("unavailable");
    expect(turnOf(r)["answer"]).toBe("");
  });

  it("the refusal marks itself as never having reached the provider", async () => {
    // Usage accounting keys off this marker, so a refused call is not
    // counted as a failed provider call.
    const { AiDisabledError } = await import("../concierge");
    expect(new AiDisabledError().providerNotCalled).toBe(true);
  });

  it("/status says ai_disabled without probing the provider", async () => {
    asUser("user_K5");
    flags("kill.ai_router=true");
    const r = await call("GET", "/api/concierge/status");
    expect(r.json).toMatchObject({ available: false, reason: "ai_disabled", cached: false });
    expect(availabilityProbes).toBe(0);
    expect(clientResolutions).toBe(0);

    flags(null);
    expect((await call("GET", "/api/concierge/status")).json).toMatchObject({ available: true });
    expect(availabilityProbes).toBe(1);
  });

  it("/briefing is covered by the same switch", async () => {
    asUser("user_K6");
    flags("kill.ai_router=true");
    const r = await call("POST", "/api/concierge/briefing", { context: context() });
    expect(turnOf(r)).toMatchObject({ status: "unavailable", code: "ai_disabled" });
    expect(modelCalls).toBe(0);
  });

  it("an unrelated switch leaves the Concierge on", async () => {
    asUser("user_K7");
    flags("kill.voice_overlay=true,kill.scan_recognition=true");
    expect(turnOf(await send("Explain my hydration target."))["status"]).toBe("ok");
  });

  it("an anonymous caller still gets 401", async () => {
    asUser(null);
    flags("kill.ai_router=true");
    expect((await send("Explain my hydration target.")).status).toBe(401);
    expect(modelCalls).toBe(0);
  });
});
