-- A deleted recipe stays in the trash for a while, with everything that belongs to it.
ALTER TABLE recipes
  ADD COLUMN deleted_at timestamptz,
  ADD COLUMN deleted_by integer REFERENCES accounts (id),
  ADD CHECK ((deleted_at IS NULL) = (deleted_by IS NULL));

CREATE INDEX recipes_deleted_at ON recipes (deleted_at) WHERE deleted_at IS NOT NULL;

-- The database itself hides the trash from the site's account, so that no query can forget to.
-- What belongs to a recipe, such as a comment, has to be looked up through this table.
-- Only a transaction that asks for the trash sees it: withTrash() in lib/queries/trash.ts.
-- The owner's account, which runs migrations and backups, always sees every row.
ALTER TABLE recipes ENABLE ROW LEVEL SECURITY;
CREATE POLICY not_in_trash ON recipes
  USING (deleted_at IS NULL OR current_setting('recipes.with_trash', true) = 'on');
