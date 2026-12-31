import { beforeAll, expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, putInTrash, unique } from "../support/data.ts";
import { decode, openForm, sendForm, submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { alertIn } from "../support/links.ts";
import { fileNameOf, filesKept, openPhoto, photosOn, upload } from "../support/photos.ts";
import { jpeg } from "../support/pictures.ts";
import { addRecipe, problemsIn, readPage, savedAddress, typedIn } from "../support/recipe-form.ts";
import { adminWithSecondStep } from "../support/second-step.ts";
import { inThisOrder } from "../support/turns.ts";

let admin: Awaited<ReturnType<typeof adminWithSecondStep>>;
beforeAll(async () => {
  admin = await adminWithSecondStep();
});

const save = (id: number, fields: Record<string, string>) =>
  submitForm(`/people/${id}/edit`, "Save changes", fields, { headers: admin.headers });
const deletion = (id: number) => openForm(`/people/${id}/edit`, "Delete for good", { headers: admin.headers });
const words = (html: string) => decode(html.replace(/<!-- -->|<[^>]*>/g, ""));

test("the admin corrects a person's name, Arabic name, relation and story, and visitors see it", async () => {
  const person = await createPerson({ name: unique("Teta"), arabic_name: "تيتا", relation: "Grandma", story: "One\n\nTwo" });
  const recipe = await createRecipe({ person_id: person.id });
  const path = `/people/${person.id}`;
  expect(await readPage(path, admin.headers)).toContain(`href="${path}/edit"`);
  const form = typedIn(await (await request(`${path}/edit`, { headers: admin.headers })).text());
  expect(form).toEqual({ name: person.name, arabicName: "تيتا", relation: "Grandma", story: "One\n\nTwo" });

  const name = unique("Tayta");
  const saved = await save(person.id, { name, arabicName: "ستي", relation: "", story: "She <b>sang</b>." });

  expect(saved.status).toBe(303);
  expect(saved.headers.get("Location")).toBe(path);
  const page = await readPage(path);
  expect(page).toContain(`>${name}</h1>`);
  expect(page).toContain("ستي");
  expect(page).not.toContain("Grandma");
  expect(page).toContain("She &lt;b&gt;sang&lt;/b&gt;.");
  expect(await readPage(`/recipes/${recipe.id}`)).toContain(name);
});

test("a person needs a name, and what was typed stays in the form", async () => {
  const person = await createPerson();
  const typed = { name: " ", arabicName: "", relation: "Aunt", story: "s".repeat(5001) };

  const html = await (await save(person.id, typed)).text();

  expect(problemsIn(html)).toEqual({ name: "Enter their name.", story: "Use at most 5,000 characters." });
  expect(typedIn(html)).toEqual(typed);
});

test("the admin deletes a person without recipes", async () => {
  const person = await createPerson();

  const deleted = await sendForm(await deletion(person.id));

  expect(deleted.status).toBe(303);
  expect((await request(`/people/${person.id}`, { headers: admin.headers })).status).toBe(404);
});

test.each([
  ["a published recipe", "published", false, "has 1 recipe in the book,"],
  ["a draft", "draft", false, "has 1 recipe in the book,"],
  ["a recipe in the trash", "published", true, "has 1 recipe in the trash,"],
] as const)("a person with %s cannot be deleted, and the admin is told why", async (_name, status, isDeleted, reason) => {
  const person = await createPerson({ name: unique("Teta") });
  const form = await deletion(person.id);
  const recipe = await createRecipe({ person_id: person.id, status });
  if (isDeleted) await putInTrash(recipe, admin.account);

  const answer = await sendForm(form);

  expect(answer.status).toBe(200);
  expect(words(alertIn(await answer.text()) ?? "")).toContain(`${person.name} ${reason}`);
  const page = await readPage(`/people/${person.id}/edit`, admin.headers);
  expect(page).not.toContain("Delete for good");
  expect(words(page)).toContain(`${person.name} ${reason}`);
});

test("a person can be deleted once their last recipe has moved to someone else", async () => {
  const author = await signInAs("contributor");
  const [person, other] = [await createPerson(), await createPerson()];
  const typed = { title: unique("Soup"), person: String(person.id), ingredients: "Salt", steps: "Boil." };
  const address = savedAddress(await addRecipe("Publish", typed, { headers: author.headers }));
  await submitForm(`${address}/edit`, "Save changes", { ...typed, person: String(other.id) }, { headers: author.headers });

  expect((await sendForm(await deletion(person.id))).status).toBe(303);

  expect((await request(`${address}/versions/1`, { headers: admin.headers })).status).toBe(200);
});

test("deleting a person takes their photo along, and its files", async () => {
  const person = await createPerson();
  const page = `/people/${person.id}`;
  await upload(`${page}/photo/upload`, await jpeg(), admin.headers);
  const [photo] = await photosOn(page, admin.headers);
  const fileName = await fileNameOf(photo?.id);
  const itsFiles = () => filesKept().filter((name) => name.startsWith(fileName));
  expect(itsFiles()).toHaveLength(3);

  expect((await sendForm(await deletion(person.id))).status).toBe(303);

  expect(itsFiles()).toEqual([]);
  expect((await openPhoto(photo?.id, 960, admin.headers)).status).toBe(404);
});

test.each(["recipe first", "deletion first"] as const)(
  "when a person is deleted while a recipe of theirs is being saved, %s, one of the two is refused with a reason",
  async (order) => {
    const author = await signInAs("contributor");
    const person = await createPerson({ name: unique("Teta") });
    const typed = { title: unique("Soup"), person: String(person.id), ingredients: "Salt", steps: "Boil." };
    const deletionForm = await deletion(person.id);
    const recipeForm = await openForm("/recipes/new", "Publish", { headers: author.headers });

    const add = () => sendForm(recipeForm, typed);
    const remove = () => sendForm(deletionForm);
    const answers = await inThisOrder({ people: person.id }, ...(order === "recipe first" ? [add, remove] : [remove, add]));
    const [recipe, removal] = (order === "recipe first" ? answers : answers.toReversed()) as [Response, Response];

    expect([recipe.status, removal.status].sort()).toEqual([200, 303]);
    if (recipe.status === 303) expect(words(alertIn(await removal.text()) ?? "")).toContain("has 1 recipe in the book,");
    else expect(problemsIn(await recipe.text())).toEqual({ person: "Choose who it is from." });
  },
);

test.each(["visitor", "member", "contributor", "admin with only a password"] as const)(
  "a %s cannot edit or delete a person, even by sending the forms directly",
  async (who) => {
    const headers = await headersOf(who);
    // Without recipes, so that nothing but the role stands in the way.
    const person = await createPerson({ name: unique("Teta") });
    const edit = `/people/${person.id}/edit`;
    expect((await request(edit, { headers })).status).toBe(404);
    expect(await readPage(`/people/${person.id}`, headers)).not.toContain("/edit");
    for (const button of ["Save changes", "Delete for good"]) {
      const form = await openForm(edit, button, { headers: admin.headers });
      expect((await sendForm(form, { name: "Taken over" }, headers)).status, button).toBe(404);
    }

    expect(await readPage(`/people/${person.id}`, admin.headers)).toContain(person.name);
  },
);

test("a person who is not there cannot be edited or deleted", async () => {
  const person = await createPerson();
  for (const button of ["Save changes", "Delete for good"]) {
    const form = await openForm(`/people/${person.id}/edit`, button, { headers: admin.headers });
    for (const personId of ["999999999", "abc", ""]) {
      expect((await sendForm(form, { name: "Nobody", personId })).status, personId).toBe(404);
    }
    if (button === "Save changes") expect((await sendForm(form, { name: "Nobody", version: "abc" })).status).toBe(404);
  }
  expect((await request("/people/999999999/edit", { headers: admin.headers })).status).toBe(404);
});

const warningIn = (html: string) => words(/<div[^>]*role="alert"[^>]*>(.*?)<\/div>/s.exec(html)?.[1] ?? "");

test("an admin who saves an older copy of a person is told, keeps what they typed, and can save it on purpose", async () => {
  const person = await createPerson({ name: unique("Teta") });
  const page = `/people/${person.id}`;
  const other = await adminWithSecondStep();
  const form = await openForm(`${page}/edit`, "Save changes", { headers: other.headers });
  await save(person.id, { name: person.name, story: "From the first." });
  const mine = { name: unique("Tayta"), arabicName: "تيتا", relation: "Aunt", story: "Mine." };

  const refused = await sendForm(form, { ...mine, name: "" });
  expect(problemsIn(await refused.clone().text())).toHaveProperty("name");
  const corrected = await openForm(`${page}/edit`, "Save changes", { headers: other.headers, html: await refused.text() });
  const html = await (await sendForm(corrected, mine)).text();

  expect(warningIn(html)).toContain("Not saved. Someone changed this person");
  expect(html).toMatch(new RegExp(`<a [^>]*href="${page}"[^>]*>See this person as they are now`));
  expect(typedIn(html)).toEqual(mine);
  expect(await readPage(page, admin.headers)).toContain("From the first.");

  // A third change while they decide is not overwritten either.
  await save(person.id, { name: person.name, story: "From the third." });
  const second = await openForm(`${page}/edit`, "Save mine instead", { headers: other.headers, html });
  const again = await (await sendForm(second, mine)).text();
  expect(warningIn(again)).toContain("Not saved.");
  expect(await readPage(page, admin.headers)).toContain("From the third.");

  const last = await openForm(`${page}/edit`, "Save mine instead", { headers: other.headers, html: again });
  expect((await sendForm(last, mine)).status).toBe(303);
  expect(await readPage(page, admin.headers)).toContain("Mine.");
});

test("saving the same text about a person twice is no conflict", async () => {
  const person = await createPerson();
  const form = await openForm(`/people/${person.id}/edit`, "Save changes", { headers: admin.headers });
  const typed = { name: person.name, story: "Once." };
  expect((await sendForm(form, typed)).status).toBe(303);
  expect((await sendForm(form, typed)).status).toBe(303);
});

test("of two changes to a person sent at the same moment, the second is refused with a warning", async () => {
  const person = await createPerson();
  const form = await openForm(`/people/${person.id}/edit`, "Save changes", { headers: admin.headers });

  const [first, second] = await inThisOrder(
    { people: person.id },
    ...["First.", "Second."].map((story) => () => sendForm(form, { name: person.name, story })),
  );

  expect([first?.status, second?.status]).toEqual([303, 200]);
  expect(warningIn((await second?.text()) ?? "")).toContain("Not saved.");
  expect(await readPage(`/people/${person.id}`, admin.headers)).toContain("First.");
});
