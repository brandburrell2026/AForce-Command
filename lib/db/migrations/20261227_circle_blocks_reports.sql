-- Circle safety: blocks and reports (SS-08, F-S6).
--
-- Additive and transactional. Creates two empty tables and their indexes;
-- touches no existing table and no existing row. Safe to run twice. Neither table has a
-- hydration, score, state, goal or health column.
--
-- Until this is applied, the block and report endpoints answer 503
-- `circle_safety_unavailable` and the rest of Circle behaves as before.
-- Rollback: leave the tables in place and stop sending traffic; do not drop
-- them once they hold a block or a report.
BEGIN;

CREATE TABLE IF NOT EXISTS aforce_circle_blocks (
  id text PRIMARY KEY,
  blocker_user_id text NOT NULL,
  blocked_user_id text NOT NULL,
  blocked_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT aforce_circle_blocks_not_self CHECK (blocker_user_id <> blocked_user_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS aforce_circle_blocks_pair_uq
  ON aforce_circle_blocks(blocker_user_id, blocked_user_id);

CREATE INDEX IF NOT EXISTS aforce_circle_blocks_blocked_idx
  ON aforce_circle_blocks(blocked_user_id);

CREATE TABLE IF NOT EXISTS aforce_circle_reports (
  id text PRIMARY KEY,
  -- Cleared, not deleted, when the reporter deletes their account.
  reporter_user_id text,
  reported_user_id text NOT NULL,
  reason text NOT NULL,
  details text,
  reported_name text NOT NULL,
  shared_moments jsonb NOT NULL DEFAULT '[]'::jsonb,
  request_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  CONSTRAINT aforce_circle_reports_reason_known
    CHECK (reason IN ('unwanted_invites', 'harassment', 'impersonation', 'other')),
  CONSTRAINT aforce_circle_reports_not_self
    CHECK (reporter_user_id IS NULL OR reporter_user_id <> reported_user_id),
  CONSTRAINT aforce_circle_reports_details_length
    CHECK (details IS NULL OR char_length(details) <= 1000)
);

-- One row per send: the app repeats request_key when it retries.
CREATE UNIQUE INDEX IF NOT EXISTS aforce_circle_reports_reporter_request_uq
  ON aforce_circle_reports(reporter_user_id, request_key);

CREATE INDEX IF NOT EXISTS aforce_circle_reports_review_idx
  ON aforce_circle_reports(reviewed_at, created_at);

CREATE INDEX IF NOT EXISTS aforce_circle_reports_reported_idx
  ON aforce_circle_reports(reported_user_id);

COMMIT;
