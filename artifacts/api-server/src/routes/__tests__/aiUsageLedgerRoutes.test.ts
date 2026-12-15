/**
 * AI usage ledger, end to end: real routes, the real recorder, the real
 * repository, and a real PostgreSQL engine (PGlite, in this process's memory)
 * whose table was created by the reviewed migration file.
 *
 * Providers are fakes. Members are synthetic. The prompts, replies and image
 * carry sentinel strings so the final check can prove none of them — and not
 * the member id either — reached the table.
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import express from "express";
import http from "node:http";
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

const { authHolder, provider, prevEnv } = vi.hoisted(() => {
  const prevEnv = { NODE_ENV: process.env["NODE_ENV"], CLERK_SECRET_KEY: process.env["CLERK_SECRET_KEY"] };
  // requireAuth fixes its production flag at import.
  process.env["NODE_ENV"] = "production";
  process.env["CLERK_SECRET_KEY"] = "sk_test_fake";
  return {
    prevEnv,
    authHolder: { value: { userId: null as string | null, sessionClaims: null as unknown } },
    provider: {
      calls: 0,
      mode: "ok" as "ok" | "fail" | "no-usage",
      replies: [] as string[],
      lastArgs: null as unknown,
    },
  };
});

vi.mock("@clerk/express", () => ({ getAuth: () => authHolder.value }));
vi.mock("../../lib/aforceState", () => ({ DEFAULT_USER_ID: "default", getUserState: async () => null }));
vi.mock("@workspace/integrations-openai-ai-server", () => ({
  openai: { chat: { completions: { create: (args: unknown) => fakeCreate(args) } } },
}));

import { createAiUsageRepo } from "@workspace/db";
import { buildConciergeRouter } from "../concierge";
import smartCaptureRouter from "../smartCapture";
import { createMemoryConciergeStore } from "../../lib/concierge/memoryStore";
import { createAiUsageRecorder } from "../../lib/aiUsage/recorder";
import { memberRefFor } from "../../lib/aiUsage/pseudonym";
import { __setAiUsageRecorderForTests } from "../../lib/aiUsage";

const KEY = "synthetic-test-key-".repeat(3);
const MEMBER = "user_synthetic_member_A";
const OTHER = "user_synthetic_member_B";

const SENTINEL_QUESTION = "SENTINEL-QUESTION how much should I drink after my long run";
const SENTINEL_ANSWER = "SENTINEL-ANSWER You are 40 oz into a 96 oz day; your next move is 16 oz of water.";
const SENTINEL_IMAGE = "SENTINELIMAGE".repeat(8);

const okReply = JSON.stringify({
  kind: "answer",
  answer: SENTINEL_ANSWER,
  nextStep: "Drink 16 oz water now.",
  why: null,
  action: { type: "log_hydration", fluidType: "water", oz: 16, label: "Log 16 oz water" },
  remember: null,
  sources: ["intake"],
});

async function fakeCreate(args: unknown) {
  provider.calls += 1;
  provider.lastArgs = args;
  if (provider.mode === "fail") throw new Error("401 Incorrect API key provided: SENTINEL-PROVIDER-ERROR");
  const content = provider.replies.shift() ?? okReply;
  return {
    id: `chatcmpl-${randomUUID()}`,
    choices: [{ message: { content } }],
    ...(provider.mode === "no-usage"
      ? {}
      : { usage: { prompt_tokens: 1200, completion_tokens: 150, prompt_tokens_details: { cached_tokens: 1000 } } }),
  };
}

const pg = new PGlite();
const repo = createAiUsageRepo(drizzle(pg) as never);
const recorder = createAiUsageRecorder({ repo, key: KEY });

let server: http.Server;
let baseUrl = "";

interface Row {
  request_id: string;
  member_ref: string;
  provider: string;
  model: string;
  feature: string;
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  estimated_cost_micro_usd: string | null;
  status: string;
  error_code: string | null;
}

/** The ledger write is deliberately not awaited by the route; give it a moment. */
async function rows(expected: number): Promise<Row[]> {
  for (let i = 0; i < 50; i += 1) {
    const r = await pg.query<Row>("select * from aforce_ai_usage order by created_at, request_id");
    if (r.rows.length >= expected) return r.rows;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return (await pg.query<Row>("select * from aforce_ai_usage")).rows;
}

async function post(urlPath: string, body: unknown) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
}

const asUser = (userId: string | null) => {
  authHolder.value = { userId, sessionClaims: userId ? { sub: userId } : null };
};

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

const ask = (message: string) =>
  post("/api/concierge/messages", { message, clientTurnId: randomUUID(), context: context() });

beforeAll(async () => {
  await pg.exec(readFileSync(path.resolve(__dirname, "../../../../../lib/db/migrations/20261214_ai_usage.sql"), "utf8"));
  __setAiUsageRecorderForTests(recorder);
  const app = express();
  // Same order as app.ts: Smart Capture brings its own body parser.
  app.use("/api", smartCaptureRouter);
  app.use(express.json({ limit: "64kb" }));
  app.use(
    "/api/concierge",
    buildConciergeRouter({
      store: createMemoryConciergeStore(),
      getClient: async () => ({ chat: { completions: { create: (args: unknown) => fakeCreate(args) } } }) as never,
      loadUserState: async () => null,
      usage: recorder,
      log: { warn: () => {}, error: () => {} },
    }),
  );
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
});

afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  __setAiUsageRecorderForTests(null);
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

beforeEach(async () => {
  await pg.exec("delete from aforce_ai_usage");
  provider.calls = 0;
  provider.mode = "ok";
  provider.replies = [];
  asUser(MEMBER);
});

describe("Concierge", () => {
  it("one answered question writes one row with the right counts and cost", async () => {
    const res = await ask(SENTINEL_QUESTION);
    expect((res.json?.["turn"] as { status: string }).status).toBe("ok");
    const ledger = await rows(1);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      member_ref: memberRefFor(KEY, MEMBER),
      provider: "openai",
      model: "gpt-5.4",
      feature: "concierge.message",
      input_tokens: 1200,
      cached_input_tokens: 1000,
      output_tokens: 150,
      status: "ok",
      error_code: null,
    });
    // 200 uncached × 2.5 + 1000 cached × 0.25 + 150 out × 15 = 500 + 250 + 2250
    expect(Number(ledger[0]?.estimated_cost_micro_usd)).toBe(3000);
  });

  it("a reply the safety gate rejects is still paid for: both calls are recorded", async () => {
    provider.replies = ["this is not json"];
    const res = await ask("What should I drink next?");
    expect((res.json?.["turn"] as { status: string }).status).toBe("ok");
    expect(provider.calls).toBe(2);
    expect(await rows(2)).toHaveLength(2);
  });

  it("a fixed urgent reply calls no model and writes no row", async () => {
    const res = await ask("I have chest pain and I feel like I might pass out.");
    expect((res.json?.["turn"] as { status: string }).status).toBe("urgent");
    expect(provider.calls).toBe(0);
    await new Promise((r) => setTimeout(r, 50));
    expect(await rows(0)).toHaveLength(0);
  });

  it("a provider failure is recorded as an error with no invented usage", async () => {
    provider.mode = "fail";
    const res = await ask("What should I drink next?");
    expect((res.json?.["turn"] as { status: string }).status).toBe("unavailable");
    const ledger = await rows(1);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({ status: "error", error_code: "upstream_error", input_tokens: 0, output_tokens: 0 });
    expect(ledger[0]?.estimated_cost_micro_usd).toBeNull();
  });

  it("a provider that reports no usage is recorded as unknown, not as free", async () => {
    provider.mode = "no-usage";
    await ask("What should I drink next?");
    const ledger = await rows(1);
    expect(ledger[0]).toMatchObject({ status: "ok", input_tokens: 0, output_tokens: 0 });
    expect(ledger[0]?.estimated_cost_micro_usd).toBeNull();
  });

  it("a briefing is recorded under its own feature name", async () => {
    await post("/api/concierge/briefing", { context: context() });
    const ledger = await rows(1);
    expect(ledger.map((r) => r.feature)).toEqual(["concierge.briefing"]);
  });

  it("two members get two different pseudonyms, and each member's is stable", async () => {
    await ask("What should I drink next?");
    await ask("And after that?");
    asUser(OTHER);
    await ask("What should I drink next?");
    const ledger = await rows(3);
    const refs = ledger.map((r) => r.member_ref);
    expect(new Set(refs).size).toBe(2);
    expect(refs.filter((r) => r === memberRefFor(KEY, MEMBER))).toHaveLength(2);
    const totals = await repo.totalsForMember(memberRefFor(KEY, MEMBER), new Date(0), new Date(Date.now() + 60_000));
    expect(totals).toMatchObject({ calls: 2, estimatedCostMicroUsd: 6000, unpricedCalls: 0 });
  });

  it("an anonymous caller is refused and writes nothing", async () => {
    asUser(null);
    expect((await ask("What should I drink next?")).status).toBe(401);
    expect(provider.calls).toBe(0);
    expect(await rows(0)).toHaveLength(0);
  });
});

describe("Smart Capture", () => {
  it("a photo analysis writes one row, even when the reply is then rejected", async () => {
    provider.replies = ['{"not":"the schema"}'];
    const res = await post("/api/smart-capture", { imageBase64: SENTINEL_IMAGE, mimeType: "image/jpeg" });
    expect(res.status).toBe(502);
    const ledger = await rows(1);
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({ feature: "smart_capture", model: "gpt-5.4", status: "ok", input_tokens: 1200 });
    // The request really did carry the image to the (fake) provider.
    expect(JSON.stringify(provider.lastArgs)).toContain(SENTINEL_IMAGE);
  });

  it("a provider failure is recorded as an error", async () => {
    provider.mode = "fail";
    const res = await post("/api/smart-capture", { imageBase64: SENTINEL_IMAGE, mimeType: "image/jpeg" });
    expect(res.status).toBe(502);
    expect((await rows(1))[0]).toMatchObject({ feature: "smart_capture", status: "error", error_code: "upstream_error" });
  });

  it("a request refused before the provider is called writes nothing", async () => {
    expect((await post("/api/smart-capture", { imageBase64: "too-short" })).status).toBe(400);
    expect(provider.calls).toBe(0);
    expect(await rows(0)).toHaveLength(0);
  });
});

describe("nothing sensitive reaches the table", () => {
  it("after every kind of call, a full dump holds no prompt, reply, image, member id or provider text", async () => {
    await ask(SENTINEL_QUESTION);
    await post("/api/concierge/briefing", { context: context() });
    provider.replies = ['{"not":"the schema"}'];
    await post("/api/smart-capture", { imageBase64: SENTINEL_IMAGE, mimeType: "image/jpeg" });
    provider.mode = "fail";
    await ask(SENTINEL_QUESTION);
    asUser(OTHER);
    await post("/api/smart-capture", { imageBase64: SENTINEL_IMAGE, mimeType: "image/jpeg" });

    const ledger = await rows(5);
    expect(ledger).toHaveLength(5);
    const dump = JSON.stringify(ledger);
    for (const forbidden of [
      "SENTINEL",
      "long run",
      "96 oz",
      "Drink 16",
      MEMBER,
      OTHER,
      "user_",
      "chatcmpl-",
      "Incorrect API key",
      "America/New_York",
      "data:image",
    ]) {
      expect(dump, `ledger must not contain "${forbidden}"`).not.toContain(forbidden);
    }
    for (const r of ledger) {
      expect(r.member_ref).toMatch(/^[0-9a-f]{64}$/);
      expect(r.request_id).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
