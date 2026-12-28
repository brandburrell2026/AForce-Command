/**
 * BETA SPRINT 004 FOLLOW-UP (G5) — the route a phone uses, with nobody signed
 * in, to stop Travel alerts for a registration it made.
 *
 * Synthetic and offline: a local HTTP listener on 127.0.0.1 in front of an
 * in-process PostgreSQL (PGlite). No external request is made.
 */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import express from "express";
import http from "node:http";
import { travelAlertBindingInput } from "@workspace/api-zod";
const auth = vi.hoisted(() => ({ owner: null as string | null }));
vi.mock("@clerk/express", () => ({ getAuth: () => ({ userId: auth.owner }) }));
vi.mock("../../lib/aforceState", () => ({ DEFAULT_USER_ID: "default" }));
import { buildTravelIntelligenceRouter } from "../travelIntelligence";
import { TravelRepository } from "../../lib/travel/repository";

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const db = new PGlite();
const query = async (sql: string, p?: unknown[]) => {
  const r = await db.query(sql, p);
  return { ...r, rowCount: r.affectedRows ?? r.rows.length };
};
const repo = new TravelRepository({
  query,
  connect: async () => ({ query, release() {} }),
} as never);
const gate = { on: true };
const PHONE = "phone-synthetic";
const TOKEN = "ExpoPushToken[synthetic]";
const release = {
  deviceId: PHONE,
  proof: sha(TOKEN),
  binding: sha(travelAlertBindingInput("A", PHONE)),
};
let server: http.Server, base: string;
beforeAll(async () => {
  await db.exec(
    await readFile(
      new URL(
        "../../../../../lib/db/migrations/20261029_travel_intelligence.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const app = express();
  app.use(
    "/api/travel/intelligence",
    buildTravelIntelligenceRouter(
      async () => repo,
      () => gate.on,
    ),
  );
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/travel/intelligence`;
});
beforeEach(async () => {
  auth.owner = null; // nobody is signed in on the phone
  gate.on = true;
  vi.stubEnv("CLERK_SECRET_KEY", "synthetic-local-test");
  vi.stubEnv("AFORCE_TRAVEL_MEMBER_IDS", "A");
  await db.exec("TRUNCATE aforce_travel_accounts CASCADE");
  await repo.device("A", PHONE, "cipher", sha(TOKEN), true);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db.close();
});
const post = (body: unknown) =>
  fetch(base + "/device/release", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const enabled = async () =>
  (await query("SELECT enabled FROM aforce_travel_devices")).rows.map(
    (r) => (r as { enabled: boolean }).enabled,
  );

describe("POST /travel/intelligence/device/release", () => {
  it("works with nobody signed in, and for a caller who is not in the pilot", async () => {
    const signedOut = await post(release);
    expect(signedOut.status).toBe(200);
    expect(await signedOut.json()).toEqual({ released: true });
    expect(await enabled()).toEqual([false]);

    await repo.device("A", PHONE, "cipher", sha(TOKEN), true);
    auth.owner = "someone-else-on-this-phone";
    expect((await post(release)).status).toBe(200);
    expect(await enabled()).toEqual([false]);
  });

  it("gives the same answer whether or not a registration matched, and returns no member data", async () => {
    const unknown = await post({ ...release, proof: sha("no such token") });
    expect(unknown.status).toBe(200);
    expect(await unknown.text()).toBe(JSON.stringify({ released: true }));
    expect(await enabled(), "and nothing was switched off").toEqual([true]);
    expect(unknown.headers.get("cache-control")).toBe("private, no-store");
  });

  it("refuses a request that names a member or carries anything extra", async () => {
    for (const body of [
      { ...release, userId: "A" },
      { ...release, token: TOKEN },
      { deviceId: PHONE, proof: sha(TOKEN) },
      { ...release, proof: TOKEN },
      { ...release, binding: "A" },
      {},
    ])
      expect((await post(body)).status).toBe(400);
    expect(await enabled()).toEqual([true]);
  });

  it("is not reachable while Travel Intelligence is not activated", async () => {
    gate.on = false;
    expect((await post(release)).status).toBe(503);
    expect(await enabled(), "and it did nothing").toEqual([true]);
  });

  it("opens nothing else: every other route still needs sign-in", async () => {
    expect((await fetch(base + "/state")).status).toBe(401);
    expect(
      (
        await fetch(base + "/device", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId: PHONE }),
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await fetch(base + "/device", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deviceId: PHONE,
            token: TOKEN,
            enabled: false,
            consent: true,
          }),
        })
      ).status,
    ).toBe(401);
  });

  it("a signed-in member's late 'off' through the route does not erase the next member", async () => {
    vi.stubEnv("AFORCE_TRAVEL_MEMBER_IDS", "A,B");
    vi.stubEnv("AFORCE_TRAVEL_MONITOR_ENABLED", "true");
    vi.stubEnv("TRAVELGATE_BRIDGE_KEY", "a".repeat(64));
    await repo.device("B", PHONE, "cipher-b", sha(TOKEN), true, [
      release.binding,
    ]);
    auth.owner = "A";
    const late = await fetch(base + "/device", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: PHONE,
        token: TOKEN,
        enabled: false,
        consent: true,
      }),
    });
    expect(late.status).toBe(200);
    expect(
      (
        await query(
          "SELECT user_id,token_ciphertext,enabled FROM aforce_travel_devices",
        )
      ).rows,
    ).toEqual([{ user_id: "B", token_ciphertext: "cipher-b", enabled: true }]);
  });

  describe("Beta Sprint 005: a member's late 'on' through the route", () => {
    const bindingB = sha(travelAlertBindingInput("B", PHONE));
    const rows = async () =>
      (
        await query(
          "SELECT user_id,token_ciphertext,enabled FROM aforce_travel_devices ORDER BY user_id",
        )
      ).rows;
    const enable = (extra: Record<string, unknown> = {}) =>
      fetch(base + "/device", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: PHONE,
          token: TOKEN,
          enabled: true,
          consent: true,
          ...extra,
        }),
      });
    beforeEach(() => {
      vi.stubEnv("AFORCE_TRAVEL_MEMBER_IDS", "A,B");
      vi.stubEnv("AFORCE_TRAVEL_MONITOR_ENABLED", "true");
      vi.stubEnv("TRAVELGATE_BRIDGE_KEY", "a".repeat(64));
    });

    it("B, whose phone knows A's registration, takes the phone over", async () => {
      auth.owner = "B";
      const response = await enable({ replaces: [release.binding] });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ enabled: true });
      expect(await rows()).toMatchObject([{ user_id: "B", enabled: true }]);
    });

    it("A's request, written before B registered and arriving after, is refused and changes nothing", async () => {
      await repo.device("B", PHONE, "cipher-b", sha(TOKEN), true, [
        release.binding,
      ]);
      const accounts = async () =>
        (
          await query(
            "SELECT user_id,monitoring,next_check_at FROM aforce_travel_accounts ORDER BY user_id",
          )
        ).rows;
      const accountsBefore = await accounts();
      auth.owner = "A";
      for (const late of [
        await enable(), // an app from before this change sends no list
        await enable({ replaces: [] }),
        await enable({ replaces: [release.binding] }), // A cannot name B
      ]) {
        expect(late.status).toBe(409);
        const answer = await late.json();
        expect(answer).toEqual({
          error: "Flight-change alerts could not be turned on for this device.",
          code: "travel_alerts_held",
        });
        expect(JSON.stringify(answer), "says nothing about B").not.toMatch(
          /B|binding|current/,
        );
      }
      expect(await rows(), "B is exactly as B was").toEqual([
        { user_id: "B", token_ciphertext: "cipher-b", enabled: true },
      ]);
      expect(await accounts(), "and nothing about either account").toEqual(
        accountsBefore,
      );
      // MUTATION: drop the check in `repo.device` → B's row is deleted and
      // A's is written in its place.
    });

    it("the list is digests only, and bounded", async () => {
      auth.owner = "B";
      for (const replaces of [
        ["A"],
        [TOKEN],
        "not-a-list",
        Array.from({ length: 9 }, () => bindingB),
      ])
        expect((await enable({ replaces })).status).toBe(400);
      expect(await rows()).toMatchObject([{ user_id: "A", enabled: true }]);
    });
  });

  it("the legacy /travel route stores no device, token or alert, so it has no such case", async () => {
    const source = await readFile(
      new URL("../travel.ts", import.meta.url),
      "utf8",
    );
    expect(source).not.toMatch(
      /aforce_travel_|repository|deviceId|token_hash|\.device\(/,
    );
    expect(source.match(/router\.(get|post|put|delete|patch)\(/g)).toEqual([
      "router.post(",
    ]);
  });
});
