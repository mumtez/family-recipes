-- Every change gives a recipe the next version number. The recipe's own row is always the newest.
-- Recipes that are here already count as changed now, by whoever entered them.
ALTER TABLE recipes
  ADD COLUMN version integer NOT NULL DEFAULT 1,
  ADD COLUMN changed_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN changed_by integer REFERENCES accounts (id);

UPDATE recipes SET changed_by = entered_by;

-- The versions before the newest, each a full copy of the text as it was.
CREATE TABLE recipe_versions (
  recipe_id integer NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  version integer NOT NULL,
  changed_at timestamptz NOT NULL,
  changed_by integer REFERENCES accounts (id),
  -- An old version must not stop a person from being deleted, so their name is copied too.
  person_id integer REFERENCES people (id) ON DELETE SET NULL,
  person_name text NOT NULL,
  title text NOT NULL,
  arabic_title text,
  category text,
  description text,
  servings integer,
  prep_minutes integer,
  cook_minutes integer,
  ingredients text[] NOT NULL,
  steps text[] NOT NULL,
  notes text,
  status text NOT NULL,
  PRIMARY KEY (recipe_id, version)
);

CREATE INDEX recipe_versions_person_id ON recipe_versions (person_id);
