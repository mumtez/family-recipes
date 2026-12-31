-- The admin's second step: an authenticator app, with recovery codes for a lost phone.
CREATE TABLE second_steps (
  account_id integer PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  -- Encrypted with SECRETS_KEY, which is not in the database.
  secret text NOT NULL,
  -- The 30-second step of the last code used. Only later codes count, so none works twice.
  last_time_step integer NOT NULL,
  -- SHA-256 of each recovery code that is not used yet.
  recovery_code_hashes text[] NOT NULL
);

ALTER TABLE sessions
  ADD COLUMN proved_second_step boolean NOT NULL DEFAULT false,
  -- While setting up: the secret shown to this browser, encrypted. It counts for nothing
  -- until one correct code moves it to second_steps.
  ADD COLUMN set_up_secret text;
