// Loads made-up recipes. Runs only when someone asks for it, and only into an empty site.
import { Client } from "pg";

const db = new Client({ connectionString: process.env.OWNER_DATABASE_URL });
await db.connect();
try {
  await db.query("BEGIN");
  const { rowCount } = await db.query("SELECT 1 FROM people LIMIT 1");
  if (rowCount) throw new Error("The site already has people in it, so no sample data was added.");

  const tayta = await db.query("INSERT INTO people (name) VALUES ('Tayta') RETURNING id");
  await db.query(
    `INSERT INTO recipes
       (person_id, title, arabic_title, description, servings, prep_minutes, cook_minutes,
        ingredients, steps, notes, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'published')`,
    [
      tayta.rows[0].id,
      "Mujadara",
      "مجدرة",
      "Sample recipe: lentils and rice under a pile of dark, sweet onions. A real story about who makes it and when would go here.",
      6,
      15,
      50,
      [
        "2 cups brown lentils",
        "1 cup rice, rinsed",
        "4 big onions, sliced thin",
        "Olive oil, more than you think",
        "1 spoon cumin",
        "Salt, to taste",
      ],
      [
        "Boil the lentils in plenty of water until they are nearly soft.",
        "Fry the onions slowly in the oil until they are dark brown. Keep half for the top.",
        "Add the rice, cumin, salt and half the onions to the lentils, with water to cover by a finger.",
        "Cover and cook on low until the water is gone. Rest for 10 minutes.",
        "Pile the remaining onions on top.",
      ],
      "Sample note: good with yogurt and a chopped salad.",
    ],
  );
  await db.query("COMMIT");
  console.log("Added sample data");
} finally {
  await db.end();
}
