import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, db, unique } from "../support/data.ts";
import { request } from "../support/http.ts";
import { addRecipe, editRecipe, problemsIn, readPage, savedAddress, typedIn } from "../support/recipe-form.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

/** A contributor, and a recipe they published. */
async function authorWithRecipe() {
  const author = await signInAs("contributor");
  const typed = {
    title: unique("Lentil soup"),
    person: String((await createPerson()).id),
    ingredients: "1 cup lentils\nSalt",
    steps: "Boil.",
  };
  const address = savedAddress(await addRecipe("Publish", typed, { headers: author.headers }));
  return { author, typed, address };
}

test("a contributor corrects a recipe they published, and visitors read the correction", async () => {
  const { author, typed, address } = await authorWithRecipe();
  const { headers } = author;
  expect(await readPage(address, headers)).toContain(`href="${address}/edit"`);
  const form = typedIn(await (await request(`${address}/edit`, { headers })).text());
  expect(form).toMatchObject(typed);

  const saved = await editRecipe(address, "Save changes", { ...form, ingredients: "2 cups lentils\nSalt" }, { headers });

  expect(savedAddress(saved)).toBe(address);
  expect(await readPage(address)).toContain("2 cups lentils");
});

test("a published recipe cannot be saved without its ingredients and method", async () => {
  const { author, typed, address } = await authorWithRecipe();

  const response = await editRecipe(
    address,
    "Save changes",
    { ...typed, ingredients: "", steps: "" },
    { headers: author.headers },
  );

  expect(Object.keys(problemsIn(await response.text()))).toEqual(["ingredients", "steps"]);
  expect(await readPage(address)).toContain("1 cup lentils");
});

test("a published recipe stays published unless the button that hides it is pressed", async () => {
  const { author, typed, address } = await authorWithRecipe();
  const { headers } = author;

  // As a program would, without saying which button was pressed.
  await editRecipe(address, "Save changes", { ...typed, status: "", notes: "Good cold." }, { headers });
  expect(await readPage(address)).toContain("Good cold.");

  await editRecipe(address, "Hide from visitors and save as a draft", typed, { headers });
  expect((await request(address)).status).toBe(404);
  expect(await readPage(address, headers)).toContain(`${typed.title} (draft)`);
});

test("the admin edits a recipe someone else entered, and one that no account entered", async () => {
  const { headers } = await adminWithSecondStep();
  const { typed, address } = await authorWithRecipe();
  const old = await createRecipe();
  const basics = { ingredients: "Salt", steps: "Boil.", notes: "Corrected by the admin." };

  for (const [path, fields] of [
    [address, typed],
    [`/recipes/${old.id}`, { title: old.title, person: String(old.person_id) }],
  ] as const) {
    expect(await readPage(path, headers)).toContain(`${path}/edit`);
    savedAddress(await editRecipe(path, "Save changes", { ...fields, ...basics }, { headers }));
    expect(await readPage(path)).toContain("Corrected by the admin.");
  }
});

test.each(["visitor", "member", "contributor", "admin with only a password"] as const)(
  "a %s cannot edit a published recipe someone else entered, even by sending the form directly",
  async (who) => {
    const { author, typed, address } = await authorWithRecipe();
    const headers = await headersOf(who);

    expect((await request(`${address}/edit`, { headers })).status).toBe(404);
    expect(await readPage(address, headers)).not.toContain(`${address}/edit`);
    for (const button of ["Save changes", "Hide from visitors and save as a draft"] as const) {
      const response = await editRecipe(
        address,
        button,
        { ...typed, title: "Taken over" },
        { headers: author.headers, changeHeaders: headers },
      );
      expect(response.status, button).toBe(404);
    }

    expect(await readPage(address)).toContain(`>${typed.title}</h1>`);
  },
);

test("a contributor cannot edit a recipe that no account entered", async () => {
  const { headers } = await signInAs("contributor");
  const recipe = await createRecipe();

  expect((await request(`/recipes/${recipe.id}/edit`, { headers })).status).toBe(404);
  expect(await readPage(`/recipes/${recipe.id}`, headers)).not.toContain("/edit");
});

test("someone who is no longer a contributor cannot edit the recipes they entered", async () => {
  const { author, typed, address } = await authorWithRecipe();
  const { headers } = author;

  const response = await editRecipe(address, "Save changes", { ...typed, title: "Too late" }, {
    headers,
    beforeSending: () => db.query("UPDATE accounts SET role = 'member' WHERE id = $1", [author.account.id]),
  });

  expect(response.status).toBe(404);
  expect((await request(`${address}/edit`, { headers })).status).toBe(404);
  expect(await readPage(address)).toContain(typed.title);
});

test("a recipe that is not there cannot be edited", async () => {
  const { headers } = await adminWithSecondStep();
  for (const id of ["999999999", "abc"]) {
    expect((await request(`/recipes/${id}/edit`, { headers })).status, id).toBe(404);
  }
});
