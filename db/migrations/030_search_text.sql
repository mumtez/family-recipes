-- One spelling for text that people type in different ways, so that search finds them all.
-- What people type into the search goes through the same function.
CREATE FUNCTION search_form(typed text) RETURNS text
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
  RETURN translate(
    lower(regexp_replace(
      -- NFKD splits accents, hamzas and maddas from their letters.
      normalize(
        -- Apostrophes and backticks, so that "zaatar" finds "za’atar".
        regexp_replace(typed, '[''`´‘’‛ʹ-ʿ′]', '', 'g'),
        NFKD
      ),
      -- Accents, Arabic vowel marks, tatweel, and characters that only steer the layout.
      '[̀-ͯؐ-ؚـً-ٰٟۖ-ۜ۟-۪ۨ-ۭ࣓-ࣿ​-‏‪-‮⁠-⁩﻿]',
      '', 'g'
    )),
    -- Alef wasla, alef maksura, Persian ya, ta marbuta, Persian kaf. Then letters NFKD leaves whole.
    'ٱىیةکøłđı',
    'اييهكoldi'
  );

-- Kept up to date by the database, whichever page or command changes the row.
-- Lines are kept apart, so a word never matches across two of them.
CREATE FUNCTION recipe_search_text(title text, arabic_title text, ingredients text[]) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  RETURN search_form(concat_ws(E'\n', title, arabic_title, array_to_string(ingredients, E'\n')));

CREATE FUNCTION person_search_text(name text, arabic_name text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  RETURN search_form(concat_ws(E'\n', name, arabic_name));

ALTER TABLE recipes ADD COLUMN search_text text NOT NULL
  GENERATED ALWAYS AS (recipe_search_text(title, arabic_title, ingredients)) STORED;

ALTER TABLE people ADD COLUMN search_text text NOT NULL
  GENERATED ALWAYS AS (person_search_text(name, arabic_name)) STORED;
