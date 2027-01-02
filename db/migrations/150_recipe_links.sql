-- One link per line, in order: "Shaping the dough https://example.com/video", or only the address.
-- A version of the site that does not know links leaves those of a recipe alone when it changes
-- the recipe, and keeps an earlier version without any.
ALTER TABLE recipes ADD COLUMN links text[] NOT NULL DEFAULT '{}';
ALTER TABLE recipe_versions ADD COLUMN links text[] NOT NULL DEFAULT '{}';
