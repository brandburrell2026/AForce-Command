/**
 * Member data export registry (SS-04, stage 5 of 5).
 *
 * One entry per table in `./accountDeletionRegistry`, saying whether a
 * member's export contains the table and, if so, which rows and which
 * columns. This file is DATA ONLY. `./accountExportExecutor` reads it.
 *
 * The companion test (`__tests__/accountExportRegistry.test.ts`) fails when
 * a table is in the deletion registry and not here, so a new table cannot
 * quietly fall outside the export either. The deletion registry's own test
 * already fails when the schema gains a table it does not name.
 *
 * Founder decisions these dispositions encode (Brandon, 2026-12-24):
 *   1. The file is handed to the member in the app. The server keeps no copy.
 *   2. One JSON file with a plain-language contents list at the top.
 *   3. Consent records are included: they are the member's own choices.
 *   4. Records a trainer or clinician wrote about the member are left out,
 *      and named in the contents list, until counsel rules.
 *   5. Billing is a summary of plan and dates. Payment-provider ids are not
 *      exported; card details are held by the payment provider, not here.
 *
 * The rule for anything not settled above: when in doubt, leave it out and
 * say so. A table that is left out is always named in the file with the
 * reason, never dropped in silence. Counsel has not reviewed this registry.
 */
import {
  ACCOUNT_DELETION_REGISTRY,
  type DeletionKey,
} from "./accountDeletionRegistry";

/** Why a table is not in a member's export. */
export type LeftOutReason =
  /** Sign-in keys for a connected service, or a short-lived sign-in step. */
  | "credential"
  /** An internal identifier or ledger that says nothing readable about the member. */
  | "internal"
  /** The rows carry other members' names, scores or messages. */
  | "other_members"
  /** Written about the member by a trainer or clinician; waits on counsel. */
  | "awaiting_counsel"
  /** The table holds nothing tied to a member. */
  | "no_member_data";

/** What the contents list says for each reason. Member-facing. */
export const LEFT_OUT_TEXT: Readonly<Record<Exclude<LeftOutReason, "no_member_data">, string>> = {
  credential: "Sign-in keys for a connected service. These are never exported.",
  internal: "An internal record that holds no readable information about you.",
  other_members: "Holds other members' names, scores or messages, so it is not included.",
  awaiting_counsel:
    "Written about you by a trainer or clinician. Not included in this file yet.",
};

/** How an export key selects the member's rows. A subset of the deletion key. */
export type ExportKey = Pick<DeletionKey, "column" | "match" | "via">;

export interface ExportedTable {
  /** Plain-language name for the contents list. */
  readonly label: string;
  /** A row is the member's when ANY of these keys matches. */
  readonly keys: readonly ExportKey[];
  /** Columns never written to the file. */
  readonly omit?: readonly string[];
}

export interface LeftOutTable {
  readonly label: string;
  readonly leftOut: LeftOutReason;
}

export type ExportTableEntry = ExportedTable | LeftOutTable;

export const isExported = (entry: ExportTableEntry): entry is ExportedTable => "keys" in entry;

/**
 * A column whose name says it holds a secret. The executor drops any such
 * column from every exported row, whether or not the entry lists it, and the
 * test requires each one to be listed in `omit` as well.
 */
export const SECRET_COLUMN = /token|secret|password|ciphertext|_enc$|_hash$|code_verifier/;

/** What another member's id is replaced with in an exported row. */
export const OTHER_MEMBER = "another member";

const own = (label: string, omit?: readonly string[]): ExportedTable => ({
  label,
  keys: [{ column: "user_id" }],
  ...(omit ? { omit } : {}),
});
const by = (label: string, column: string, omit?: readonly string[]): ExportedTable => ({
  label,
  keys: [{ column }],
  ...(omit ? { omit } : {}),
});
const leftOut = (label: string, reason: LeftOutReason): LeftOutTable => ({ label, leftOut: reason });

export const ACCOUNT_EXPORT_REGISTRY: Readonly<Record<string, ExportTableEntry>> = {
  // ── The account itself and billing ───────────────────────────────────────
  aforce_users: {
    label: "Your account",
    keys: [{ column: "id" }],
    omit: ["stripe_customer_id", "stripe_subscription_id"],
  },
  aforce_web_entitlements: {
    label: "Your plan and renewal dates",
    keys: [{ column: "user_id" }, { column: "email", match: "email" }],
    omit: ["external_ref"],
  },
  aforce_webhook_deliveries: leftOut("Payment provider delivery receipts", "no_member_data"),
  aforce_referral_claims: {
    label: "Referrals you made or used",
    keys: [{ column: "referrer_user_id" }, { column: "referee_user_id" }],
  },

  // ── Member state, profile and history ────────────────────────────────────
  aforce_user_state: own("Your current hydration state and settings"),
  aforce_user_profiles: own("Your profile"),
  aforce_profile_versions: own("Earlier versions of your profile"),
  aforce_profile_change_log: own("Changes to your profile"),
  aforce_baseline_versions: own("Your baselines"),
  aforce_privacy: own("Your privacy settings"),
  aforce_achievements: own("Your achievements"),
  aforce_confirmations: own("Commands you confirmed"),
  aforce_intake_logs: own("Water and AFORCE you logged"),
  aforce_recorded_drinks: own("Other drinks you logged"),
  aforce_score_snapshots: own("Your HydroState history"),
  aforce_demand_snapshots: own("Your hydration demand history"),
  aforce_hydro_scans: own("Products you scanned"),
  aforce_graph_nodes: own("Events AFORCE recorded about your days"),
  aforce_graph_edges: own("Links AFORCE drew between those events"),
  aforce_battles: by("Your territory battles", "owner_user_id"),

  // ── Health providers ─────────────────────────────────────────────────────
  aforce_health_records: own("Health data from your connected devices"),
  aforce_whoop_tokens: leftOut("WHOOP connection", "credential"),
  aforce_whoop_auth_states: leftOut("WHOOP sign-in in progress", "credential"),
  aforce_garmin_tokens: leftOut("Garmin connection", "credential"),
  aforce_garmin_auth_states: leftOut("Garmin sign-in in progress", "credential"),
  aforce_oura_tokens: leftOut("Oura connection", "credential"),
  aforce_oura_auth_states: leftOut("Oura sign-in in progress", "credential"),
  aforce_strava_tokens: leftOut("Strava connection", "credential"),
  aforce_strava_auth_states: leftOut("Strava sign-in in progress", "credential"),

  // ── AI usage ledger ──────────────────────────────────────────────────────
  // No member id on the row, only a keyed pseudonym: a cost estimate, with no
  // words the member said or was told. Whether it belongs in an export is a
  // question for counsel.
  aforce_ai_usage: leftOut("AI usage cost estimates", "internal"),

  // ── Concierge and Spatial Studio ─────────────────────────────────────────
  aforce_concierge_conversations: own("Your Concierge conversations"),
  aforce_concierge_messages: own("Your Concierge messages"),
  aforce_concierge_preferences: own("Your Concierge preferences"),
  aforce_spatial_studio_projects: own("Your Spatial Studio projects"),

  // ── Analytics ────────────────────────────────────────────────────────────
  aforce_analytics_identities: leftOut("Analytics identifier", "internal"),
  aforce_analytics_consent_state: own("Your analytics choice"),
  aforce_analytics_consent_events: own("History of your analytics choices"),
  aforce_analytics_events: {
    label: "App activity recorded with your analytics choice on",
    keys: [
      {
        column: "analytics_id",
        match: "indirect",
        via: { table: "aforce_analytics_identities", joinColumn: "analytics_id", memberColumn: "user_id" },
      },
    ],
    omit: ["analytics_id"],
  },

  // ── Travel ───────────────────────────────────────────────────────────────
  aforce_travel_accounts: own("Your trips", ["link_ciphertext"]),
  aforce_travel_devices: own("Devices set to receive trip alerts", ["token_ciphertext", "token_hash"]),
  aforce_travel_alerts: own("Trip alerts", ["ticket_id"]),

  // ── Circle ───────────────────────────────────────────────────────────────
  // Only what the member set themself. Rosters, statuses, challenges and
  // notifications carry other members' names, scores or messages.
  aforce_circle_users: leftOut("Your Circle members", "other_members"),
  aforce_circle_statuses: leftOut("Circle members' statuses", "other_members"),
  aforce_circle_challenges: leftOut("Circle challenges", "other_members"),
  aforce_circle_notifications: leftOut("Circle notifications", "other_members"),
  aforce_circle_invitations: by("Circle invitations you sent", "owner_user_id", ["code_hash"]),
  aforce_circle_sharing_grants: by("What you chose to share with your Circle", "source_user_id"),
  aforce_circle_moment_shares: by("Moments you shared with your Circle", "source_user_id"),
  // Circle safety (SS-08). The member's own actions, without the other
  // member's name or what the other member had shared.
  aforce_circle_blocks: by("People you blocked in Circles", "blocker_user_id", ["blocked_name"]),
  aforce_circle_reports: by("Reports you sent to AFORCE", "reporter_user_id", [
    "reported_name",
    "shared_moments",
    "request_key",
    "reviewed_at",
  ]),

  // ── Trainer / athlete programme records ──────────────────────────────────
  aforce_programs: leftOut("Programme names", "no_member_data"),
  aforce_program_members: own("Programmes you belong to"),
  aforce_athlete_consents: by("Your programme consent", "athlete_user_id"),
  aforce_athlete_consent_events: by("History of your programme consent", "athlete_user_id"),
  aforce_athlete_questionnaires: by("Questionnaires you answered", "athlete_user_id"),
  aforce_athlete_availability: leftOut("Availability set by your programme staff", "awaiting_counsel"),
  aforce_athlete_screenings: leftOut("Screenings recorded by your programme staff", "awaiting_counsel"),
  aforce_athlete_sessions: leftOut("Sessions recorded by your programme staff", "awaiting_counsel"),
  aforce_athlete_medical_notes: leftOut("Medical notes", "awaiting_counsel"),
  aforce_athlete_soap_notes: leftOut("Clinical notes", "awaiting_counsel"),
  aforce_medical_access_log: leftOut("Record of who viewed your medical data", "awaiting_counsel"),
  aforce_rtp_protocols: leftOut("Return-to-play protocols", "no_member_data"),
  aforce_rtp_progressions: leftOut("Your return-to-play progress", "awaiting_counsel"),
  aforce_rtp_signoffs: leftOut("Return-to-play sign-offs", "awaiting_counsel"),

  // ── Marketing (pre-account) ──────────────────────────────────────────────
  early_access_signups: {
    label: "Your early-access signup",
    keys: [{ column: "email", match: "email" }],
  },
  aforce_signup_notifications: leftOut("Early-access email queue", "no_member_data"),
};

/** Deletion-registry tables with no entry here. Empty when the two agree. */
export function exportRegistryGaps(): string[] {
  return Object.keys(ACCOUNT_DELETION_REGISTRY).filter((t) => !(t in ACCOUNT_EXPORT_REGISTRY));
}
