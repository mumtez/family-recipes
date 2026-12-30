// Loads made-up people and recipes. Runs only when someone asks for it, and only into an empty site.
import { Client } from "pg";

const people = [
  {
    name: "Tayta",
    arabicName: "تيتا",
    relation: "Grandma",
    story:
      "Sample story: a few lines about Tayta would go here, such as where she learned to cook and what her kitchen smells like on a Friday.\n\nA second paragraph could tell how she measures everything by hand.",
  },
  {
    name: "Khalto",
    arabicName: "خالتو",
    relation: "Aunt, mother’s side",
    story: "Sample story: a few lines about this aunt and the dishes she is known for.",
  },
  {
    name: "Amto",
    arabicName: "عمتو",
    relation: "Aunt, father’s side",
    story: "قصة تجريبية (Sample story): هذا نص بالعربية. هنا نكتب عن عمتو وعن أكلاتها المشهورة.",
  },
];

type SampleRecipe = {
  from: "Tayta" | "Khalto" | "Amto";
  title: string;
  arabicTitle?: string;
  category?: string;
  description?: string;
  servings?: number;
  prep?: number;
  cook?: number;
  ingredients: string[];
  steps: string[];
  notes?: string;
  status?: "draft";
};

const recipes: SampleRecipe[] = [
  {
    from: "Tayta",
    title: "Mujadara",
    arabicTitle: "مجدرة",
    category: "Mains",
    description:
      "Sample recipe: lentils and rice under a pile of dark, sweet onions. A real story about who makes it and when would go here.",
    servings: 6,
    prep: 15,
    cook: 50,
    ingredients: [
      "2 cups brown lentils",
      "1 cup rice, rinsed",
      "4 big onions, sliced thin",
      "Olive oil, more than you think",
      "1 spoon cumin",
      "Salt, to taste",
    ],
    steps: [
      "Boil the lentils in plenty of water until they are nearly soft.",
      "Fry the onions slowly in the oil until they are dark brown. Keep half for the top.",
      "Add the rice, cumin, salt and half the onions to the lentils, with water to cover by a finger.",
      "Cover and cook on low until the water is gone. Rest for 10 minutes.",
      "Pile the remaining onions on top.",
    ],
    notes: "Sample note: good with yogurt and a chopped salad.",
  },
  {
    from: "Khalto",
    title: "Mujadara",
    arabicTitle: "مجدرة حمرا",
    category: "Mains",
    description:
      "Sample recipe: a second version of the same dish, from someone else. This one is red, made with coarse bulgur.",
    servings: 4,
    prep: 10,
    cook: 45,
    ingredients: [
      "2 cups brown lentils",
      "1 cup coarse bulgur",
      "2 onions, chopped small",
      "Half a cup of olive oil",
      "Salt",
    ],
    steps: [
      "Cook the onions in the oil until they are very dark, almost burnt.",
      "Pour in a cup of water, carefully, and let it turn deep red-brown.",
      "Add the lentils with water to cover, and simmer until soft.",
      "Stir in the bulgur and salt, cover, and leave on low for 15 minutes.",
    ],
  },
  {
    from: "Amto",
    title: "Upside-down rice with lamb, fried eggplant and cauliflower for a big Friday lunch",
    arabicTitle: "مقلوبة باللحم والباذنجان والقرنبيط لغداء يوم الجمعة",
    category: "Mains",
    description: "Sample recipe: the long name is on purpose, to show how a long title sits on the page.",
    servings: 10,
    prep: 60,
    cook: 90,
    ingredients: [
      "1 kilo lamb on the bone",
      "3 eggplants, sliced thick and salted",
      "1 head of cauliflower, in florets",
      "4 cups rice, soaked for half an hour",
      "2 spoons mixed spice",
      "Oil for frying",
      "A handful of toasted almonds and pine nuts",
    ],
    steps: [
      "Simmer the lamb with half the spice until tender. Keep the broth.",
      "Fry the eggplant and cauliflower until golden, and drain them well.",
      "Layer the lamb, then the vegetables, then the rice in a deep pot. Press down gently.",
      "Pour over hot broth to cover by a finger. Boil for 5 minutes, then cover and cook on low for 35 minutes.",
      "Rest for 15 minutes. Put a tray on top, turn it over in one go, and lift the pot slowly.",
      "Scatter the nuts on top.",
    ],
    notes: "Sample note: two people make the turning over easier.",
  },
  {
    from: "Tayta",
    title: "Lentil soup",
    arabicTitle: "شوربة عدس",
    category: "Soups",
    description: "Sample recipe: smooth, yellow and lemony.",
    servings: 6,
    prep: 10,
    cook: 35,
    ingredients: ["2 cups red lentils", "1 onion", "1 carrot", "1 spoon cumin", "2 lemons"],
    steps: [
      "Simmer the lentils, onion and carrot in 8 cups of water until everything is soft.",
      "Blend until smooth. Add the cumin and salt.",
      "Squeeze in the lemon just before serving.",
    ],
  },
  {
    from: "Khalto",
    title: "Tabbouleh",
    arabicTitle: "تبولة",
    category: "Salads",
    description: "Sample recipe: mostly parsley, with only a little bulgur.",
    servings: 6,
    prep: 40,
    ingredients: [
      "4 bunches parsley, dried well and cut fine",
      "A handful of mint",
      "4 tomatoes, in tiny cubes",
      "3 spoons fine bulgur",
      "Lemon juice and olive oil",
    ],
    steps: [
      "Soak the bulgur in the juice from the tomatoes.",
      "Mix in the herbs and tomatoes.",
      "Dress with lemon, oil and salt at the last minute.",
    ],
  },
  {
    // Entered wholly in Arabic, so the title, lines and steps all read right to left.
    from: "Amto",
    title: "فول مدمس",
    category: "Breakfast",
    description: "وصفة تجريبية (Sample recipe): فول دافئ بالليمون والثوم وزيت الزيتون.",
    servings: 4,
    prep: 10,
    cook: 15,
    ingredients: ["علبتان من الفول", "فصّان من الثوم المهروس", "عصير ليمونة", "زيت زيتون", "رشة كمون"],
    steps: [
      "سخّن الفول مع مائه على نار هادئة لمدة 10 دقائق.",
      "اهرس نصف الكمية بالشوكة، ثم أضف الثوم والليمون والملح.",
      "اسكبه في طبق وأضف زيت الزيتون والكمون.",
    ],
    notes: "ملاحظة تجريبية: يقدَّم مع الخبز الساخن.",
  },
  {
    from: "Khalto",
    title: "Hummus",
    arabicTitle: "حمص",
    category: "Sides and dips",
    description: "Sample recipe: a short one with no times filled in.",
    ingredients: ["2 cups cooked chickpeas", "Half a cup of tahini", "2 lemons", "1 clove garlic", "Ice water"],
    steps: [
      "Blend the chickpeas while they are still warm.",
      "Add the tahini, lemon, garlic and salt.",
      "Loosen with ice water until it is as smooth as you like.",
    ],
  },
  {
    from: "Tayta",
    title: "Za’atar flatbread",
    arabicTitle: "مناقيش زعتر",
    category: "Breads",
    description: "Sample recipe: soft dough with thyme, sesame and a lot of oil.",
    servings: 8,
    prep: 90,
    cook: 10,
    ingredients: ["4 cups flour", "1 spoon yeast", "1 spoon sugar", "Warm water", "1 cup za’atar", "1 cup olive oil"],
    steps: [
      "Knead the flour, yeast, sugar, salt and water into a soft dough. Leave it for an hour.",
      "Roll into rounds and press dents in them with your fingers.",
      "Mix the za’atar with the oil and spread it over.",
      "Bake in a very hot oven for 7 to 10 minutes.",
    ],
  },
  {
    from: "Tayta",
    title: "Ma’amoul",
    arabicTitle: "معمول",
    category: "Sweets",
    description: "Sample recipe: filled holiday cookies, pressed in a wooden mold.",
    servings: 40,
    prep: 120,
    cook: 20,
    ingredients: ["3 cups semolina", "1 cup flour", "1 cup butter, melted", "Orange blossom water", "500 g date paste"],
    steps: [
      "Rub the butter into the semolina and flour, and leave it overnight.",
      "Add orange blossom water, a little at a time, until the dough holds together.",
      "Fill small balls of dough with date paste and press them in the mold.",
      "Bake until the bottoms are golden. The tops should stay pale.",
    ],
  },
  {
    // Only what is required, to show the shortest page a recipe can have.
    from: "Khalto",
    title: "Sample recipe with only the basics",
    ingredients: ["Whatever is in the fridge"],
    steps: ["Cook it until it is done."],
  },
  {
    from: "Tayta",
    title: "Sample draft: stuffed grape leaves",
    arabicTitle: "ورق عنب",
    category: "Mains",
    description: "Sample draft: visitors should never see this.",
    ingredients: [],
    steps: [],
    status: "draft",
  },
  // The home page suggests the newest recipe, so a complete one comes last.
  {
    from: "Amto",
    title: "Mint lemonade",
    arabicTitle: "ليمون بالنعنع",
    category: "Drinks",
    description: "Sample recipe: cold, green and sharp.",
    servings: 4,
    prep: 10,
    ingredients: ["4 lemons", "A big handful of mint", "Sugar, to taste", "Ice"],
    steps: ["Blend everything with 4 cups of cold water.", "Strain if you like it clear."],
  },
];

const db = new Client({ connectionString: process.env.OWNER_DATABASE_URL });
await db.connect();
try {
  await db.query("BEGIN");
  const { rowCount } = await db.query("SELECT 1 FROM people LIMIT 1");
  if (rowCount) throw new Error("The site already has people in it, so no sample data was added.");

  for (const person of people) {
    await db.query("INSERT INTO people (name, arabic_name, relation, story) VALUES ($1, $2, $3, $4)", [
      person.name,
      person.arabicName,
      person.relation,
      person.story,
    ]);
  }
  for (const recipe of recipes) {
    await db.query(
      `INSERT INTO recipes
         (person_id, title, arabic_title, category, description, servings, prep_minutes, cook_minutes,
          ingredients, steps, notes, status)
       VALUES ((SELECT id FROM people WHERE name = $1), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        recipe.from,
        recipe.title,
        recipe.arabicTitle,
        recipe.category,
        recipe.description,
        recipe.servings,
        recipe.prep,
        recipe.cook,
        recipe.ingredients,
        recipe.steps,
        recipe.notes,
        recipe.status ?? "published",
      ],
    );
  }
  await db.query("COMMIT");
  console.log("Added sample data");
} finally {
  await db.end();
}
