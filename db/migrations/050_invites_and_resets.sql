ALTER TABLE accounts ADD COLUMN disabled boolean NOT NULL DEFAULT false;

-- Each link's token is stored only as its SHA-256, so a copy of these tables opens nothing.
-- A row is deleted when its link is used.
CREATE TABLE invites (
  token_hash text PRIMARY KEY,
  -- One at a time, so a new invite replaces a mistaken or lost one.
  email text NOT NULL UNIQUE CHECK (email <> '' AND email = lower(email)),
  display_name text NOT NULL CHECK (display_name <> ''),
  role text NOT NULL CHECK (role IN ('member', 'contributor')),
  expires_at timestamptz NOT NULL
);

CREATE TABLE password_resets (
  token_hash text PRIMARY KEY,
  account_id integer NOT NULL UNIQUE REFERENCES accounts (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
