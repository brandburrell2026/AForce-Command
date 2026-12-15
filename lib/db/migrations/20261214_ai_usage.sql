-- AI usage ledger — one additive table, two indexes, five CHECK constraints.
-- Mirrors lib/db/src/schema/aiUsage.ts exactly.
--
-- Holds operational metadata only: a keyed pseudonym for the member, model,
-- feature, token counts, an estimated cost, a status and a time. It has no
-- column that can hold a prompt, a reply, a health value, an image, audio or
-- a credential.
--
-- Safe to apply before the code that writes to it is deployed: nothing reads
-- the table at boot, and the writer treats a missing table as "skip".
-- Idempotent (IF NOT EXISTS) so a re-run is a no-op. Touches no existing table.
--
-- NOT APPLIED TO PRODUCTION. Applying it needs separate founder approval.
BEGIN;
CREATE TABLE IF NOT EXISTS aforce_ai_usage (
  request_id text PRIMARY KEY,
  member_ref text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  feature text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0,
  cached_input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  estimated_cost_micro_usd bigint,
  price_version text,
  status text NOT NULL,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT aforce_ai_usage_status_valid CHECK (status in ('ok', 'error')),
  CONSTRAINT aforce_ai_usage_tokens_non_negative
    CHECK (input_tokens >= 0 and cached_input_tokens >= 0 and output_tokens >= 0),
  CONSTRAINT aforce_ai_usage_cached_within_input CHECK (cached_input_tokens <= input_tokens),
  CONSTRAINT aforce_ai_usage_cost_non_negative
    CHECK (estimated_cost_micro_usd is null or estimated_cost_micro_usd >= 0),
  CONSTRAINT aforce_ai_usage_member_ref_is_digest CHECK (member_ref ~ '^[0-9a-f]{64}$')
);
CREATE INDEX IF NOT EXISTS aforce_ai_usage_member_created_idx
  ON aforce_ai_usage (member_ref, created_at);
CREATE INDEX IF NOT EXISTS aforce_ai_usage_created_idx
  ON aforce_ai_usage (created_at);
COMMIT;

-- Rollback (no other object depends on this table):
--   DROP TABLE IF EXISTS aforce_ai_usage;
