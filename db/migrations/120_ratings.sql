-- The primary key is what keeps it to one rating per account, however fast they arrive.
CREATE TABLE ratings (
  recipe_id integer NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  account_id integer NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  stars integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
  PRIMARY KEY (recipe_id, account_id)
);

CREATE INDEX ratings_account_id ON ratings (account_id);
