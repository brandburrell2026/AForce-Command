/**
 * Stop-ship SS-26 / Master Directive M64 / beta trace B-S6.
 *
 * A deployed server refuses every alcohol entry, because no age or regional
 * check exists. Offline: no database, no network, no live call. The policy is
 * pure; the two routes are read as text to prove they consult it before they
 * touch anything.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  AGE_RESTRICTED_RECORDED_DRINK_CATEGORIES,
  ALCOHOL_ENTRY_REFUSED_CODE,
  alcoholEntriesAccepted,
  recordedDrinkCategoryRefused,
} from "../../../lib/alcoholEntryPolicy";
import { RECORDED_DRINK_CATEGORY_IDS, recordedDrinkSchema } from "../recordedDrinksContract";

const src = resolve(__dirname, "../../..");
const read = (rel: string) => readFileSync(resolve(src, rel), "utf8");

describe("alcohol entry policy", () => {
  it.each([["production"], ["staging"], ["preview"], [""], [undefined], ["Production"], ["dev"], ["DEVELOPMENT"], [" test"]])(
    "refuses when NODE_ENV is %j",
    (env) => {
      expect(alcoholEntriesAccepted({ NODE_ENV: env })).toBe(false);
      expect(recordedDrinkCategoryRefused("alcohol", { NODE_ENV: env })).toBe(true);
    },
  );

  it.each([["development"], ["test"]])("accepts only on a developer's machine (%s)", (env) => {
    expect(alcoholEntriesAccepted({ NODE_ENV: env })).toBe(true);
    expect(recordedDrinkCategoryRefused("alcohol", { NODE_ENV: env })).toBe(false);
  });

  it("a value that is absent altogether refuses", () => {
    expect(alcoholEntriesAccepted({})).toBe(false);
  });

  it("refuses alcohol and nothing else", () => {
    expect(AGE_RESTRICTED_RECORDED_DRINK_CATEGORIES).toEqual(["alcohol"]);
    for (const id of RECORDED_DRINK_CATEGORY_IDS) {
      expect(recordedDrinkCategoryRefused(id, { NODE_ENV: "production" })).toBe(id === "alcohol");
    }
  });

  it("the refused category is one the input contract really accepts, so the refusal is reachable", () => {
    const body = { categoryId: "alcohol", displayName: "Beer", ozAmount: 12 };
    expect(recordedDrinkSchema.safeParse(body).success).toBe(true);
  });

  it("has no operator switch: nothing but NODE_ENV is read", () => {
    const policy = read("lib/alcoholEntryPolicy.ts");
    const code = policy.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect([...new Set([...code.matchAll(/env\.(\w+)/g)].map((m) => m[1]))]).toEqual(["NODE_ENV"]);
    expect(code).not.toMatch(/process\.env\[/);
    expect(code).not.toMatch(/isEnabled|AFORCE_FLAGS|featureFlags/);
    expect(code).not.toMatch(/^import /m);
  });
});

describe("POST /aforce/drinks refuses alcohol before any write", () => {
  const route = read("routes/aforce/recordedDrinks.ts");
  const post = route.slice(route.indexOf('router.post("/drinks"'), route.indexOf('router.get("/drinks"'));

  it("checks the category after validation and before the member or the database is touched", () => {
    const check = post.indexOf("recordedDrinkCategoryRefused(parsed.data.categoryId)");
    expect(check).toBeGreaterThan(post.indexOf("safeParse"));
    expect(check).toBeLessThan(post.indexOf("resolveUserId"));
    expect(check).toBeLessThan(post.indexOf("db\n"));
    expect(check).toBeLessThan(post.indexOf(".insert("));
  });

  it("answers 403 with the stable code", () => {
    expect(post).toMatch(/status\(403\)\.json\(\{ error: ALCOHOL_ENTRY_REFUSED_CODE, code: ALCOHOL_ENTRY_REFUSED_CODE \}\)/);
    expect(ALCOHOL_ENTRY_REFUSED_CODE).toBe("alcohol_entry_unavailable");
  });
});

describe("POST /aforce/social/drink refuses before any state is read", () => {
  const route = read("routes/aforce/social.ts");
  const start = route.indexOf('router.post("/social/drink"');
  const handler = route.slice(start, route.indexOf("router.post(", start + 10));

  it("every drink type this route takes is alcohol", () => {
    const types = /const drinkTypeEnum = z\.enum\(\[([^\]]+)\]\)/.exec(route)![1]!;
    expect(types.replace(/["\s]/g, "").split(",")).toEqual(["beer", "wine", "cocktail", "liquor", "hard_seltzer", "custom"]);
  });

  it("the refusal is the first thing the handler does", () => {
    const check = handler.indexOf("alcoholEntriesAccepted()");
    expect(check).toBeGreaterThan(0);
    for (const later of ["safeParse", "resolveUserId", "readSocial", "updateUserState", "broadcastState"]) {
      expect(handler.indexOf(later)).toBeGreaterThan(check);
    }
    expect(handler).toContain("sendApiError(req, res, 403, ALCOHOL_ENTRY_REFUSED_CODE)");
  });
});

describe("no other route stores an alcohol entry", () => {
  function files(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      if (name === "__tests__" || name === "node_modules") continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) files(full, out);
      else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) out.push(full);
    }
    return out;
  }

  it("the alcohol category and the Social drink types are named only in the audited files", () => {
    const hits = files(src)
      .filter((f) => /["']alcohol["']|["']hard_seltzer["']/.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(src.length + 1))
      .sort();
    // smartCapture.ts classifies a photo and returns a label; it stores nothing.
    expect(hits).toEqual([
      "lib/alcoholEntryPolicy.ts",
      "routes/aforce/recordedDrinksContract.ts",
      "routes/aforce/social.ts",
      "routes/smartCapture.ts",
    ]);
  });

  it("the scored intake rail has no alcohol fluid type", () => {
    const state = read("lib/aforceState.ts");
    const fluid = state.slice(state.indexOf("AFORCE_FLUID_TYPES"), state.indexOf("export type FluidType"));
    expect(fluid).not.toMatch(/alcohol|beer|wine|liquor|cocktail/i);
  });
});
