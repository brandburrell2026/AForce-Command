/**
 * SS-03 step 2 — the plaintext clearing loop is off by default and only
 * works on providers whose encryption key is configured.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  PROVIDER_TOKEN_KEY_VARS,
  PROVIDER_TOKEN_PLAINTEXT_CLEAR_INTERVAL_VAR as INTERVAL,
  maybeStartProviderTokenPlaintextClear,
  providerTokenPlaintextClearEnabled,
} from "../providerTokenPlaintextClearBootstrap";

const db = {} as NodePgDatabase<Record<string, unknown>>;
const makeLog = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });
const page = (over: Record<string, unknown> = {}) => ({
  scanned: 0, cleared: 0, skipped: 0, failed: 0, nextAfterUserId: null, ...over,
});

const handles: Array<{ stop: () => void }> = [];
afterEach(() => {
  handles.splice(0).forEach((h) => h.stop());
});
function start(env: Record<string, string | undefined>, retireFn = vi.fn(async () => page())) {
  const log = makeLog();
  const handle = maybeStartProviderTokenPlaintextClear({ db, log, env, retireFn: retireFn as never });
  if (handle) handles.push(handle);
  return { handle, log, retireFn };
}

describe("providerTokenPlaintextClear bootstrap", () => {
  it("names the four provider key variables", () => {
    expect(PROVIDER_TOKEN_KEY_VARS.map((p) => p.keyVar)).toEqual([
      "WHOOP_TOKEN_ENCRYPTION_KEY",
      "GARMIN_TOKEN_ENCRYPTION_KEY",
      "OURA_TOKEN_ENCRYPTION_KEY",
      "STRAVA_TOKEN_ENCRYPTION_KEY",
    ]);
  });

  it("is off, quietly, when the interval is not set", () => {
    const { handle, log } = start({ WHOOP_TOKEN_ENCRYPTION_KEY: "k" });
    expect(handle).toBeNull();
    expect(log.warn).not.toHaveBeenCalled();
    expect(providerTokenPlaintextClearEnabled({})).toBe(false);
    expect(providerTokenPlaintextClearEnabled({ [INTERVAL]: "" })).toBe(false);
  });

  it.each(["0", "-5", "abc", "Infinity"])("ignores a bad interval %s with a warning", (bad) => {
    const { handle, log } = start({ [INTERVAL]: bad, WHOOP_TOKEN_ENCRYPTION_KEY: "k" });
    expect(handle).toBeNull();
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(providerTokenPlaintextClearEnabled({ [INTERVAL]: bad })).toBe(false);
  });

  it("refuses, loudly, when the interval is set but no key is", () => {
    const { handle, log } = start({ [INTERVAL]: "60000", WHOOP_TOKEN_ENCRYPTION_KEY: "   " });
    expect(handle).toBeNull();
    expect(log.warn).toHaveBeenCalledTimes(1);
  });

  it("only works on providers that have a key, each with its own key", async () => {
    const { handle, retireFn } = start({
      [INTERVAL]: "60000",
      WHOOP_TOKEN_ENCRYPTION_KEY: "whoop-key",
      OURA_TOKEN_ENCRYPTION_KEY: "oura-key",
    });
    expect(handle?.tables).toEqual(["aforce_whoop_tokens", "aforce_oura_tokens"]);
    await handle!.tick();
    expect(retireFn.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      ["aforce_whoop_tokens", "whoop-key"],
      ["aforce_oura_tokens", "oura-key"],
    ]);
  });

  it("never logs a key or token value at start or per page", async () => {
    const retireFn = vi.fn(async () => page({ scanned: 2, cleared: 2 }));
    const { handle, log } = start({ [INTERVAL]: "60000", WHOOP_TOKEN_ENCRYPTION_KEY: "whoop-key-value" }, retireFn);
    await handle!.tick();
    const logged = JSON.stringify([...log.info.mock.calls, ...log.warn.mock.calls]);
    expect(logged).not.toContain("whoop-key-value");
    expect(log.info).toHaveBeenCalledWith(
      { table: "aforce_whoop_tokens", scanned: 2, cleared: 2, skipped: 0, failed: 0 },
      expect.any(String),
    );
  });

  it("carries the page cursor forward and starts over at the end", async () => {
    const retireFn = vi
      .fn()
      .mockResolvedValueOnce(page({ scanned: 100, cleared: 100, nextAfterUserId: "u100" }))
      .mockResolvedValueOnce(page({ scanned: 3, cleared: 3 }))
      .mockResolvedValue(page());
    const { handle } = start({ [INTERVAL]: "60000", WHOOP_TOKEN_ENCRYPTION_KEY: "k" }, retireFn);
    await handle!.tick();
    await handle!.tick();
    await handle!.tick();
    expect(retireFn.mock.calls.map((c) => c[4])).toEqual([null, "u100", null]);
  });

  it("survives a failing provider and still runs the others", async () => {
    const retireFn = vi.fn(async (_db: unknown, table: string) => {
      if (table === "aforce_whoop_tokens") throw new Error("boom");
      return page({ scanned: 1, cleared: 1 });
    });
    const { handle, log } = start(
      { [INTERVAL]: "60000", WHOOP_TOKEN_ENCRYPTION_KEY: "k", STRAVA_TOKEN_ENCRYPTION_KEY: "k2" },
      retireFn as never,
    );
    await expect(handle!.tick()).resolves.toBeUndefined();
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(retireFn).toHaveBeenCalledTimes(2);
  });

  it("a failed tick logs the error's name and SQLSTATE, never its message, parameters or cause", async () => {
    const KEY = "synthetic-key-not-a-secret";
    const failure = Object.assign(
      new Error(`Failed query: select pgp_sym_decrypt(x, $1)\nparams: ${KEY},AT_synthetic`),
      { name: "DrizzleQueryError", cause: Object.assign(new Error(`bad ${KEY}`), { code: "39000" }) },
    );
    const retireFn = vi.fn(async () => {
      throw failure;
    });
    const { handle, log } = start(
      { [INTERVAL]: "60000", WHOOP_TOKEN_ENCRYPTION_KEY: KEY },
      retireFn as never,
    );
    await expect(handle!.tick()).resolves.toBeUndefined();
    expect(log.error).toHaveBeenCalledTimes(1);
    const [payload, message] = log.error.mock.calls[0]!;
    expect(payload).toEqual({
      errorName: "DrizzleQueryError",
      sqlState: "39000",
      table: "aforce_whoop_tokens",
    });
    expect(message).toBe("providerTokenPlaintextClear: tick failed");
    // Booleans, so a failure here never prints what leaked.
    const logged = JSON.stringify(log.error.mock.calls);
    expect(logged.includes(KEY)).toBe(false);
    expect(logged.includes("AT_synthetic")).toBe(false);
    expect(/failed query|params/i.test(logged)).toBe(false);
  });

  it("does not overlap a tick that is still running", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const retireFn = vi.fn(async () => {
      await gate;
      return page();
    });
    const { handle } = start({ [INTERVAL]: "60000", WHOOP_TOKEN_ENCRYPTION_KEY: "k" }, retireFn);
    const first = handle!.tick();
    await handle!.tick();
    expect(retireFn).toHaveBeenCalledTimes(1);
    release();
    await first;
  });
});
