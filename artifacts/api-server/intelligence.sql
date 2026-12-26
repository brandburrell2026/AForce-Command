CREATE TABLE IF NOT EXISTS founder_intelligence (
  kind text NOT NULL,
  id text NOT NULL,
  body jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(kind,id)
);
CREATE INDEX IF NOT EXISTS founder_intelligence_recent ON founder_intelligence(kind,updated_at DESC);
REVOKE ALL ON founder_intelligence FROM PUBLIC;
