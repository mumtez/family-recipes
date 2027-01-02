-- What people with an account would like the site to do.
CREATE TABLE feature_requests (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Without CASCADE: accounts are disabled, not deleted, and their requests stay.
  account_id integer NOT NULL REFERENCES accounts (id),
  -- As for comments: the site allows 1,000 characters as a reader counts them.
  text text NOT NULL CHECK (text <> '' AND char_length(text) <= 20000),
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz
);
