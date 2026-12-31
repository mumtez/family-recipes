import { beforeAll, expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, db, unique } from "../support/data.ts";
import { decode, openForm, sendForm, submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { alertIn } from "../support/links.ts";
import { addRecipe, editRecipe, readPage, savedAddress } from "../support/recipe-form.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

let admin: Awaited<ReturnType<typeof adminWithSecondStep>>;
let author: Awaited<ReturnType<typeof signInAs>>;
beforeAll(async () => {
  [admin, author] = await Promise.all([adminWithSecondStep(), signInAs("contributor")]);
});

const words = (html: string) => decode(html.replace(/<!-- -->/g, "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ");

async function newRecipe(button: "Publish" | "Save as draft" = "Publish") {
  const person = await createPerson({ name: unique("Teta") });
  const typed = {
    title: unique("Lentil soup"),
    person: String(person.id),
    ingredients: "1 cup lentils\nSalt",
    steps: "Boil.",
  };
  const address = savedAddress(await addRecipe(button, typed, { headers: author.headers }));
  return { typed, address, person };
}

const edit = (address: string, fields: Record<string, string>) =>
  editRecipe(address, "Save changes", fields, { headers: author.headers });
const restore = (address: string, version: number) =>
  submitForm(`${address}/versions/${version}`, "Restore this version", {}, { headers: admin.headers });
/** Each line of the list: the version, who changed it and what. */
const versionsOf = async (address: string) =>
  [...(await readPage(`${address}/versions`, admin.headers)).matchAll(/<li\b[^>]*>(.*?)<\/li>/gs)].map(([, line]) =>
    words(line ?? ""),
  );

test("the admin sees each earlier version, with who changed what", async () => {
  const { typed, address } = await newRecipe();
  expect(await readPage(address, admin.headers)).not.toContain(`${address}/versions`);
  await edit(address, { ...typed, ingredients: "2 cups lentils\nSalt", servings: "4" });
  const other = await createPerson({ name: unique("Khalto") });
  await editRecipe(
    address,
    "Hide from visitors and save as a draft",
    { ...typed, ingredients: "2 cups lentils\nSalt", servings: "4", person: String(other.id) },
    { headers: admin.headers },
  );

  expect(await readPage(address, admin.headers)).toContain(`href="${address}/versions"`);
  const versions = await versionsOf(address);

  expect(versions).toHaveLength(3);
  expect(versions[0]).toContain(admin.account.display_name);
  expect(versions[0]).toContain("Changed: who it is from.");
  expect(versions[0]).toContain("Moved back to a draft.");
  expect(versions[1]).toContain(author.account.display_name);
  expect(versions[1]).toContain("Changed: servings, ingredients.");
  expect(versions[2]).toContain("Version 1");
  expect(versions[2]).toContain("Entered.");
});

test("saving a draft keeps the version before it too, and saving without a change keeps nothing", async () => {
  const { typed, address } = await newRecipe("Save as draft");
  const save = (fields: Record<string, string>) =>
    editRecipe(address, "Save as draft", fields, { headers: author.headers });

  await save({ ...typed, notes: "Ask her." });
  await save({ ...typed, notes: "Ask her." });
  // Spaces that the site takes away again are no change either.
  await save({ ...typed, notes: "  Ask her.\n" });

  expect(await versionsOf(address)).toHaveLength(2);
});

test("restoring a version makes a new one, so nothing is lost", async () => {
  const { typed, address } = await newRecipe();
  await edit(address, { ...typed, arabicTitle: "شوربة عدس", title: "Spoiled <b>soup</b>", ingredients: "Water\nSalt" });

  const html = await readPage(`${address}/versions/1`, admin.headers);
  expect(html).toMatch(/<p lang="ar" dir="rtl"[^>]*>(<mark>)?شوربة عدس</);
  const page = words(html);
  expect(page).toContain("1 cup lentils");
  expect(page).toContain("Water");
  expect(page).toContain("Spoiled <b>soup</b>");
  const restored = await restore(address, 1);

  expect(savedAddress(restored)).toBe(address);
  const recipe = await readPage(address);
  expect(recipe).toContain(`>${typed.title}</h1>`);
  expect(recipe).toContain("1 cup lentils");
  expect(await versionsOf(address)).toHaveLength(3);

  await restore(address, 2);
  expect(await readPage(address)).toContain("Water");
  expect(await versionsOf(address)).toHaveLength(4);
});

test.each(["visitor", "member", "contributor", "admin with only a password"] as const)(
  "a %s cannot see or restore earlier versions, even by sending the form directly",
  async (who) => {
    const { typed, address } = await newRecipe();
    await edit(address, { ...typed, title: unique("Newer") });
    // The contributor is the one who entered the recipe.
    const headers = who === "contributor" ? author.headers : await headersOf(who);

    expect(await readPage(address, headers)).not.toContain("/versions");
    for (const path of ["versions", "versions/1"]) {
      expect((await request(`${address}/${path}`, { headers })).status, path).toBe(404);
    }
    const form = await openForm(`${address}/versions/1`, "Restore this version", { headers: admin.headers });
    const response = await sendForm(form, {}, headers);

    expect(response.status).toBe(404);
    expect(await readPage(address)).not.toContain(typed.title);
  },
);

test("restoring a version never publishes a draft, and never leaves a published recipe without a method", async () => {
  const { typed, address } = await newRecipe();
  await editRecipe(address, "Hide from visitors and save as a draft", { ...typed, steps: "" }, { headers: admin.headers });

  expect(await readPage(`${address}/versions/1`, admin.headers)).toContain("It stays a draft");
  await restore(address, 1);
  expect((await request(address)).status).toBe(404);
  expect(await readPage(address, admin.headers)).toContain("Boil.");

  await editRecipe(address, "Publish", typed, { headers: admin.headers });
  expect(await readPage(`${address}/versions/2`, admin.headers)).toContain("becomes a draft");
  await restore(address, 2);
  expect((await request(address)).status).toBe(404);
  expect(await readPage(address, admin.headers)).not.toContain("Boil.");
});

test("a version from someone who is no longer on the site comes back under the person the recipe has now", async () => {
  const { typed, address, person } = await newRecipe();
  const other = await createPerson({ name: unique("Khalto") });
  await edit(address, { ...typed, person: String(other.id), ingredients: "Water" });
  await db.query("DELETE FROM people WHERE id = $1", [person.id]);

  const page = words(await readPage(`${address}/versions/1`, admin.headers));
  expect(page).toContain(`${person.name} is no longer on the site`);
  await restore(address, 1);

  const recipe = await readPage(address);
  expect(recipe).toContain("1 cup lentils");
  expect(recipe).toContain(other.name);
});

test("a version that differs only in its deleted person or its status has nothing to restore", async () => {
  const { typed, address, person } = await newRecipe();
  const other = await createPerson({ name: unique("Khalto") });
  await edit(address, { ...typed, person: String(other.id) });
  await db.query("DELETE FROM people WHERE id = $1", [person.id]);

  const page = await readPage(`${address}/versions/1`, admin.headers);
  expect(page).not.toContain("Restore this version");
  expect(page).toContain("nothing to restore");
});

test("the admin is warned when the recipe changed after they opened the version", async () => {
  const { typed, address } = await newRecipe();
  await edit(address, { ...typed, title: unique("Second") });
  const form = await openForm(`${address}/versions/1`, "Restore this version", { headers: admin.headers });
  const third = unique("Third");
  await edit(address, { ...typed, title: third });

  const html = await (await sendForm(form)).text();

  expect(words(alertIn(html) ?? "")).toContain(`${author.account.display_name} changed this recipe on`);
  expect(await readPage(address)).toContain(third);
  // The page now compares with the newest version, and the button works again.
  const again = await openForm(`${address}/versions/1`, "Restore this version", { headers: admin.headers, html });
  expect(savedAddress(await sendForm(again))).toBe(address);
});

test("versions that are not there are not found", async () => {
  const recipe = await createRecipe();
  for (const path of ["1/versions", `${recipe.id}/versions/1`, `${recipe.id}/versions/2`, `${recipe.id}/versions/abc`, "999999999/versions"]) {
    const expected = path === "1/versions" ? 200 : 404;
    expect((await request(`/recipes/${path}`, { headers: admin.headers })).status, path).toBe(expected);
  }
});
