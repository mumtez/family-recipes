-- The account that typed the recipe in, which is not the person it comes from.
-- Empty for recipes that no account entered, such as the sample data. Only the admin may change those.
ALTER TABLE recipes ADD COLUMN entered_by integer REFERENCES accounts (id);
