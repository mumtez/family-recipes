CREATE TABLE comments (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipe_id integer NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  -- Without CASCADE: accounts are disabled, not deleted, and their comments stay.
  account_id integer NOT NULL REFERENCES accounts (id),
  text text NOT NULL CHECK (text <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz
);

CREATE INDEX comments_recipe_id ON comments (recipe_id, id);
