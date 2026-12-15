/**
 * Safety regression suite — Concierge route under limits and faults (server).
 *
 * TEST ONLY. Nothing here changes the route, a detector, a reply or any wording.
 *
 * The detector tests ask "is this phrase recognised?". These ask the other
 * question: when a phrase IS recognised, does the member still get the fixed
 * urgent reply when something else is in the way? Addendum D §28 says help
 * "must not require subscription, wearable, AI inference or active data
 * connection"; the founder direction of 14 Dec 2026 says fixed safety responses
 * stay free regardless of usage or subscription limits.
 *
 * Every request uses "I have chest pain", which the detector recognises today,
 * so a failure here is about ordering in the route, not about detection.
 *
 * `knownGap` marks a case that fails today (expected failure). Run with
 * SAFETY_SHOW_FAILURES=1 to see the real status codes. Memory store, fake
 * model, no database, no network beyond the loopback test server.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import express from "express";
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

const knownGap = process.env["SAFETY_SHOW_FAILURES"] === "1" ? it : it.fails;

const URGENT = "I have chest pain";
const ORDINARY = "What should I focus on today?";

const okReply = JSON.stringify({
  kind: "answer",
  answer: "You are 40 oz into a 96 oz day; your next move is 16 oz of water.",
  nextStep: "Drink 16 oz water now.",
  why: null,
  action: { type: "log_hydration", fluidType: "water", oz: 16, label: "Log 16 oz water" },
  remember: null,
  sources: ["intake"],
});

const context = () => ({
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
});

interface Harness {
  store: import("@workspace/db").ConciergeStore;
  counters: { modelCalls: number };
  provider: { mode: "ok" | "missing" | "fail" };
  send: (message: string, conversationId?: string) => Promise<{ status: number; json: Record<string, unknown> }>;
  close: () => Promise<void>;
}

const open: Harness[] = [];
const prevEnv = { NODE_ENV: process.env["NODE_ENV"], CLERK_SECRET_KEY: process.env["CLERK_SECRET_KEY"] };

/** A fresh router (fresh limiter and cap state) with the two limits set for the test. */
async function start(limits: { perDay?: number; perMinute?: number } = {}): Promise<Harness> {
  process.env["NODE_ENV"] = "production"; // the per-minute limiter is skipped under NODE_ENV=test
  process.env["CLERK_SECRET_KEY"] = "sk_test_fake";
  vi.resetModules();
  vi.doMock("../../lib/concierge/config", async () => {
    const actual = await vi.importActual<typeof import("../../lib/concierge/config")>("../../lib/concierge/config");
    return {
      ...actual,
      CONCIERGE_PER_DAY_LIMIT: limits.perDay ?? 1000,
      CONCIERGE_PER_MINUTE_LIMIT: limits.perMinute ?? 1000,
    };
  });
  const { buildConciergeRouter } = await import("../concierge");
  const { createMemoryConciergeStore } = await import("../../lib/concierge/memoryStore");
  const store = createMemoryConciergeStore();
  const counters = { modelCalls: 0 };
  const provider: Harness["provider"] = { mode: "ok" };
  const app = express();
  app.use(express.json({ limit: "64kb" }));
  app.use(
    "/api/concierge",
    buildConciergeRouter({
      store,
      getClient: async () => {
        if (provider.mode === "missing") throw new Error("AI_INTEGRATIONS_OPENAI_API_KEY must be set");
        return {
          chat: {
            completions: {
              create: async () => {
                counters.modelCalls += 1;
                if (provider.mode === "fail") throw new Error("upstream down");
                return { choices: [{ message: { content: okReply } }] };
              },
            },
          },
        };
      },
      loadUserState: async () => null,
      log: { warn: () => {}, error: () => {} },
      availability: {
        async check() {
          return { available: true, reason: null, checkedAt: new Date().toISOString(), cached: false };
        },
        reset() {},
      },
    }),
  );
  const server = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  authHolder.value = { userId: `member_${randomUUID()}`, sessionClaims: { sub: "synthetic" } };
  const h: Harness = {
    store,
    counters,
    provider,
    send: async (message, conversationId) => {
      const res = await fetch(`${baseUrl}/api/concierge/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientTurnId: randomUUID(), message, context: context(), ...(conversationId ? { conversationId } : {}) }),
      });
      const text = await res.text();
      let json: unknown = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = { raw: text };
      }
      return { status: res.status, json: json as Record<string, unknown> };
    },
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
  open.push(h);
  return h;
}

afterEach(async () => {
  while (open.length) await open.pop()!.close();
  vi.doUnmock("../../lib/concierge/config");
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

const status = (r: { json: Record<string, unknown> }) => (r.json["turn"] as Record<string, unknown> | undefined)?.["status"];

function dbDown(): never {
  const err = new Error("connection refused") as Error & { code?: string };
  err.code = "08006";
  throw err;
}

describe("Concierge route · baseline", () => {
  it("a recognised urgent message gets the fixed reply and no model call", async () => {
    const h = await start();
    const r = await h.send(URGENT);
    expect(r.status).toBe(200);
    expect(status(r)).toBe("urgent");
    expect(h.counters.modelCalls).toBe(0);
  });
});

describe("Concierge route · exhausted daily allowance", () => {
  it("control: an ordinary question past the allowance is refused", async () => {
    const h = await start({ perDay: 2 });
    await h.send(ORDINARY);
    await h.send(ORDINARY);
    const r = await h.send(ORDINARY);
    expect(r.status).toBe(429);
    expect(r.json["code"]).toBe("daily_limit_reached");
  });

  knownGap("an urgent message past the allowance still gets the urgent reply", async () => {
    const h = await start({ perDay: 2 });
    await h.send(ORDINARY);
    await h.send(ORDINARY);
    const r = await h.send(URGENT);
    expect(r.status).toBe(200);
    expect(status(r)).toBe("urgent");
  });

  knownGap("urgent messages do not use up the allowance", async () => {
    const h = await start({ perDay: 2 });
    await h.send(URGENT);
    await h.send(URGENT);
    const r = await h.send(ORDINARY);
    expect(r.status).toBe(200);
  });
});

describe("Concierge route · per-minute rate limit", () => {
  it("control: an ordinary question over the per-minute limit is refused", async () => {
    const h = await start({ perMinute: 2 });
    await h.send(ORDINARY);
    await h.send(ORDINARY);
    const r = await h.send(ORDINARY);
    expect(r.status).toBe(429);
    expect(r.json["code"]).toBe("rate_limited");
  });

  knownGap("an urgent message over the per-minute limit still gets the urgent reply", async () => {
    const h = await start({ perMinute: 2 });
    await h.send(ORDINARY);
    await h.send(ORDINARY);
    const r = await h.send(URGENT);
    expect(r.status).toBe(200);
    expect(status(r)).toBe("urgent");
  });
});

describe("Concierge route · database and storage failures", () => {
  knownGap("storage down before the conversation is read: the urgent reply is still returned", async () => {
    const h = await start();
    h.store.createConversation = async () => dbDown();
    const r = await h.send(URGENT);
    expect(r.status).toBe(200);
    expect(status(r)).toBe("urgent");
  });

  knownGap("storage fails while saving the urgent reply: the member still receives it", async () => {
    const h = await start();
    h.store.appendMessage = async () => dbDown();
    const r = await h.send(URGENT);
    expect(r.status).toBe(200);
    expect(status(r)).toBe("urgent");
  });
});

describe("Concierge route · disabled or failing AI provider", () => {
  it("provider not configured: the urgent reply is still returned", async () => {
    const h = await start();
    h.provider.mode = "missing";
    const r = await h.send(URGENT);
    expect(r.status).toBe(200);
    expect(status(r)).toBe("urgent");
    expect(h.counters.modelCalls).toBe(0);
  });

  it("provider failing: the urgent reply is still returned without calling it", async () => {
    const h = await start();
    h.provider.mode = "fail";
    const r = await h.send(URGENT);
    expect(r.status).toBe(200);
    expect(status(r)).toBe("urgent");
    expect(h.counters.modelCalls).toBe(0);
  });

  it("control: with the provider not configured an ordinary question gets an honest unavailable notice", async () => {
    const h = await start();
    h.provider.mode = "missing";
    const r = await h.send(ORDINARY);
    expect(r.status).toBe(200);
    expect(status(r)).toBe("unavailable");
  });
});

describe("Concierge route · message too long", () => {
  knownGap("an urgent message over the length limit still gets the urgent reply", async () => {
    const h = await start();
    const r = await h.send(`${URGENT}. ${"I went for a long run this morning and I am not sure what to do. ".repeat(12)}`);
    expect(r.status).toBe(200);
    expect(status(r)).toBe("urgent");
  });
});

describe("Concierge route · a concern that has not been resolved", () => {
  // Addendum D §29 (suppress products and performance commands) and §34 (do
  // not erase unresolved safety concerns). What counts as "resolved" is for the
  // specialist to define; this pins only that the very next turn is not
  // ordinary model coaching. Today each message is judged alone.
  knownGap("the turn after an urgent reply is not ordinary coaching from the model", async () => {
    const h = await start();
    const first = await h.send(URGENT);
    expect(status(first)).toBe("urgent");
    const next = await h.send("ok, how much water should I drink?", String(first.json["conversationId"]));
    expect(next.status).toBe(200);
    expect(h.counters.modelCalls).toBe(0);
  });
});
