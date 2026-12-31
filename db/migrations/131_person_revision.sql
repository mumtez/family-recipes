-- One more with each change, so that someone who saves an older copy can be warned.
-- Not called version, as in recipes: queries that join the two would no longer know which is meant,
-- also in the site before this one, which has to keep working when someone goes back to it.
ALTER TABLE people ADD COLUMN revision integer NOT NULL DEFAULT 1;
