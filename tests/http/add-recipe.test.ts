import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, unique } from "../support/data.ts";
import { request } from "../support/http.ts";
import { addRecipe, pageIn, problemsIn, readPage, savedAddress, typedIn } from "../support/recipe-form.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

const basics = { ingredients: "1 cup test rice", steps: "Cook the rice." };

/** The number of a person already on the site. The sample people belong to another test. */
const someone = async () => String((await createPerson()).id);

/** The text of each line of a list on a page. */
const linesOf = (html: string, list: "ul" | "ol") =>
  [...(new RegExp(`<${list}\\b.*?</${list}>`, "s").exec(html)?.[0] ?? "").matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map(
    ([, text]) => text,
  );

test.each(["contributor", "admin"] as const)("a %s publishes a recipe that anyone can then read", async (role) => {
  const { headers } = role === "admin" ? await adminWithSecondStep() : await signInAs(role);
  const person = await createPerson({ name: unique("Teta") });
  const title = unique("Lentil soup");

  const response = await addRecipe(
    "Publish",
    {
      title,
      arabicTitle: "شوربة عدس",
      person: String(person.id),
      category: "Soups",
      description: "Smooth and lemony.\r\n\r\nFor cold days.",
      servings: "6",
      prepMinutes: "10",
      cookMinutes: "35",
      ingredients: "2 cups red lentils\r\nA handful of parsley\r\nSalt",
      steps: "Simmer until soft.\r\nBlend.",
      notes: "Good with lemon.",
    },
    { headers },
  );

  const address = savedAddress(response);
  const page = await readPage(address);
  expect(page).toContain(`>${title}</h1>`);
  expect(page).toMatch(/lang="ar" dir="rtl"[^>]*>شوربة عدس</);
  expect(page).toContain(person.name);
  expect(page).toContain("Smooth and lemony.\n\nFor cold days.");
  expect(page).toContain("Serves 6. Prep 10 min, cook 35 min.");
  expect(linesOf(page, "ul")).toEqual(["2 cups red lentils", "A handful of parsley", "Salt"]);
  expect(linesOf(page, "ol")).toEqual(["Simmer until soft.", "Blend."]);
  expect(page).toContain("Good with lemon.");
  const soups = await (await request(`/?category=Soups&person=${person.id}`)).text();
  expect(soups).toContain(`href="${address}?`);
});

test("a recipe can come from someone new, who is added with it", async () => {
  const { headers } = await signInAs("contributor");
  const name = unique("Teta New");

  const address = savedAddress(
    await addRecipe(
      "Publish",
      {
        title: unique("Soup"),
        person: "new",
        newName: name,
        newArabicName: "ستي",
        newRelation: "Test grandmother",
        newStory: "Learned by watching.",
        ...basics,
      },
      { headers },
    ),
  );

  const personAddress = /href="(\/people\/\d+)"/.exec(await readPage(address))?.[1] ?? "";
  const page = await readPage(personAddress);
  expect(page).toContain(`>${name}</h1>`);
  expect(page).toMatch(/lang="ar" dir="rtl"[^>]*>ستي</);
  expect(page).toContain("Test grandmother");
  expect(page).toContain("Learned by watching.");
  expect((await readPage("/recipes/new", headers)).match(new RegExp(`<option[^>]*>${name}</option>`, "g"))).toHaveLength(1);
});

test("a draft needs only a title and a person, and visitors do not see it", async () => {
  const { headers } = await signInAs("contributor");
  const person = await createPerson();
  const title = unique("Half remembered");

  const address = savedAddress(await addRecipe("Save as draft", { title, person: String(person.id) }, { headers }));

  expect(await readPage(address, headers)).toContain(`${title} (draft)`);
  expect((await request(address)).status).toBe(404);
  expect(await (await request("/")).text()).not.toContain(title);
});

test("a draft without a title or a person is not saved, and each field says so", async () => {
  const { headers } = await signInAs("contributor");

  const html = await (await addRecipe("Save as draft", { notes: "Only a note" }, { headers })).text();

  expect(problemsIn(html)).toEqual({ title: "Enter a title.", person: "Choose who it is from." });
  expect(pageIn(html)).toMatch(/role="alert"[^>]*>Not saved yet\./);
});

test("publishing names everything that is missing at once", async () => {
  const { headers } = await signInAs("contributor");

  const html = await (await addRecipe("Publish", { person: "new", ingredients: " \r\n ", steps: "" }, { headers })).text();

  expect(problemsIn(html)).toEqual({
    title: "Enter a title.",
    newName: "Enter their name.",
    ingredients: "Add the ingredients, or save this as a draft.",
    steps: "Add the method, or save this as a draft.",
  });
});

test("everything typed is still there after a problem, with nothing saved", async () => {
  const { headers } = await signInAs("contributor");
  const typed = {
    title: "",
    arabicTitle: "شوربة",
    person: "new",
    newName: unique("Teta Unsaved"),
    newArabicName: "ستي",
    newRelation: "Test \"grandmother\"",
    newStory: "One\nTwo",
    category: "Soups",
    description: "\nStarts on the second line",
    links: "A video https://example.com/a b\nhttps://example.com/",
    servings: "six",
    prepMinutes: "10",
    cookMinutes: "0",
    ingredients: "1. Salt\n\n  Pepper & <b>more</b>",
    steps: "1) Boil",
    notes: "A note",
  };

  const html = await (await addRecipe("Publish", typed, { headers })).text();

  expect(typedIn(html)).toEqual(typed);
  expect(problemsIn(html)).toEqual({ title: "Enter a title.", servings: "Use a whole number from 1 to 500." });
  expect(await (await request("/", { headers })).text()).not.toContain(typed.newName);
});

test("a person or category that does not exist is refused", async () => {
  const { headers } = await signInAs("contributor");
  for (const person of ["999999999", "99999999999", "0", "1 OR 1=1"]) {
    const html = await (await addRecipe("Publish", { title: "Soup", person, ...basics }, { headers })).text();
    expect(problemsIn(html), person).toEqual({ person: "Choose who it is from." });
  }
  const html = await (await addRecipe("Publish", { title: "Soup", person: await someone(), category: "Other", ...basics }, { headers })).text();
  expect(problemsIn(html)).toEqual({ category: "Choose a category from the list." });
});

test("pasted lines lose their numbers, bullets and blank lines, but not their amounts", async () => {
  const { headers } = await signInAs("contributor");
  const person = await createPerson();

  const page = await readPage(
    savedAddress(
      await addRecipe(
        "Publish",
        {
          title: unique("Pasted"),
          person: String(person.id),
          ingredients:
            "1. 2 cups lentils\r\n\r\n2) 1.5 cups rice\r\n   \r\n• Salt\r\n- Pepper\r\n1.5 spoons cumin\r\n1-inch piece of ginger\r\n1-2 onions\r\n1 - 2 lemons\r\n4 eggs\r\n١- كوب عدس\r\n",
          steps: "1. Boil.\n2.Stir\t well.\r3 - Rest for 10 minutes.\n\n12) Serve.\n13.\n",
        },
        { headers },
      ),
    ),
  );

  expect(linesOf(page, "ul")).toEqual([
    "2 cups lentils",
    "1.5 cups rice",
    "Salt",
    "Pepper",
    "1.5 spoons cumin",
    "1-inch piece of ginger",
    "1-2 onions",
    "1 - 2 lemons",
    "4 eggs",
    "كوب عدس",
  ]);
  expect(linesOf(page, "ol")).toEqual(["Boil.", "Stir well.", "Rest for 10 minutes.", "Serve."]);
});

test("text at the longest allowed length is saved, and one more is refused beside its field", async () => {
  const { headers } = await signInAs("contributor");
  const limits: Record<string, [longest: number, problem: string]> = {
    title: [120, "Use at most 120 characters."],
    arabicTitle: [120, "Use at most 120 characters."],
    newName: [60, "Use at most 60 characters."],
    newArabicName: [60, "Use at most 60 characters."],
    newRelation: [100, "Use at most 100 characters."],
    newStory: [5000, "Use at most 5,000 characters."],
    description: [5000, "Use at most 5,000 characters."],
    notes: [5000, "Use at most 5,000 characters."],
    ingredients: [200, "Line 1 is too long. Use at most 200 characters in a line."],
    steps: [1000, "Line 1 is too long. Use at most 1,000 characters in a line."],
  };
  const filled = (extra: number) => ({
    person: "new",
    ...Object.fromEntries(Object.entries(limits).map(([name, [longest]]) => [name, "ع".repeat(longest + extra)])),
  });

  expect(problemsIn(await (await addRecipe("Publish", filled(1), { headers })).text())).toEqual(
    Object.fromEntries(Object.entries(limits).map(([name, [, problem]]) => [name, problem])),
  );
  savedAddress(await addRecipe("Publish", filled(0), { headers }));
});

test("at most 100 ingredients and 100 steps are allowed", async () => {
  const { headers } = await signInAs("contributor");
  const lines = (count: number) => Array.from({ length: count }, (_, index) => `Line ${index}`).join("\r\n");
  const send = async (count: number) =>
    addRecipe("Publish", { title: unique("Long"), person: await someone(), ingredients: lines(count), steps: lines(count) }, { headers });

  savedAddress(await send(100));
  expect(problemsIn(await (await send(101)).text())).toEqual({
    ingredients: "Use at most 100 lines.",
    steps: "Use at most 100 lines.",
  });
});

test("numbers can be Arabic digits, and anything else is refused", async () => {
  const { headers } = await signInAs("contributor");
  const send = async (servings: string, minutes: string) =>
    addRecipe(
      "Publish",
      { title: unique("Counted"), person: await someone(), servings, prepMinutes: minutes, cookMinutes: minutes, ...basics },
      { headers },
    );

  expect(await readPage(savedAddress(await send(" ٦ ", "٤٥")))).toContain("Serves 6. Prep 45 min, cook 45 min.");
  const minutes = "Use a whole number of minutes, up to 43,200 (30 days).";
  for (const [servings, time] of [["0", "-1"], ["501", "43201"], ["1.5", "15 min"], ["99999999999", "99999999999"]] as const) {
    expect(problemsIn(await (await send(servings, time)).text()), servings).toEqual({
      servings: "Use a whole number from 1 to 500.",
      prepMinutes: minutes,
      cookMinutes: minutes,
    });
  }
});

test("hostile text shows as plain text wherever it appears", async () => {
  const { headers } = await signInAs("contributor");
  const attack = `<img src=x onerror="alert(1)"><script>alert('07')</script>`;
  const field = Object.fromEntries(
    ["arabicTitle", "newArabicName", "newRelation", "newStory", "description", "ingredients", "steps", "notes"].map(
      (name) => [name, attack],
    ),
  );
  const newName = unique("<b>T</b>");

  const address = savedAddress(
    await addRecipe("Publish", { ...field, title: unique(attack), person: "new", newName }, { headers }),
  );

  const personAddress = /href="(\/people\/\d+)"/.exec(await readPage(address))?.[1] ?? "";
  for (const path of [address, personAddress, "/"]) {
    const html = await (await request(path)).text();
    expect(html, path).not.toContain("<img src=x");
    expect(html, path).not.toContain("<script>alert");
    expect(html, path).not.toContain("<b>T</b>");
    expect(html, path).toContain("&lt;img src=x");
  }
});

test("characters that cannot be seen or stored do not count as text", async () => {
  const { headers } = await signInAs("contributor");
  const title = unique("Quiet");

  const html = await (await addRecipe("Publish", { title: "\u200b \u200f", person: await someone(), ingredients: "\u200b", steps: "\0" }, { headers })).text();
  expect(Object.keys(problemsIn(html))).toEqual(["title", "ingredients", "steps"]);

  const address = savedAddress(await addRecipe("Publish", { title: `\0${title}\u0007`, person: await someone(), ...basics }, { headers }));
  expect(await readPage(address)).toContain(`>${title}</h1>`);
});

test.each(["visitor", "member", "admin with only a password"] as const)(
  "a %s cannot add a recipe or a person, even by sending the form directly",
  async (who) => {
    const contributor = await signInAs("contributor");
    const headers = await headersOf(who);
    const [title, newName] = [unique("Refused"), unique("Teta Refused")];

    expect((await request("/recipes/new", { headers })).status).toBe(404);
    expect(await (await request("/", { headers })).text()).not.toContain("Add a recipe");

    for (const button of ["Publish", "Save as draft"] as const) {
      const response = await addRecipe(
        button,
        { title, person: "new", newName, ...basics },
        { headers: contributor.headers, changeHeaders: headers },
      );
      expect(response.status, button).toBe(404);
    }
    const home = await (await request("/", { headers: contributor.headers })).text();
    expect(home).not.toContain(title);
    expect(home).not.toContain(newName);
  },
);

test("a contributor finds the way to add a recipe from the contents, keeping the filters", async () => {
  const { headers } = await signInAs("contributor");
  await createRecipe();

  expect(await (await request("/?category=Soups", { headers })).text()).toContain('href="/recipes/new?category=Soups"');
});
