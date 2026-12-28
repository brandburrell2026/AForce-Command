/**
 * Route and guard behaviour of `GET /account/export` (SS-04 stage 5).
 *
 * This file proves WHO may call the endpoint and WHEN it runs. What the
 * export reads from the database is proved against a real PostgreSQL in
 * `lib/db/src/__tests__/accountExportExecutor.test.ts`. Neither file
 * substitutes for the other.
 */
import "../../lib/__tests__/_f5Env";
import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import express, { type RequestHandler } from "express";
import http from "node:http";
import type { AccountExportDocument } from "@workspace/db";

const { authHolder } = vi.hoisted(() => ({
  authHolder: {
    value: { userId: null as string | null, sessionClaims: null as unknown },
  },
}));
vi.mock("@clerk/express", () => ({
  getAuth: () => authHolder.value,
}));

import { accountDataExportEnabled, buildAccountExportRouter, type AccountExportDeps } from "../accountExport";

process.env["NODE_ENV"] = "test";

const USER_A = "user_2aAaAaAaAaAaAaAaAaAaAaAa";
const USER_B = "user_2bBbBbBbBbBbBbBbBbBbBbBb";
const PRIVATE_VALUE = "a-value-only-the-member-should-see";

const SAVED = {
  clerk: process.env["CLERK_SECRET_KEY"],
  cors: process.env["CORS_ALLOWED_ORIGINS"],
  flag: process.env["ACCOUNT_DATA_EXPORT_ENABLED"],
};
const restore = (name: string, value: string | undefined): void => {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
};
afterAll(() => {
  restore("CLERK_SECRET_KEY", SAVED.clerk);
  restore("CORS_ALLOWED_ORIGINS", SAVED.cors);
  restore("ACCOUNT_DATA_EXPORT_ENABLED", SAVED.flag);
});
beforeEach(() => {
  authHolder.value = { userId: null, sessionClaims: null };
  delete process.env["CLERK_SECRET_KEY"];
  delete process.env["CORS_ALLOWED_ORIGINS"];
  delete process.env["ACCOUNT_DATA_EXPORT_ENABLED"];
});

const authAs =
  (userId: string): RequestHandler =>
  (req, _res, next) => {
    req.userId = userId;
    next();
  };

const documentFor = (userId: string): AccountExportDocument => ({
  format: "aforce-member-data",
  version: 1,
  generatedAt: "2026-12-24T00:00:00.000Z",
  about: ["This file holds the information AFORCE keeps about you on its servers."],
  contents: [{ section: "aforce_intake_logs", label: "Water and AFORCE you logged", rows: 1 }],
  leftOut: [{ label: "WHOOP connection", reason: "Sign-in keys for a connected service. These are never exported." }],
  notInDatabase: [],
  complete: false,
  data: { aforce_intake_logs: [{ user_id: userId, note: PRIVATE_VALUE }] },
});

interface Opts {
  auth?: RequestHandler;
  enabled?: boolean | "env";
  limit?: number;
  statusLimit?: number;
  run?: ((userId: string) => Promise<AccountExportDocument>) | null;
}

async function harness(opts: Opts = {}) {
  const exportedFor: string[] = [];
  const logged: unknown[] = [];
  const run =
    opts.run === null
      ? undefined
      : (opts.run ??
        (async (userId: string) => {
          exportedFor.push(userId);
          return documentFor(userId);
        }));
  const deps: AccountExportDeps = {
    runExportReadOnly: run,
    exportEnabled: opts.enabled === "env" ? undefined : () => opts.enabled ?? true,
    destructiveAuth: opts.auth,
    destructiveRateLimit: opts.limit ? { limit: opts.limit } : undefined,
    statusRateLimit: opts.statusLimit ? { limit: opts.statusLimit } : undefined,
  };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const record = (...args: unknown[]): void => void logged.push(args);
    (req as unknown as { log: unknown }).log = { info: record, error: record, warn: record };
    next();
  });
  app.use("/account", buildAccountExportRouter(deps));
  const server: http.Server = app.listen(0);
  await new Promise<void>((r) => server.once("listening", () => r()));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const call = (init: RequestInit & { query?: string } = {}) =>
    fetch(`http://127.0.0.1:${port}/account/export${init.query ?? ""}`, init);
  const status = (init: RequestInit & { query?: string } = {}) =>
    fetch(`http://127.0.0.1:${port}/account/export/status${init.query ?? ""}`, init);
  return { call, status, exportedFor, logged, close: () => new Promise<void>((r) => server.close(() => r())) };
}

describe("GET /account/export is off unless switched on", () => {
  it("the environment switch is on only for exactly 'true'", () => {
    for (const value of [undefined, "", "1", "TRUE", "yes", "true "]) {
      restore("ACCOUNT_DATA_EXPORT_ENABLED", value);
      expect(accountDataExportEnabled(), String(value)).toBe(false);
    }
    process.env["ACCOUNT_DATA_EXPORT_ENABLED"] = "true";
    expect(accountDataExportEnabled()).toBe(true);
  });

  it("answers 503 and reads nothing while the switch is unset", async () => {
    const h = await harness({ auth: authAs(USER_A), enabled: "env" });
    try {
      const res = await h.call();
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: "account_export_unavailable" });
      expect(h.exportedFor).toEqual([]);
    } finally {
      await h.close();
    }
  });

  it("the deletion switch does not turn the export on", async () => {
    process.env["ACCOUNT_FULL_DELETION_ENABLED"] = "true";
    const h = await harness({ auth: authAs(USER_A), enabled: "env" });
    try {
      expect((await h.call()).status).toBe(503);
      expect(h.exportedFor).toEqual([]);
    } finally {
      delete process.env["ACCOUNT_FULL_DELETION_ENABLED"];
      await h.close();
    }
  });

  it("answers 503 where no database read is wired, even when switched on", async () => {
    const h = await harness({ auth: authAs(USER_A), run: null });
    try {
      expect((await h.call()).status).toBe(503);
    } finally {
      await h.close();
    }
  });
});

describe("GET /account/export: who may call it", () => {
  it("refuses a caller with no real session, and reads nothing", async () => {
    // A placeholder, as in the deletion endpoint test: it only has to be present.
    process.env["CLERK_SECRET_KEY"] = "sk_test_present";
    const h = await harness();
    try {
      const res = await h.call();
      expect(res.status).toBe(401);
      expect(h.exportedFor).toEqual([]);
    } finally {
      await h.close();
    }
  });

  it("refuses everyone when sign-in is not configured, and reads nothing", async () => {
    const h = await harness();
    try {
      const res = await h.call();
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: "auth_unavailable" });
      expect(h.exportedFor).toEqual([]);
    } finally {
      await h.close();
    }
  });

  it("exports the signed-in member, whatever the request says about anyone else", async () => {
    const h = await harness({ auth: authAs(USER_A) });
    try {
      const res = await h.call({
        query: `?userId=${USER_B}&user_id=${USER_B}`,
        headers: { "x-user-id": USER_B, "x-device-id": USER_B },
      });
      expect(res.status).toBe(200);
      expect(h.exportedFor).toEqual([USER_A]);
      const body = (await res.json()) as AccountExportDocument;
      expect(body.data["aforce_intake_logs"]).toEqual([{ user_id: USER_A, note: PRIVATE_VALUE }]);
      expect(JSON.stringify(body)).not.toContain(USER_B);
    } finally {
      await h.close();
    }
  });

  it("sends the file as a download that nothing may cache", async () => {
    const h = await harness({ auth: authAs(USER_A) });
    try {
      const res = await h.call();
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("content-disposition")).toBe('attachment; filename="aforce-my-data.json"');
      expect(res.headers.get("content-type")).toMatch(/application\/json/);
    } finally {
      await h.close();
    }
  });

  it("refuses a browser request from an origin that is not allowed, before reading", async () => {
    process.env["CORS_ALLOWED_ORIGINS"] = "https://app.example.test";
    const h = await harness({ auth: authAs(USER_A) });
    try {
      const res = await h.call({ headers: { origin: "https://elsewhere.example.test" } });
      expect(res.status).toBe(403);
      expect(h.exportedFor).toEqual([]);
    } finally {
      await h.close();
    }
  });

  it("is rate limited", async () => {
    const h = await harness({ auth: authAs(USER_A), limit: 2 });
    try {
      expect((await h.call()).status).toBe(200);
      expect((await h.call()).status).toBe(200);
      const third = await h.call();
      expect(third.status).toBe(429);
      expect(h.exportedFor).toHaveLength(2);
    } finally {
      await h.close();
    }
  });

  it("is a read: POST, PUT and DELETE have no route", async () => {
    const h = await harness({ auth: authAs(USER_A) });
    try {
      for (const method of ["POST", "PUT", "DELETE"]) {
        expect((await h.call({ method })).status, method).toBe(404);
      }
      expect(h.exportedFor).toEqual([]);
    } finally {
      await h.close();
    }
  });
});

describe("GET /account/export: what it never reveals", () => {
  it("logs counts only, never the document or a value from it", async () => {
    const h = await harness({ auth: authAs(USER_A) });
    try {
      await h.call();
      const logs = JSON.stringify(h.logged);
      // Sprint 005: "sent", never "complete", and the log says which it was.
      expect(logs).toContain("accountExport:export sent");
      expect(logs).not.toContain("export complete");
      expect(logs).toContain('"complete":false');
      expect(logs).toContain('"rows":1');
      expect(logs).not.toContain(PRIVATE_VALUE);
      expect(logs).not.toContain("aforce_intake_logs");
    } finally {
      await h.close();
    }
  });

  it("a failed read answers 500 with no detail, and logs only the error's name", async () => {
    const h = await harness({
      auth: authAs(USER_A),
      run: async () => {
        throw new Error(`relation broke near ${PRIVATE_VALUE}`);
      },
    });
    try {
      const res = await h.call();
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: "account_export_failed" });
      expect(JSON.stringify(h.logged)).not.toContain(PRIVATE_VALUE);
    } finally {
      await h.close();
    }
  });
});

describe("GET /account/export/status", () => {
  it("says unavailable while the switch is unset, and available only for exactly 'true'", async () => {
    const h = await harness({ auth: authAs(USER_A), enabled: "env" });
    try {
      const off = await h.status();
      expect(off.status).toBe(200);
      expect(await off.json()).toEqual({ available: false });
      for (const value of ["1", "TRUE", "yes", "true "]) {
        process.env["ACCOUNT_DATA_EXPORT_ENABLED"] = value;
        expect(await (await h.status()).json(), value).toEqual({ available: false });
      }
      process.env["ACCOUNT_DATA_EXPORT_ENABLED"] = "true";
      const on = await h.status();
      expect(await on.json()).toEqual({ available: true });
      expect(on.headers.get("cache-control")).toBe("no-store");
    } finally {
      await h.close();
    }
  });

  it("says unavailable where no database read is wired, even when switched on", async () => {
    const h = await harness({ auth: authAs(USER_A), run: null });
    try {
      expect(await (await h.status()).json()).toEqual({ available: false });
    } finally {
      await h.close();
    }
  });

  it("the deletion switch does not make the export available", async () => {
    process.env["ACCOUNT_FULL_DELETION_ENABLED"] = "true";
    const h = await harness({ auth: authAs(USER_A), enabled: "env" });
    try {
      expect(await (await h.status()).json()).toEqual({ available: false });
    } finally {
      delete process.env["ACCOUNT_FULL_DELETION_ENABLED"];
      await h.close();
    }
  });

  it("refuses a caller with no real session, and one when sign-in is not configured", async () => {
    process.env["CLERK_SECRET_KEY"] = "sk_test_present";
    const h = await harness();
    try {
      const res = await h.status();
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "unauthorized" });
      delete process.env["CLERK_SECRET_KEY"];
      expect((await h.status()).status).toBe(503);
    } finally {
      await h.close();
    }
  });

  it("refuses a browser request from an origin that is not allowed", async () => {
    process.env["CORS_ALLOWED_ORIGINS"] = "https://app.example.test";
    const h = await harness({ auth: authAs(USER_A) });
    try {
      expect((await h.status({ headers: { origin: "https://elsewhere.example.test" } })).status).toBe(403);
      expect((await h.status({ headers: { origin: "https://app.example.test" } })).status).toBe(200);
    } finally {
      await h.close();
    }
  });

  it("reads no member data and says nothing about anyone", async () => {
    const h = await harness({ auth: authAs(USER_A) });
    try {
      const res = await h.status({ query: `?userId=${USER_B}`, headers: { "x-user-id": USER_B } });
      const body = await res.text();
      expect(body).toBe('{"available":true}');
      expect(h.exportedFor).toEqual([]);
      expect(JSON.stringify(h.logged)).not.toContain(USER_A);
    } finally {
      await h.close();
    }
  });

  it("never uses one of the member's export attempts", async () => {
    const h = await harness({ auth: authAs(USER_A), limit: 2 });
    try {
      for (let i = 0; i < 6; i += 1) expect((await h.status()).status).toBe(200);
      expect((await h.call()).status).toBe(200);
      expect((await h.call()).status).toBe(200);
      expect((await h.call()).status).toBe(429);
      // And an exhausted export bucket does not block the status check.
      expect((await h.status()).status).toBe(200);
    } finally {
      await h.close();
    }
  });

  it("has its own limit", async () => {
    const h = await harness({ auth: authAs(USER_A), statusLimit: 2 });
    try {
      expect((await h.status()).status).toBe(200);
      expect((await h.status()).status).toBe(200);
      expect((await h.status()).status).toBe(429);
      expect((await h.call()).status).toBe(200);
    } finally {
      await h.close();
    }
  });

  it("is a read: POST has no route", async () => {
    const h = await harness({ auth: authAs(USER_A) });
    try {
      expect((await h.status({ method: "POST" })).status).toBe(404);
    } finally {
      await h.close();
    }
  });
});
