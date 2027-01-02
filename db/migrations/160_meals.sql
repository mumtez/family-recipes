-- What some of the family ate together on a certain day. Only people with an account see any of it.
CREATE TABLE meals (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Who posted it. Without CASCADE: accounts are disabled, not deleted, and their meals stay.
  account_id integer NOT NULL REFERENCES accounts (id),
  eaten_on date NOT NULL,
  -- Most meals have none, and go by their day.
  name text CHECK (name <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX meals_eaten_on ON meals (eaten_on DESC, id DESC);

-- A recipe in the trash keeps its place here, so look these up through recipes, which hides it.
CREATE TABLE meal_recipes (
  meal_id integer NOT NULL REFERENCES meals (id) ON DELETE CASCADE,
  recipe_id integer NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position > 0),
  -- Who cooked it for this meal, if anyone said.
  chef_id integer REFERENCES accounts (id),
  PRIMARY KEY (meal_id, recipe_id)
);

CREATE INDEX meal_recipes_recipe_id ON meal_recipes (recipe_id);

-- Who was there.
CREATE TABLE meal_tags (
  meal_id integer NOT NULL REFERENCES meals (id) ON DELETE CASCADE,
  account_id integer NOT NULL REFERENCES accounts (id),
  PRIMARY KEY (meal_id, account_id)
);

-- Apart from the other photos, which each have to belong to a recipe or a person.
CREATE TABLE meal_photos (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  meal_id integer NOT NULL REFERENCES meals (id) ON DELETE CASCADE,
  -- These four are as in the table photos.
  file_name text NOT NULL UNIQUE CHECK (file_name ~ '^[0-9a-f]{32}$'),
  width integer NOT NULL CHECK (width > 0),
  height integer NOT NULL CHECK (height > 0),
  bytes integer NOT NULL CHECK (bytes > 0)
);

CREATE INDEX meal_photos_meal_id ON meal_photos (meal_id, id);

CREATE TRIGGER meal_photos_deleted AFTER DELETE ON meal_photos
  FOR EACH ROW EXECUTE FUNCTION list_loose_photo_file();

-- Apart from the other comments, which each have to belong to a recipe.
CREATE TABLE meal_comments (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  meal_id integer NOT NULL REFERENCES meals (id) ON DELETE CASCADE,
  account_id integer NOT NULL REFERENCES accounts (id),
  text text NOT NULL CHECK (text <> '' AND char_length(text) <= 20000),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz
);

CREATE INDEX meal_comments_meal_id ON meal_comments (meal_id, id);
