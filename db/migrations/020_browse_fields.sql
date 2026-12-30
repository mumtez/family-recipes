ALTER TABLE people
  ADD COLUMN arabic_name text,
  ADD COLUMN relation text,
  ADD COLUMN story text;

-- Optional: a recipe needs only a title, person, ingredients and steps.
-- The same list, in display order, is in lib/categories.ts.
ALTER TABLE recipes
  ADD COLUMN category text CHECK (category IN (
    'Breakfast', 'Mains', 'Soups', 'Salads', 'Sides and dips', 'Breads', 'Sweets', 'Drinks'
  ));
