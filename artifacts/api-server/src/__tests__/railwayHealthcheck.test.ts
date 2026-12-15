/**
 * The deploy health check and the route it points at must not drift apart.
 *
 * Railway calls a path on every new deployment and refuses to route traffic
 * until it answers 2xx. The path and timeout are SERVICE SETTINGS
 * (`deploy.healthcheckPath`, `deploy.healthcheckTimeout`); the values of record
 * are written in docs/runbooks/deploy-health-check.md. They are deliberately
 * NOT in railway.toml: Railway stops reading that file on 1 January 2027, so a
 * value kept only there would silently stop applying.
 *
 * Three ways this goes wrong silently, all pinned here:
 *
 *   - the path of record stops matching a mounted route → every deploy fails
 *     its check (a 404 is not a 2xx);
 *   - the route stops distinguishing critical from optional → either a broken
 *     deploy goes live, or an optional outage blocks all deploys;
 *   - the setting is put back in railway.toml, where it will be ignored.
 *
 * The request is sent the way Railway sends it: unauthenticated, with the
 * Host header `healthcheck.railway.app`.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http, { type Server } from "node:http";
import { readFileSync } from "node:fs";
import path from "node:path";

const poolQueryMock = vi.fn();
vi.mock("@workspace/db", () => ({
  pool: { query: (...a: unknown[]) => poolQueryMock(...a) },
  db: {},
}));
vi.mock("../lib/logger", () => ({
  logger: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} },
}));

import healthRouter from "../routes/health";
import { registerCheck, __resetDrainForTests, beginDrain } from "../health/checks";

const REPO_ROOT = path.resolve(__dirname, "../../../..");
const RAILWAY_TOML = readFileSync(path.join(REPO_ROOT, "railway.toml"), "utf8");
const RUNBOOK = readFileSync(path.join(REPO_ROOT, "docs/runbooks/deploy-health-check.md"), "utf8");

/** The values of record. The runbook must state exactly these. */
const HEALTHCHECK_PATH = "/api/healthz/deep";
const HEALTHCHECK_TIMEOUT_SECONDS = 120;

/** One row of the runbook's settings table: `| \`key\` | \`value\` |`. */
function runbookSetting(key: string): string | null {
  const row = RUNBOOK.split("\n").find((line) => line.startsWith(`| \`${key}\``));
  return row?.split("|")[2]?.trim().replace(/^`|`$/g, "") ?? null;
}

const ENV_KEYS = ["NODE_ENV", "CLERK_SECRET_KEY", "DATABASE_URL", "REDIS_URL"] as const;
let prevEnv: Record<string, string | undefined> = {};
let server: Server;
let port = 0;

/** A GET shaped like Railway's: no credentials, Railway's Host header. */
function railwayProbe(urlPath: string): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path: urlPath, method: "GET", headers: { Host: "healthcheck.railway.app" } },
      (res) => {
        let text = "";
        res.on("data", (c) => (text += c));
        res.on("end", () => {
          let body: Record<string, unknown> = {};
          try {
            body = JSON.parse(text) as Record<string, unknown>;
          } catch {
            /* a non-JSON body is itself a failure the assertions will show */
          }
          resolve({ status: res.statusCode ?? 0, body });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

beforeEach(async () => {
  prevEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  process.env["NODE_ENV"] = "production";
  process.env["CLERK_SECRET_KEY"] = "sk_configured";
  process.env["DATABASE_URL"] = "postgres://test";
  delete process.env["REDIS_URL"];
  poolQueryMock.mockReset();
  poolQueryMock.mockResolvedValue({ rows: [{ "?column?": 1 }] });
  __resetDrainForTests();
  const app = express();
  // Mounted exactly as app.ts mounts the API router.
  app.use("/api", healthRouter);
  server = app.listen(0);
  await new Promise<void>((r) => server.once("listening", () => r()));
  const address = server.address();
  port = typeof address === "object" && address ? address.port : 0;
});

afterEach(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  __resetDrainForTests();
  for (const k of ENV_KEYS) {
    if (prevEnv[k] === undefined) delete process.env[k];
    else process.env[k] = prevEnv[k];
  }
});

describe("deploy health check", () => {
  it("the runbook states the path and a bounded timeout", () => {
    expect(runbookSetting("deploy.healthcheckPath")).toBe(HEALTHCHECK_PATH);
    expect(Number(runbookSetting("deploy.healthcheckTimeout"))).toBe(HEALTHCHECK_TIMEOUT_SECONDS);
    expect(HEALTHCHECK_TIMEOUT_SECONDS).toBeGreaterThanOrEqual(60);
    expect(HEALTHCHECK_TIMEOUT_SECONDS).toBeLessThanOrEqual(300);
  });

  it("railway.toml does not carry the setting, because Railway will stop reading that file", () => {
    const uncommented = RAILWAY_TOML.split("\n").filter((line) => !line.trim().startsWith("#")).join("\n");
    expect(uncommented).not.toMatch(/healthcheck/i);
  });

  it("healthy: Railway's probe gets a 2xx, so the deploy goes live", async () => {
    const r = await railwayProbe(HEALTHCHECK_PATH);
    expect(r.status).toBe(200);
    expect(r.body["status"]).toBe("ok");
  });

  it("database unreachable: 503, so the deploy never receives traffic", async () => {
    poolQueryMock.mockRejectedValue(new Error("connect ECONNREFUSED"));
    const r = await railwayProbe(HEALTHCHECK_PATH);
    expect(r.status).toBe(503);
    expect(r.body["status"]).toBe("unready");
  });

  it("database hangs: 503 within the check's own timeout, not a hung probe", async () => {
    poolQueryMock.mockReturnValue(new Promise(() => {}));
    const started = Date.now();
    const r = await railwayProbe(HEALTHCHECK_PATH);
    expect(r.status).toBe(503);
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it("sign-in secret missing in production: 503", async () => {
    delete process.env["CLERK_SECRET_KEY"];
    expect((await railwayProbe(HEALTHCHECK_PATH)).status).toBe(503);
  });

  it("an optional dependency down: still 2xx (degraded), so deploys are not blocked", async () => {
    registerCheck({
      name: "optional-integration-under-test",
      critical: false,
      run: async () => {
        throw new Error("third party is down");
      },
    });
    const r = await railwayProbe(HEALTHCHECK_PATH);
    expect(r.status).toBe(200);
    expect(r.body["status"]).toBe("degraded");
    const names = (r.body["checks"] as Array<{ name: string; ok: boolean }>).filter((c) => !c.ok).map((c) => c.name);
    expect(names).toEqual(["optional-integration-under-test"]);
  });

  it("the cheap liveness route stays dependency-free", async () => {
    poolQueryMock.mockRejectedValue(new Error("connect ECONNREFUSED"));
    expect((await railwayProbe("/api/healthz")).status).toBe(200);
  });

  it("a draining instance answers 503 on both routes", async () => {
    beginDrain();
    expect((await railwayProbe("/api/healthz")).status).toBe(503);
    expect((await railwayProbe(HEALTHCHECK_PATH)).status).toBe(503);
  });
});
