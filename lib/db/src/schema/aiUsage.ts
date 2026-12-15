/**
 * AI usage ledger — one row per provider call, for cost control.
 *
 * WHAT IT IS FOR
 *   Knowing what AI costs, per feature and per member, so budgets and
 *   spending alerts can be enforced from one shared place instead of a
 *   counter in each process's memory.
 *
 * WHAT IT MUST NEVER HOLD
 *   Prompts, replies, health values, images, audio, credentials, email, or
 *   the member's real id. The column list below is the whole schema, and
 *   `__tests__/aiUsageSchema.test.ts` fails if a column is added that is not
 *   on its allow-list — a free-text column cannot arrive quietly.
 *
 * WHO A ROW BELONGS TO
 *   `member_ref` is HMAC-SHA256(secret, member id), computed in the API
 *   process. It is stable per member (so usage can be summed) and cannot be
 *   reversed or recomputed without the secret, which lives only in the
 *   service's environment. A plain hash was rejected: member ids are
 *   guessable in bulk, so an unkeyed hash is a lookup table, not a pseudonym.
 *
 * DEDUPLICATION
 *   `request_id` is the primary key: a keyed digest of the provider's own id
 *   for the call. Writing the same provider call twice therefore writes one
 *   row. Two different provider calls always have different ids, so a
 *   member's genuine retry — which costs money again — is never merged away.
 *   The digest is keyed, so it cannot be joined to the provider's logs.
 *
 * Schema evolution: additive only. Mirrored exactly by
 * `migrations/20261214_ai_usage.sql`.
 */
import { sql } from "drizzle-orm";
import { bigint, check, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const AI_USAGE_STATUSES = ["ok", "error"] as const;
export type AiUsageStatus = (typeof AI_USAGE_STATUSES)[number];

export const aforceAiUsage = pgTable(
  "aforce_ai_usage",
  {
    /** Keyed, deterministic per provider call. The dedupe key. */
    requestId: text("request_id").primaryKey(),
    /** HMAC-SHA256(secret, member id), hex. Never the member id. */
    memberRef: text("member_ref").notNull(),
    /** "openai" | "anthropic" | "elevenlabs" — open text so a new provider is not a migration. */
    provider: text("provider").notNull(),
    /** Provider model id as sent, e.g. "gpt-5.4". */
    model: text("model").notNull(),
    /** Which product surface made the call, e.g. "concierge.message". */
    feature: text("feature").notNull(),
    /** All input tokens, cached ones included. */
    inputTokens: integer("input_tokens").notNull().default(0),
    /** The part of `input_tokens` billed at the cached rate. */
    cachedInputTokens: integer("cached_input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    /**
     * Estimated cost in millionths of a US dollar. NULL when the model has no
     * entry in the price table — an unknown price is recorded as unknown,
     * never as zero.
     */
    estimatedCostMicroUsd: bigint("estimated_cost_micro_usd", { mode: "number" }),
    /** Which price table produced the estimate, e.g. "openai-2026-12-14". */
    priceVersion: text("price_version"),
    status: text("status").$type<AiUsageStatus>().notNull(),
    /** A classified code such as "upstream_timeout". Never a provider message. */
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("aforce_ai_usage_member_created_idx").on(t.memberRef, t.createdAt),
    index("aforce_ai_usage_created_idx").on(t.createdAt),
    check("aforce_ai_usage_status_valid", sql`${t.status} in ('ok', 'error')`),
    check(
      "aforce_ai_usage_tokens_non_negative",
      sql`${t.inputTokens} >= 0 and ${t.cachedInputTokens} >= 0 and ${t.outputTokens} >= 0`,
    ),
    check("aforce_ai_usage_cached_within_input", sql`${t.cachedInputTokens} <= ${t.inputTokens}`),
    check(
      "aforce_ai_usage_cost_non_negative",
      sql`${t.estimatedCostMicroUsd} is null or ${t.estimatedCostMicroUsd} >= 0`,
    ),
    // A pseudonym is 64 hex characters. This refuses a raw member id, an
    // email or anything else that is not the keyed digest.
    check("aforce_ai_usage_member_ref_is_digest", sql`${t.memberRef} ~ '^[0-9a-f]{64}$'`),
  ],
);

export type AforceAiUsageRow = typeof aforceAiUsage.$inferSelect;
export type AforceAiUsageInsert = typeof aforceAiUsage.$inferInsert;
