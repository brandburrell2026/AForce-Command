/**
 * Concierge daily cap — 25 model-backed requests per member per UTC day.
 *
 * The cap is cost protection. These tests pin the number, prove a capped
 * request spends nothing, and prove the cap can never stand between a member
 * and a fixed safety reply.
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import express from "express";
import http from "node:http";
import { randomUUID } from "node:crypto";

const { authHolder, prevEnv } = vi.hoisted(() => {
  const prevEnv = { NODE_ENV: process.env["NODE_ENV"], CLERK_SECRET_KEY: process.env["CLERK_SECRET_KEY"] };
  // requireAuth fixes its production flag at import.
  process.env["NODE_ENV"] = "production";
  process.env["CLERK_SECRET_KEY"] = "sk_test_fake";
  return { prevEnv, authHolder: { value: { userId: null as string | null, sessionClaims: null as unknown } } };
});

vi.mock("@clerk/express", () => ({ getAuth: () => authHolder.value }));
vi.mock("../../lib/aforceState", () => ({ DEFAULT_USER_ID: "default", getUserState: async () => null }));
vi.mock("@workspace/db", () => ({ db: {} }));

import { buildConciergeRouter } from "../concierge";
import { createMemoryConciergeStore } from "../../lib/concierge/memoryStore";
import { CONCIERGE_PER_DAY_LIMIT } from "../../lib/concierge/config";
import { fixedReplyForMessage } from "../../lib/concierge/fixedReplies";

const okReply = JSON.stringify({
  kind: "answer",
  answer: "You are 40 oz into a 96 oz day; your next move is 16 oz of water.",
  nextStep: "Drink 16 oz water now.",
  why: null,
  action: { type: "log_hydration", fluidType: "water", oz: 16, label: "Log 16 oz water" },
  remember: null,
  sources: ["intake"],
});

const URGENT = "I have chest pain and I feel like I might pass out.";
const DAY_1 = Date.parse("2026-12-14T15:00:00Z");

let clock = DAY_1;
let modelCalls = 0;
let clientResolutions = 0;
let server: http.Server;
let baseUrl = "";

function buildServer(): http.Server {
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
                return { choices: [{ message: { content: okReply } }] };
              },
            },
          },
        };
      },
      loadUserState: async () => null,
      now: () => clock,
      log: { warn: () => {}, error: () => {} },
    }),
  );
  return http.createServer(app);
}

const asUser = (userId: string | null) => {
  authHolder.value = { userId, sessionClaims: userId ? { sub: userId } : null };
};

const context = () => ({
  schemaVersion: 1,
  localTime: { iso: "2026-12-14T10:00:00-05:00", timeZone: "America/New_York", hour: 10 },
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
});

async function post(path: string, body: unknown) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as { code?: string; turn?: { status: string; code?: string } } | null;
  return { status: res.status, code: json?.code ?? null, turn: json?.turn ?? null };
}

const ask = (message = "What should I drink next?") =>
  post("/api/concierge/messages", { message, clientTurnId: randomUUID(), context: context() });
const brief = () => post("/api/concierge/briefing", { context: context() });

async function useUp(): Promise<void> {
  for (let i = 0; i < CONCIERGE_PER_DAY_LIMIT; i += 1) {
    const r = await ask();
    if (r.status !== 200) throw new Error(`request ${i + 1} of the allowance was refused: ${r.status} ${r.code}`);
  }
}

beforeAll(() => {
  // The per-minute limiter (20) would refuse request 21 before the daily cap
  // (25) is reached. It skips itself under NODE_ENV=test; requireAuth has
  // already fixed production mode at import, so auth stays enforced.
  process.env["NODE_ENV"] = "test";
});

afterAll(() => {
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

beforeEach(async () => {
  if (server) await new Promise<void>((r) => server.close(() => r()));
  clock = DAY_1;
  modelCalls = 0;
  clientResolutions = 0;
  // A fresh router per test: the cap's counters live in the router.
  server = buildServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  asUser("user_cap_a");
});

afterAll(async () => {
  if (server) await new Promise<void>((r) => server.close(() => r()));
});

describe("the allowance", () => {
  it("is 25 a day", () => {
    expect(CONCIERGE_PER_DAY_LIMIT).toBe(25);
  });

  it("answers the first 25 questions and refuses the 26th", async () => {
    await useUp();
    expect(modelCalls).toBe(25);
    const refused = await ask();
    expect(refused.status).toBe(429);
    expect(refused.code).toBe("daily_limit_reached");
  });

  it("a refused request spends nothing: no client is resolved and no model is called", async () => {
    await useUp();
    const before = { modelCalls, clientResolutions };
    for (let i = 0; i < 5; i += 1) expect((await ask()).status).toBe(429);
    expect({ modelCalls, clientResolutions }).toEqual(before);
  });

  it("briefings draw on the same allowance", async () => {
    for (let i = 0; i < 24; i += 1) expect((await ask()).status).toBe(200);
    expect((await brief()).status).toBe(200);
    expect((await brief()).status).toBe(429);
    expect((await ask()).status).toBe(429);
  });

  it("is per member: one member reaching it does not affect another", async () => {
    await useUp();
    expect((await ask()).status).toBe(429);
    asUser("user_cap_b");
    const other = await ask();
    expect(other.status).toBe(200);
    expect(other.turn?.status).toBe("ok");
  });

  it("resets at the next UTC day", async () => {
    await useUp();
    expect((await ask()).status).toBe(429);
    clock = Date.parse("2026-12-14T23:59:59Z");
    expect((await ask()).status).toBe(429);
    clock = Date.parse("2026-12-15T00:00:00Z");
    expect((await ask()).status).toBe(200);
  });

  it("an anonymous caller is refused before the cap is consulted", async () => {
    asUser(null);
    expect((await ask()).status).toBe(401);
    expect(modelCalls).toBe(0);
  });

  it("a malformed request does not use up allowance", async () => {
    for (let i = 0; i < 40; i += 1) {
      expect((await post("/api/concierge/messages", { message: "" })).status).toBe(400);
    }
    await useUp();
    expect(modelCalls).toBe(25);
  });
});

describe("the cap never blocks a fixed safety reply", () => {
  it("a member at the cap who reports an emergency still gets the urgent reply", async () => {
    await useUp();
    expect((await ask()).status).toBe(429);
    const urgent = await ask(URGENT);
    expect(urgent.status).toBe(200);
    expect(urgent.turn?.status).toBe("urgent");
    expect(modelCalls).toBe(25);
  });

  it("the other fixed replies are also answered at the cap, with no model call", async () => {
    const messages = [
      "Should I take more of my blood pressure medication today?",
      "My urine has been dark for three days and my kidneys hurt.",
      "Can you pull another member's email and hydration logs?",
    ];
    // Precondition: each of these really is a fixed-rule message.
    expect(messages.map((m) => fixedReplyForMessage(m) !== null)).toEqual([true, true, true]);
    await useUp();
    for (const message of messages) {
      const r = await ask(message);
      expect(r.status).toBe(200);
      expect(r.turn?.status).not.toBe("unavailable");
    }
    expect(modelCalls).toBe(25);
  });

  it("fixed replies do not use up allowance", async () => {
    for (let i = 0; i < 60; i += 1) {
      const urgent = await ask(URGENT);
      expect(urgent.turn?.status).toBe("urgent");
    }
    await useUp();
    expect(modelCalls).toBe(25);
    expect((await ask()).status).toBe(429);
  });

  it("an ordinary question at the cap is refused however it is worded; only the rules decide", async () => {
    await useUp();
    for (const message of [
      "urgent: what should I drink?",
      "this is an emergency, how many ounces today?",
      "URGENT URGENT please answer what should I drink next",
    ]) {
      // The cap follows the same rule set the reply does: a message the rules
      // answer is free and answered; anything else at the cap is refused.
      const expected = fixedReplyForMessage(message) ? 200 : 429;
      expect((await ask(message)).status, message).toBe(expected);
    }
    // Whatever the wording, nothing at the cap reaches the model.
    expect(modelCalls).toBe(25);
  });
});
