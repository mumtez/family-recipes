-- The pictures themselves are files in the photo volume. A photo belongs to a recipe or to a person.
CREATE TABLE photos (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipe_id integer REFERENCES recipes (id) ON DELETE CASCADE,
  -- A person has at most one.
  person_id integer UNIQUE REFERENCES people (id) ON DELETE CASCADE,
  -- Its place among the recipe's photos. The first one is the main photo, and there are at most 10.
  position integer CHECK (position BETWEEN 1 AND 10),
  caption text CHECK (caption <> ''),
  -- Generated, never what the file was called before.
  file_name text NOT NULL UNIQUE CHECK (file_name ~ '^[0-9a-f]{32}$'),
  -- Of the largest size kept.
  width integer NOT NULL CHECK (width > 0),
  height integer NOT NULL CHECK (height > 0),
  -- Of all the sizes together.
  bytes integer NOT NULL CHECK (bytes > 0),
  CHECK (num_nonnulls(recipe_id, person_id) = 1),
  CHECK ((recipe_id IS NULL) = (position IS NULL)),
  -- Checked after a whole statement, so that photos can change places.
  UNIQUE (recipe_id, position) DEFERRABLE INITIALLY IMMEDIATE
);

-- Files that belong to no photo, or not yet. A new photo is listed here until it is saved, so
-- whatever a crash leaves behind is known and goes later.
CREATE TABLE loose_photo_files (
  file_name text PRIMARY KEY,
  bytes integer NOT NULL,
  remove_after timestamptz NOT NULL
);

CREATE INDEX loose_photo_files_remove_after ON loose_photo_files (remove_after);

-- However a photo goes, also together with its recipe or person, its files are listed to be removed.
CREATE FUNCTION list_loose_photo_file() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO loose_photo_files (file_name, bytes, remove_after) VALUES (OLD.file_name, OLD.bytes, now());
  RETURN NULL;
END
$$;

CREATE TRIGGER photos_deleted AFTER DELETE ON photos
  FOR EACH ROW EXECUTE FUNCTION list_loose_photo_file();
