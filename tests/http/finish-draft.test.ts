import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, db, unique } from "../support/data.ts";
import { request } from "../support/http.ts";
import { addRecipe, changeDraft, problemsIn, readPage, savedAddress, typedIn } from "../support/recipe-form.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

const basics = { ingredients: "1 cup test rice", steps: "Cook the rice." };

/** A contributor, and a draft they entered. */
async function authorWithDraft() {
  const author = await signInAs("contributor");
  const person = await createPerson({ name: unique("Teta") });
  const typed = { title: unique("Half remembered"), person: String(person.id), notes: "Ask about the spice." };
  const address = savedAddress(await addRecipe("Save as draft", typed, { headers: author.headers }));
  return { author, person, typed, address };
}

test("the author opens a draft, adds what is missing and publishes it", async () => {
  const { author, typed, address } = await authorWithDraft();
  const { headers } = author;
  expect(await readPage(address, headers)).toContain(`href="${address}/edit"`);
  const form = typedIn(await (await request(`${address}/edit`, { headers })).text());
  expect(form).toMatchObject({ ...typed, ingredients: "", steps: "", servings: "" });

  const missing = await (await changeDraft(address, "Publish", form, { headers })).text();
  expect(Object.keys(problemsIn(missing))).toEqual(["ingredients", "steps"]);
  expect((await request(address)).status).toBe(404);

  const published = await changeDraft(address, "Publish", { ...form, ...basics }, { headers });

  expect(savedAddress(published)).toBe(address);
  const page = await readPage(address);
  expect(page).toContain(`>${typed.title}</h1>`);
  expect(page).toContain("1 cup test rice");
  expect(page).toContain("Ask about the spice.");
});

test("the form for a draft holds everything that was saved, and saving it again changes nothing", async () => {
  const { headers } = await signInAs("contributor");
  const typed = {
    title: unique("Whole"),
    arabicTitle: "شوربة",
    person: String((await createPerson()).id),
    category: "Soups",
    description: "One\n\nTwo",
    servings: "6",
    prepMinutes: "0",
    cookMinutes: "35",
    ingredients: "Salt\n1.5 cups rice",
    steps: "Boil.\nServe.",
    notes: "A note",
  };
  const address = savedAddress(await addRecipe("Save as draft", typed, { headers }));
  const open = async () => typedIn(await (await request(`${address}/edit`, { headers })).text());
  expect(await open()).toMatchObject(typed);

  await changeDraft(address, "Save as draft", await open(), { headers });

  expect(await open()).toMatchObject(typed);
  expect((await request(address)).status).toBe(404);
});

test("a draft can move to someone new", async () => {
  const { author, typed, address } = await authorWithDraft();
  const newName = unique("Teta New");

  await changeDraft(address, "Save as draft", { ...typed, person: "new", newName }, { headers: author.headers });

  expect(await readPage(address, author.headers)).toContain(newName);
});

test("the admin publishes a draft someone else entered, and one that no account entered", async () => {
  const { headers } = await adminWithSecondStep();
  const { typed, address } = await authorWithDraft();
  const old = await createRecipe({ status: "draft" });

  for (const [path, fields] of [
    [address, typed],
    [`/recipes/${old.id}`, { title: old.title, person: String(old.person_id) }],
  ] as const) {
    savedAddress(await changeDraft(path, "Publish", { ...fields, ...basics }, { headers }));
    expect((await request(path)).status).toBe(200);
  }
});

test.each(["visitor", "member", "contributor", "admin with only a password"] as const)(
  "a %s cannot change a draft someone else entered, even by sending the form directly",
  async (who) => {
    const { author, typed, address } = await authorWithDraft();
    const headers = await headersOf(who);

    expect((await request(`${address}/edit`, { headers })).status).toBe(404);
    expect(await readPage(address, headers)).not.toContain(`${address}/edit`);
    for (const button of ["Publish", "Save as draft"] as const) {
      const response = await changeDraft(
        address,
        button,
        { ...typed, ...basics, title: "Taken over" },
        { headers: author.headers, changeHeaders: headers },
      );
      expect(response.status, button).toBe(404);
    }

    expect(await readPage(address, author.headers)).toContain(`${typed.title} (draft)`);
  },
);

test("a contributor cannot reach another draft by changing the number in the form", async () => {
  const mine = await authorWithDraft();
  const theirs = await authorWithDraft();

  for (const recipeId of [theirs.address.split("/")[2] ?? "", "999999999", "abc", ""]) {
    const response = await changeDraft(
      mine.address,
      "Publish",
      { ...mine.typed, ...basics, recipeId },
      { headers: mine.author.headers },
    );
    expect(response.status, recipeId).toBe(404);
  }
  expect(await readPage(theirs.address, theirs.author.headers)).toContain(`${theirs.typed.title} (draft)`);
});

test("someone who is no longer a contributor cannot change the drafts they entered", async () => {
  const { author, address } = await authorWithDraft();
  await db.query("UPDATE accounts SET role = 'member' WHERE id = $1", [author.account.id]);

  expect((await request(`${address}/edit`, { headers: author.headers })).status).toBe(404);
});

test("a published recipe is not a draft to finish", async () => {
  const { headers } = await adminWithSecondStep();
  const recipe = await createRecipe();

  expect((await request(`/recipes/${recipe.id}/edit`, { headers })).status).toBe(404);
  expect(await readPage(`/recipes/${recipe.id}`, headers)).not.toContain("/edit");
  for (const id of ["999999999", "abc"]) {
    expect((await request(`/recipes/${id}/edit`, { headers })).status, id).toBe(404);
  }
});
