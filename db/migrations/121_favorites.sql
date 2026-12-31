-- Private to the account: only ever read them for whoever is signed in to it.
CREATE TABLE favorites (
  account_id integer NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  recipe_id integer NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  PRIMARY KEY (account_id, recipe_id)
);

CREATE INDEX favorites_recipe_id ON favorites (recipe_id);
