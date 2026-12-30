CREATE TABLE people (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (name <> '')
);

CREATE TABLE recipes (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id integer NOT NULL REFERENCES people (id),
  title text NOT NULL CHECK (title <> ''),
  arabic_title text,
  description text,
  servings integer CHECK (servings > 0),
  prep_minutes integer CHECK (prep_minutes >= 0),
  cook_minutes integer CHECK (cook_minutes >= 0),
  -- One entry per line, in order, as plain text: "a handful" is allowed.
  ingredients text[] NOT NULL DEFAULT '{}',
  steps text[] NOT NULL DEFAULT '{}',
  notes text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  CHECK (status = 'draft' OR (cardinality(ingredients) > 0 AND cardinality(steps) > 0))
);

CREATE INDEX recipes_person_id ON recipes (person_id);
