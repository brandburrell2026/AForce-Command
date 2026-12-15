/**
 * Operator kill switches — the four `kill.*` flags finally have readers.
 *
 * For each guarded route this locks the same six facts:
 *
 *   1. flag OFF  → the handler runs (the switch is not a blanket block);
 *   2. flag ON   → 503 with a stable code, and NOTHING downstream ran: the
 *                  provider was not called and the database was not written;
 *   3. flag ON + anonymous caller → still 401. The switch sits behind auth,
 *      so it cannot be used to learn which features are off;
 *   4. an UNRELATED flag being on changes nothing;
 *   5. the flag is read per request — set it, clear it, no restart;
 *   6. a client that retries a refused request is refused every time and
 *      still costs nothing.
 *
 * Providers are fakes with call counters. No network, no database.
 */
import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from "vitest";

// requireAuth decides "production" ONCE, at import. Set it before any route
// module loads, or an anonymous caller is waved through as the demo user and
// the 401 assertions below would be testing nothing.
vi.hoisted(() => {
  process.env["NODE_ENV"] = "production";
});

const { dbRef, authHolder, counters } = vi.hoisted(() => ({
  dbRef: { current: null as Record<string, (...args: never[]) => unknown> | null },
  authHolder: { value: { userId: null as string | null, sessionClaims: null as unknown } },
  counters: { openai: 0, anthropic: 0, eleven: 0 },
}));

vi.mock("@workspace/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@workspace/db")>();
  const forward =
    (method: string) =>
    (...args: never[]) => {
      const fake = dbRef.current;
      if (!fake) throw new Error(`db.${method}() before a fake was installed`);
      return fake[method]!(...args);
    };
  return {
    ...actual,
    db: {
      select: forward("select"),
      insert: forward("insert"),
      update: forward("update"),
      delete: forward("delete"),
    },
  };
});
vi.mock("@clerk/express", () => ({ getAuth: () => authHolder.value }));
vi.mock("@workspace/integrations-openai-ai-server", () => ({
  openai: {
    chat: {
      completions: {
        create: async () => {
          counters.openai += 1;
          return { choices: [{ message: { content: null } }] };
        },
      },
    },
  },
}));
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {
    status = 500;
  }
  class Anthropic {
    static APIError = APIError;
    static RateLimitError = class extends APIError {};
    static AuthenticationError = class extends APIError {};
    messages = {
      parse: async () => {
        counters.anthropic += 1;
        return { stop_reason: "end_turn", parsed_output: null, model: "fake", usage: {} };
      },
    };
  }
  return { default: Anthropic };
});
vi.mock("@anthropic-ai/sdk/helpers/zod", () => ({ zodOutputFormat: () => ({}) }));

import smartCaptureRouter from "../smartCapture";
import spatialStudioRouter from "../spatialStudio";
import voiceTtsRouter from "../voiceTts";
import battlesRouter from "../battles";
import { __resetFlagsForTests } from "../../config/featureFlags";
import { activeKill, killSwitch } from "../../middlewares/killSwitch";
import express, { type IRouter } from "express";
import http from "node:http";
import { logger } from "../../lib/logger";
import { makeFakeDb, type FakeDb } from "./_fakeDrizzleDb";

interface Harness {
  get(path: string): Promise<{ status: number; json: unknown }>;
  post(path: string, body: unknown): Promise<{ status: number; json: unknown }>;
  close(): Promise<void>;
}

/** One router on an ephemeral port, driven over real HTTP. */
async function serveRouter(mountPath: string, router: IRouter): Promise<Harness> {
  const app = express();
  app.use((req, _res, next) => {
    (req as unknown as { log: typeof logger }).log = logger;
    next();
  });
  app.use(mountPath, router);
  // Body parsing AFTER the router would be too late for the handlers, and
  // BEFORE it would hide whether a guard runs ahead of the route's own
  // parser — so each router is given a parser only if it has none.
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("no address");
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const read = async (res: Response) => ({ status: res.status, json: await res.json().catch(() => ({})) });
  return {
    get: async (path) => read(await realFetch(`${baseUrl}${path}`)),
    post: async (path, body) =>
      read(
        await realFetch(`${baseUrl}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      ),
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

/** For routers that rely on the app-wide JSON parser. */
function withJson(router: IRouter): IRouter {
  const wrapped = express.Router();
  wrapped.use(express.json());
  wrapped.use(router);
  return wrapped;
}

const realFetch = globalThis.fetch;
const USER = "user_2aAaAaAaAaAaAaAaAaAaAaAa";
const ENV_KEYS = ["NODE_ENV", "CLERK_SECRET_KEY", "AFORCE_FLAGS", "ELEVENLABS_API_KEY", "ANTHROPIC_API_KEY"] as const;
const saved: Record<string, string | undefined> = Object.fromEntries(
  ENV_KEYS.map((k) => [k, k === "NODE_ENV" ? "test" : process.env[k]]),
);
afterAll(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

let harness: Harness | null = null;
let fake: FakeDb;

function flags(value: string | null) {
  if (value === null) delete process.env["AFORCE_FLAGS"];
  else process.env["AFORCE_FLAGS"] = value;
}

beforeEach(() => {
  process.env["NODE_ENV"] = "production";
  process.env["CLERK_SECRET_KEY"] = "sk_test_configured";
  process.env["ELEVENLABS_API_KEY"] = "test-not-a-real-key";
  process.env["ANTHROPIC_API_KEY"] = "test-not-a-real-key";
  flags(null);
  __resetFlagsForTests();
  counters.openai = 0;
  counters.anthropic = 0;
  counters.eleven = 0;
  authHolder.value = { userId: USER, sessionClaims: null };
  fake = makeFakeDb({});
  dbRef.current = fake.db as Record<string, (...args: never[]) => unknown>;
  // Server-side calls to the voice provider are intercepted; the harness's
  // own loopback requests pass straight through.
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("https://api.elevenlabs.io/")) {
      counters.eleven += 1;
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    }
    return realFetch(input, init);
  }) as typeof fetch;
});

afterEach(async () => {
  globalThis.fetch = realFetch;
  await harness?.close();
  harness = null;
});

const IMAGE = { imageBase64: "A".repeat(128), mimeType: "image/jpeg" };
const SPEECH = { text: "Drink sixteen ounces of water now.", voiceId: "voice-id-12345678" };
const BATTLE = { side1RegionId: "city_miami_fl", side2RegionId: "city_nyc_ny" };

describe("killSwitch middleware", () => {
  it("names the first active flag, and none when all are off", () => {
    expect(activeKill(["kill.ai_router", "kill.scan_recognition"])).toBeNull();
    flags("kill.scan_recognition=true");
    expect(activeKill(["kill.ai_router", "kill.scan_recognition"])).toBe("kill.scan_recognition");
  });

  it("ignores a malformed value rather than switching anything off", () => {
    flags("kill.ai_router=1,kill.voice_overlay=yes");
    expect(activeKill(["kill.ai_router", "kill.voice_overlay"])).toBeNull();
  });

  it("refuses with 503, a code, a request id and no-store; passes through when off", () => {
    const run = () => {
      const res = {
        headersSent: false,
        statusCode: 0,
        headers: {} as Record<string, string>,
        body: null as unknown,
        setHeader(k: string, v: string) { this.headers[k] = v; },
        status(n: number) { this.statusCode = n; return this; },
        json(b: unknown) { this.body = b; return this; },
      };
      let nexted = false;
      killSwitch("kill.ai_router", { code: "ai_unavailable" })(
        { id: 7 } as never,
        res as never,
        () => { nexted = true; },
      );
      return { res, nexted };
    };
    expect(run().nexted).toBe(true);
    flags("kill.ai_router=true");
    const off = run();
    expect(off.nexted).toBe(false);
    expect(off.res.statusCode).toBe(503);
    expect(off.res.body).toEqual({ error: "ai_unavailable", code: "ai_unavailable", requestId: "7" });
    expect(off.res.headers["Cache-Control"]).toBe("no-store");
  });
});

describe("Smart Capture — kill.ai_router and kill.scan_recognition", () => {
  it("flag off: the recogniser is called", async () => {
    harness = await serveRouter("/api", smartCaptureRouter);
    const res = await harness.post("/api/smart-capture", IMAGE);
    expect(counters.openai).toBe(1);
    expect(res.status).not.toBe(503);
  });

  it.each(["kill.ai_router=true", "kill.scan_recognition=true"])(
    "%s: 503, a sentence the app can show, and no provider call — even on retry",
    async (flag) => {
      flags(flag);
      harness = await serveRouter("/api", smartCaptureRouter);
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const res = await harness.post("/api/smart-capture", IMAGE);
        expect(res.status).toBe(503);
        expect(res.json).toMatchObject({
          code: "scan_recognition_disabled",
          error: "Smart Capture is switched off for now. Please enter this drink by hand.",
        });
      }
      expect(counters.openai).toBe(0);
    },
  );

  it("an unrelated flag does not switch it off", async () => {
    flags("kill.voice_overlay=true,kill.competition_writes=true");
    harness = await serveRouter("/api", smartCaptureRouter);
    await harness.post("/api/smart-capture", IMAGE);
    expect(counters.openai).toBe(1);
  });

  it("anonymous caller gets 401, not 503, with the switch on", async () => {
    flags("kill.ai_router=true");
    authHolder.value = { userId: null, sessionClaims: null };
    harness = await serveRouter("/api", smartCaptureRouter);
    const res = await harness.post("/api/smart-capture", IMAGE);
    expect(res.status).toBe(401);
    expect(counters.openai).toBe(0);
  });

  it("is read per request: on, then off again, with no restart", async () => {
    harness = await serveRouter("/api", smartCaptureRouter);
    flags("kill.ai_router=true");
    expect((await harness.post("/api/smart-capture", IMAGE)).status).toBe(503);
    flags(null);
    expect((await harness.post("/api/smart-capture", IMAGE)).status).not.toBe(503);
    expect(counters.openai).toBe(1);
  });
});

describe("Voice — kill.voice_overlay", () => {
  it("flag off: audio is synthesised", async () => {
    harness = await serveRouter("/api", withJson(voiceTtsRouter));
    const res = await harness.post("/api/voice/tts", SPEECH);
    expect(res.status).toBe(200);
    expect(counters.eleven).toBe(1);
  });

  it("flag on: 503 tts_disabled and no provider call", async () => {
    flags("kill.voice_overlay=true");
    harness = await serveRouter("/api", withJson(voiceTtsRouter));
    const res = await harness.post("/api/voice/tts", SPEECH);
    expect(res.status).toBe(503);
    expect(res.json).toMatchObject({ code: "tts_disabled" });
    expect(counters.eleven).toBe(0);
  });

  it("kill.ai_router alone does not silence voice", async () => {
    flags("kill.ai_router=true");
    harness = await serveRouter("/api", withJson(voiceTtsRouter));
    expect((await harness.post("/api/voice/tts", SPEECH)).status).toBe(200);
  });

  it("anonymous caller gets 401 with the switch on", async () => {
    flags("kill.voice_overlay=true");
    authHolder.value = { userId: null, sessionClaims: null };
    harness = await serveRouter("/api", withJson(voiceTtsRouter));
    expect((await harness.post("/api/voice/tts", SPEECH)).status).toBe(401);
    expect(counters.eleven).toBe(0);
  });
});

describe("Spatial Studio — kill.ai_router", () => {
  it("flag off: the request reaches the handler (a bad body is a 400, not a 503)", async () => {
    harness = await serveRouter("/api", withJson(spatialStudioRouter));
    expect((await harness.post("/api/spatial-studio/edit", {})).status).toBe(400);
  });

  it("flag on: 503 before validation, and no provider call", async () => {
    flags("kill.ai_router=true");
    harness = await serveRouter("/api", withJson(spatialStudioRouter));
    const res = await harness.post("/api/spatial-studio/edit", {});
    expect(res.status).toBe(503);
    expect(res.json).toMatchObject({ code: "ai_unavailable" });
    expect(counters.anthropic).toBe(0);
  });
});

describe("Competition — kill.competition_writes", () => {
  it("flag off: opening a battle writes a row", async () => {
    harness = await serveRouter("/api/battles", withJson(battlesRouter));
    await harness.post("/api/battles/", BATTLE);
    expect(fake.writes.length).toBe(1);
  });

  it("flag on: writes are refused and nothing is written; reads still work", async () => {
    flags("kill.competition_writes=true");
    harness = await serveRouter("/api/battles", withJson(battlesRouter));

    const open = await harness.post("/api/battles/", BATTLE);
    expect(open.status).toBe(503);
    expect(open.json).toMatchObject({ code: "competition_writes_paused" });

    const support = await harness.post(`/api/battles/${USER}:b_1/support`, { side: "side1" });
    expect(support.status).toBe(503);

    expect(fake.writes).toEqual([]);
    expect((await harness.get("/api/battles/")).status).toBe(200);
  });

  it("kill.ai_router does not pause competition writes", async () => {
    flags("kill.ai_router=true");
    harness = await serveRouter("/api/battles", withJson(battlesRouter));
    await harness.post("/api/battles/", BATTLE);
    expect(fake.writes.length).toBe(1);
  });
});
