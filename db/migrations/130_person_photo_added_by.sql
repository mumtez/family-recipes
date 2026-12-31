-- The account that added a person's photo. It and the admin may change the photo.
-- Empty for the photos that are here already, since nobody knows, so only the admin may change those.
-- Empty for a recipe's photos too, which belong to whoever may edit the recipe.
ALTER TABLE photos ADD COLUMN added_by integer REFERENCES accounts (id);
