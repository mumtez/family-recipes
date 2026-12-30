-- How often something was tried in the current stretch of time.
CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  attempts integer NOT NULL,
  ends_at timestamptz NOT NULL
);

CREATE INDEX rate_limits_ends_at ON rate_limits (ends_at);
