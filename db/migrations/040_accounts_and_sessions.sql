CREATE TABLE accounts (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Lower case, so one address cannot have two accounts.
  email text NOT NULL UNIQUE CHECK (email <> '' AND email = lower(email)),
  display_name text NOT NULL CHECK (display_name <> ''),
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('member', 'contributor', 'admin'))
);

CREATE TABLE sessions (
  -- SHA-256 of the cookie, so a copy of this table cannot be used to sign in.
  token_hash text PRIMARY KEY,
  account_id integer NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE INDEX sessions_account_id ON sessions (account_id);
CREATE INDEX sessions_expires_at ON sessions (expires_at);
