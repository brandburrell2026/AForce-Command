/**
 * Beta Sprint 003 (SS-04): no table outside the registry.
 *
 * `accountDeletionRegistry.test.ts` fails when `./schema` gains a table the
 * registry does not name. A table created by raw SQL (a migration file, or a
 * `CREATE TABLE` string in server code) never appears in `./schema`, so it
 * could hold member data and sit outside deletion and export unnoticed.
 *
 * This reads the repository's SQL and server sources. Every table they
 * create must be in the deletion registry (and so, by the export registry's
 * own law, in the export registry) or in `REVIEWED_NON_MEMBER_TABLES` with
 * the reason a person wrote down.
 *
 * Pure, unit lane: reads files, no database.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { ACCOUNT_DELETION_REGISTRY } from "../accountDeletionRegistry";

const REPO = path.resolve(__dirname, "../../../..");
const ROOTS = ["lib", "artifacts/api-server", "scripts"];
const SKIP_DIR = new Set(["node_modules", "dist", "build", ".git", "__tests__", "__integration__", "test-stubs"]);

/** Tables created outside `./schema` that were read and hold no member's data. */
const REVIEWED_NON_MEMBER_TABLES: Readonly<Record<string, string>> = {
  founder_intelligence:
    "Founder command-centre ledger (config, public research scans, spend). Written only behind " +
    "requireFounder. A usage row records the acting founder's id in body.actor; see the open " +
    "question in docs/release/SPRINT003-PRIVACY.md.",
};

const CREATE_TABLE = /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:"?public"?\.)?"?([a-z_][a-z0-9_]*)"?/gi;

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIR.has(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) yield* files(full);
    else if (/\.(sql|ts)$/.test(name) && !/\.test\.ts$/.test(name)) yield full;
  }
}

const created = new Map<string, string[]>();
let scanned = 0;
for (const root of ROOTS) {
  for (const file of files(path.join(REPO, root))) {
    scanned += 1;
    for (const match of readFileSync(file, "utf8").matchAll(CREATE_TABLE)) {
      const table = match[1]!.toLowerCase();
      created.set(table, [...(created.get(table) ?? []), path.relative(REPO, file)]);
    }
  }
}

describe("tables created by raw SQL are inside account deletion and export", () => {
  it("the sources were actually read", () => {
    expect(scanned).toBeGreaterThan(100);
    expect(created.has("aforce_ai_usage")).toBe(true);
    expect(created.has("aforce_signup_notifications")).toBe(true);
  });

  it("every such table has a deletion decision or a written review", () => {
    const unknown = [...created.entries()]
      .filter(([table]) => !(table in ACCOUNT_DELETION_REGISTRY) && !(table in REVIEWED_NON_MEMBER_TABLES))
      .map(([table, where]) => `${table} (${where[0]})`)
      .sort();
    expect(unknown).toEqual([]);
  });

  it("the review list holds no table the registry already covers, and none that is gone", () => {
    for (const table of Object.keys(REVIEWED_NON_MEMBER_TABLES)) {
      expect(table in ACCOUNT_DELETION_REGISTRY, table).toBe(false);
      expect(created.has(table), `${table} is no longer created anywhere`).toBe(true);
    }
  });
});
