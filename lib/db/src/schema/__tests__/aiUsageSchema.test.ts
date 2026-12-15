/**
 * The AI usage ledger may hold operational metadata and nothing else.
 *
 * This is an allow-list. Adding a column to `aforce_ai_usage` fails this test
 * until the column is added here on purpose — so a `prompt`, `reply`, `note`
 * or `user_id` column cannot arrive as a side effect of another change.
 */
import { describe, it, expect } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import { aforceAiUsage } from "../aiUsage";

const ALLOWED: Readonly<Record<string, string>> = {
  request_id: "keyed id of one provider call (deduplication)",
  member_ref: "keyed pseudonym of the member",
  provider: "which AI provider",
  model: "which model",
  feature: "which product surface made the call",
  input_tokens: "count",
  cached_input_tokens: "count",
  output_tokens: "count",
  estimated_cost_micro_usd: "estimate",
  price_version: "which price table produced the estimate",
  status: "ok or error",
  error_code: "short machine code",
  created_at: "when",
};

const config = getTableConfig(aforceAiUsage);
const columns = config.columns.map((c) => c.name);

describe("aforce_ai_usage holds metadata only", () => {
  it("has exactly the allowed columns", () => {
    expect([...columns].sort()).toEqual(Object.keys(ALLOWED).sort());
  });

  it("has no column that identifies a member directly", () => {
    expect(columns.filter((c) => /(^|_)(user_id|email|device_id|analytics_id|clerk)/.test(c))).toEqual([]);
  });

  it("has no column shaped to carry content", () => {
    const content = /prompt|reply|message|content|text|body|image|audio|voice|transcript|note|payload|raw|json|token$|secret|key$/;
    expect(columns.filter((c) => content.test(c))).toEqual([]);
  });

  it("has no JSON or binary column, which could carry anything", () => {
    const open = config.columns.filter((c) => /json|bytea/i.test(c.getSQLType())).map((c) => c.name);
    expect(open).toEqual([]);
  });

  it("constrains the pseudonym to a 64-hex digest in the table itself", () => {
    expect(config.checks.map((c) => c.name)).toContain("aforce_ai_usage_member_ref_is_digest");
  });
});
