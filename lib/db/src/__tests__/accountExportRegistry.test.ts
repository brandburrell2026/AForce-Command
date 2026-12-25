/**
 * Completeness laws for the member data export registry (SS-04, stage 5).
 *
 * The deletion registry cannot fall behind the schema (its own test). These
 * tests make sure the export registry cannot fall behind the deletion
 * registry, never exports a secret column, and encodes the founder decisions.
 *
 * Pure, unit lane, no database.
 */
import { describe, it, expect } from "vitest";
import { is } from "drizzle-orm";
import { PgTable, getTableConfig } from "drizzle-orm/pg-core";

import * as schema from "../schema";
import { ACCOUNT_DELETION_REGISTRY } from "../accountDeletionRegistry";
import {
  ACCOUNT_EXPORT_REGISTRY,
  LEFT_OUT_TEXT,
  SECRET_COLUMN,
  exportRegistryGaps,
  isExported,
  type ExportedTable,
} from "../accountExportRegistry";

const tables = new Map<string, string[]>();
for (const value of Object.values(schema)) {
  if (!is(value, PgTable)) continue;
  const config = getTableConfig(value);
  tables.set(config.name, config.columns.map((c) => c.name));
}

const entries = Object.entries(ACCOUNT_EXPORT_REGISTRY);
const exported = entries.filter((e): e is [string, ExportedTable] => isExported(e[1]));
const leftOut = (reason: string): string[] =>
  entries.filter(([, e]) => !isExported(e) && e.leftOut === reason).map(([t]) => t).sort();

describe("member data export registry: coverage", () => {
  it("the schema was actually read", () => {
    expect(tables.size).toBeGreaterThan(50);
  });

  it("every table in the deletion registry has an export decision", () => {
    expect(exportRegistryGaps()).toEqual([]);
  });

  it("no entry names a table the deletion registry does not have", () => {
    expect(entries.map(([t]) => t).filter((t) => !(t in ACCOUNT_DELETION_REGISTRY))).toEqual([]);
  });

  it("every exported table selects rows by a member key the deletion registry also names", () => {
    const bad: string[] = [];
    for (const [table, entry] of exported) {
      if (entry.keys.length === 0) bad.push(`${table}: no keys`);
      const known = ACCOUNT_DELETION_REGISTRY[table]?.keys ?? [];
      for (const key of entry.keys) {
        const twin = known.find((k) => k.column === key.column);
        const same =
          twin &&
          (twin.match ?? "member_id") === (key.match ?? "member_id") &&
          JSON.stringify(twin.via ?? null) === JSON.stringify(key.via ?? null);
        if (!same) bad.push(`${table}.${key.column}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("no exported table is selected by a key that needs a server secret", () => {
    expect(exported.filter(([, e]) => e.keys.some((k) => k.match === "derived")).map(([t]) => t)).toEqual([]);
  });

  it("every omitted column exists", () => {
    const bad = exported.flatMap(([table, e]) =>
      (e.omit ?? []).filter((c) => !(tables.get(table) ?? []).includes(c)).map((c) => `${table}.${c}`),
    );
    expect(bad).toEqual([]);
  });

  it("every label is written, and no two sections share one", () => {
    const labels = entries.map(([, e]) => e.label);
    expect(labels.filter((l) => l.trim() === "")).toEqual([]);
    expect(labels.filter((l, i) => labels.indexOf(l) !== i)).toEqual([]);
  });

  it("every reason a member can be shown has words", () => {
    for (const [, e] of entries) {
      if (isExported(e) || e.leftOut === "no_member_data") continue;
      expect(LEFT_OUT_TEXT[e.leftOut].length).toBeGreaterThan(10);
    }
  });
});

describe("member data export registry: nothing secret is exported", () => {
  it("every secret-looking column in an exported table is listed in omit", () => {
    const bad = exported.flatMap(([table, e]) =>
      (tables.get(table) ?? [])
        .filter((c) => SECRET_COLUMN.test(c) && !(e.omit ?? []).includes(c))
        .map((c) => `${table}.${c}`),
    );
    expect(bad).toEqual([]);
  });

  it("every table that stores a provider token or a sign-in step is left out", () => {
    const credentialTables = [...tables.entries()]
      .filter(([, columns]) => columns.some((c) => /^(access|refresh)_token(_enc)?$|^code_verifier$/.test(c)))
      .map(([t]) => t);
    expect(credentialTables.length).toBeGreaterThanOrEqual(7);
    for (const table of credentialTables) {
      expect(ACCOUNT_EXPORT_REGISTRY[table], table).toMatchObject({ leftOut: "credential" });
    }
    expect(leftOut("credential")).toEqual(
      ["garmin", "oura", "strava", "whoop"].flatMap((p) => [`aforce_${p}_auth_states`, `aforce_${p}_tokens`]).sort(),
    );
  });

  it("payment-provider ids and internal identifiers are not exported", () => {
    expect((ACCOUNT_EXPORT_REGISTRY["aforce_users"] as ExportedTable).omit).toEqual(
      expect.arrayContaining(["stripe_customer_id", "stripe_subscription_id"]),
    );
    expect((ACCOUNT_EXPORT_REGISTRY["aforce_web_entitlements"] as ExportedTable).omit).toContain("external_ref");
    expect((ACCOUNT_EXPORT_REGISTRY["aforce_analytics_events"] as ExportedTable).omit).toContain("analytics_id");
    expect(leftOut("internal")).toEqual(["aforce_ai_usage", "aforce_analytics_identities"]);
  });
});

describe("member data export registry: the founder decisions (2026-12-24)", () => {
  it("consent records are included", () => {
    for (const table of [
      "aforce_analytics_consent_state",
      "aforce_analytics_consent_events",
      "aforce_athlete_consents",
      "aforce_athlete_consent_events",
      "aforce_concierge_preferences",
      "aforce_privacy",
    ]) {
      expect(isExported(ACCOUNT_EXPORT_REGISTRY[table]!), table).toBe(true);
    }
  });

  it("records a trainer or clinician wrote about the member wait on counsel", () => {
    expect(leftOut("awaiting_counsel")).toEqual([
      "aforce_athlete_availability",
      "aforce_athlete_medical_notes",
      "aforce_athlete_screenings",
      "aforce_athlete_sessions",
      "aforce_athlete_soap_notes",
      "aforce_medical_access_log",
      "aforce_rtp_progressions",
      "aforce_rtp_signoffs",
    ]);
  });

  it("tables that carry other members' names, scores or messages are left out", () => {
    expect(leftOut("other_members")).toEqual([
      "aforce_circle_challenges",
      "aforce_circle_notifications",
      "aforce_circle_statuses",
      "aforce_circle_users",
    ]);
  });

  it("a table said to hold no member data has no member key of the member's own", () => {
    for (const table of leftOut("no_member_data")) {
      const keys = ACCOUNT_DELETION_REGISTRY[table]?.keys ?? [];
      // Either no keys at all, or only the "wrote someone else's record" kind.
      expect(keys.every((k) => k.retainReason === "other_member_record"), table).toBe(true);
    }
  });

  it("what the member logged, scored and scanned is included", () => {
    for (const table of [
      "aforce_intake_logs",
      "aforce_recorded_drinks",
      "aforce_score_snapshots",
      "aforce_hydro_scans",
      "aforce_health_records",
      "aforce_user_state",
      "aforce_concierge_messages",
    ]) {
      expect(isExported(ACCOUNT_EXPORT_REGISTRY[table]!), table).toBe(true);
    }
  });
});
