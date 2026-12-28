/**
 * Beta Sprint 003 (SS-03): nothing on a wearable-token path logs an error's
 * message.
 *
 * A failed token statement's message ends with the statement and its bound
 * parameters. For these statements the parameters are the encryption key and
 * the tokens. `describeProviderTokenError` (class name and SQLSTATE) is the
 * only description that may be logged or returned.
 *
 * Synthetic values only. No database, no network.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { DrizzleQueryError } from "drizzle-orm";

import { runProviderFetchSweep, serializeSweepErr } from "../providerKit/sweepLoop";

const KEY = "synthetic-key-not-a-secret";
const TOKEN = "AT_synthetic_token";

function failedTokenWrite(): Error {
  return new DrizzleQueryError(
    "insert into aforce_whoop_tokens (...) values ($1, pgp_sym_encrypt($2, $3))",
    ["user_1", TOKEN, KEY],
    Object.assign(new Error(`Wrong key ${KEY}`), { code: "39000" }),
  );
}

const leaks = (value: unknown): boolean => {
  const text = JSON.stringify(value);
  return text.includes(KEY) || text.includes(TOKEN) || /failed query|params/i.test(text);
};

describe("sweep logging", () => {
  it("the synthetic failure really does carry the key and token in its message", () => {
    expect(failedTokenWrite().message).toContain(KEY);
    expect(failedTokenWrite().message).toContain(TOKEN);
  });

  it("serializeSweepErr keeps the class name and SQLSTATE and nothing from the message", () => {
    const out = serializeSweepErr(failedTokenWrite());
    expect(out).toEqual({ name: "DrizzleQueryError", sqlState: "39000" });
    expect(leaks(out)).toBe(false);
  });

  it("an ordinary error is its name only", () => {
    expect(serializeSweepErr(new TypeError(`bad ${TOKEN}`))).toEqual({ name: "TypeError" });
    expect(serializeSweepErr(`thrown string ${TOKEN}`)).toEqual({ name: "UnknownError" });
  });

  it("a runOnce that throws a failed token write is tallied, and the log has no key or token", async () => {
    const lines: unknown[] = [];
    const capture = (obj: unknown, msg?: string): void => void lines.push({ obj, msg });
    const result = await runProviderFetchSweep({
      userIds: ["user_1"],
      runOnce: async () => {
        throw failedTokenWrite();
      },
      log: { info: capture, warn: capture, error: capture },
    } as unknown as Parameters<typeof runProviderFetchSweep>[0]);
    expect(result.byStatus.error).toBe(1);
    expect(lines.length).toBeGreaterThan(0);
    expect(JSON.stringify(lines)).toContain("DrizzleQueryError");
    expect(leaks(lines)).toBe(false);
  });
});

describe("wearable-token modules never log a raw error", () => {
  const SRC = path.resolve(__dirname, "../..");
  const WEARABLE = /(whoop|garmin|oura|strava|providerKit|providerToken|tokenStore)/i;
  // `err.message`, `String(err)`, `err.stack`, or the error object itself
  // handed to a logger (`{ err }`, `{ err, ...}`, `err: err`).
  const RAW = /\berr(or)?\.(message|stack)\b|String\(err(or)?\)|\{\s*err(or)?\s*[,}]|\berr(or)?:\s*err(or)?\s*[,}]/;

  function* sources(dir: string): Generator<string> {
    for (const name of readdirSync(dir)) {
      if (name === "__tests__" || name === "node_modules") continue;
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) yield* sources(full);
      else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) yield full;
    }
  }

  const wearable = [...sources(SRC)].filter((f) => WEARABLE.test(path.relative(SRC, f)));

  it("the modules were actually found", () => {
    expect(wearable.length).toBeGreaterThan(20);
  });

  it("no line reads an error's message or stack, or passes the error to a logger, unguarded", () => {
    const offenders: string[] = [];
    for (const file of wearable) {
      const text = readFileSync(file, "utf8");
      const lines = text.split("\n");
      lines.forEach((line, i) => {
        if (!RAW.test(line) || /^\s*(\/\/|\*|\/\*)/.test(line)) return;
        // The one allowed shape: the message of an error already shown NOT
        // to be a failed statement, a few lines above in the same expression.
        const guarded = lines.slice(Math.max(0, i - 4), i).some((l) => l.includes("isDatabaseQueryError(err)"));
        if (!guarded) offenders.push(`${path.relative(SRC, file)}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
