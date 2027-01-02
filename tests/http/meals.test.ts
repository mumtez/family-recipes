import { expect, test, vi } from "vitest";
import { createAccount, headersOf, signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, db, insert, putInTrash, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { alertIn } from "../support/links.ts";
import { createMeal, mealFileNameOf } from "../support/meals.ts";
import { filesKept, openPhoto, upload } from "../support/photos.ts";
import { jpeg } from "../support/pictures.ts";
import { pageIn, problemsIn, readPage, typedIn } from "../support/recipe-form.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

type Headers = Record<string, string>;

const post = (fields: Record<string, string>, headers: Headers) =>
  submitForm("/meals/new", "Post meal", { eatenOn: "2026-01-02", ...fields }, { headers });
const edit = (meal: { id: number }, fields: Record<string, string>, headers: Headers) =>
  submitForm(`/meals/${meal.id}/edit`, "Save changes", { eatenOn: "2026-01-02", ...fields }, { headers });

/** The address of the meal that the form led to. */
function postedAddress(response: Response): string {
  const address = /^(\/meals\/\d+)\/photos$/.exec(response.headers.get("Location") ?? "")?.[1];
  if (response.status !== 303 || !address) throw new Error(`Nothing was posted: ${response.status}`);
  return address;
}

/** What a page says, without its tags. */
const words = (html: string) => html.replace(/<!--.*?-->/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
/** The part of a page below this heading. */
const section = (html: string, heading: string) =>
  words([...html.matchAll(/<section\b.*?<\/section>/gs)].map(([part]) => part).find((part) => part.includes(`>${heading}<`)) ?? "");

const mealPhotos = (html: string) => [...html.matchAll(/src="\/photos\/meals\/(\d+)\/960"/g)].map(([, id]) => Number(id));

test.each(["member", "contributor", "admin"] as const)("a %s posts a meal, and others see all of it", async (role) => {
  const { account, headers } = role === "admin" ? await adminWithSecondStep() : await signInAs(role);
  const [chef, cousin, reader] = [await createAccount(), await createAccount(), await signInAs("member")];
  const person = await createPerson();
  const [rice, bread] = [
    await createRecipe({ person_id: person.id, title: unique("Rice") }),
    await createRecipe({ person_id: person.id, title: unique("Bread") }),
  ];
  const name = unique("Eid lunch");

  const answer = await post(
    {
      name,
      "recipe-0": String(rice.id),
      "chef-0": String(chef.id),
      "recipe-1": String(bread.id),
      "chef-1": "",
      [`tag-${cousin.id}`]: "on",
      [`tag-${account.id}`]: "on",
    },
    headers,
  );

  const html = await readPage(postedAddress(answer), reader.headers);
  expect(html).toMatch(new RegExp(`<h1[^>]*>${name}</h1>`));
  expect(words(html)).toContain("Friday, January 2, 2026");
  expect(words(html)).toContain(`Posted by ${account.display_name}`);
  expect(section(html, "What we ate")).toBe(
    ` What we ate ${rice.title} From ${person.name} Chef: ${chef.display_name} ${bread.title} From ${person.name} `,
  );
  expect(html).toContain(`href="/recipes/${rice.id}"`);
  const there = section(html, "Who was there");
  expect(there).toContain(cousin.display_name);
  expect(there).toContain(account.display_name);
  expect(there).not.toContain(chef.display_name);

  const list = await readPage("/meals", reader.headers);
  for (const text of [name, rice.title, bread.title, cousin.display_name]) expect(list).toContain(text);
});

test("only the day is needed, and without a name it is the heading", async () => {
  const { headers } = await signInAs("member");

  const html = await readPage(postedAddress(await post({ eatenOn: "1987-06-05" }, headers)), headers);

  expect(html).toMatch(/<h1[^>]*>Friday, June 5, 1987<\/h1>/);
  expect(html).not.toContain("What we ate");
  expect(html).not.toContain("Who was there");
});

test("meals are listed with the latest day first, and the older ones are on further pages", { timeout: 30_000 }, async () => {
  const { headers } = await signInAs("member");
  const owner = await createAccount();
  // Older than any other test's, so that they are together at the end of the list.
  const names = Array.from({ length: 26 }, (_, index) => unique(`Old meal ${index}`));
  for (const [index, name] of names.entries()) {
    await createMeal({ account_id: owner.id, name, eaten_on: `1901-01-${String(31 - index).padStart(2, "0")}` });
  }

  const readAll = async () => {
    const found = new Set<string>();
    let address: string | undefined = "/meals";
    while (address) {
      const html: string = await readPage(address, headers);
      for (const name of names.filter((each) => html.includes(each)).sort((a, b) => html.indexOf(a) - html.indexOf(b))) found.add(name);
      address = /href="(\/meals\?page=\d+)"[^>]*>Earlier meals/.exec(html)?.[1];
    }
    return [...found];
  };
  // Other tests post and delete meals meanwhile, which can move one of these to a page that was read already.
  await vi.waitFor(async () => expect(await readAll()).toEqual(names), { timeout: 20_000 });
  for (const page of ["0", "-1", "abc", "999999999", "99999999999"]) {
    expect((await request(`/meals?page=${page}`, { headers })).status, page).toBe(200);
  }
});

test.each([
  ["no day", { eatenOn: "" }, { eatenOn: "Choose the day of the meal." }],
  ["a day that does not exist", { eatenOn: "2026-02-30" }, { eatenOn: "Choose the day of the meal." }],
  ["something other than a day", { eatenOn: "'; --" }, { eatenOn: "Choose the day of the meal." }],
  ["a day that is still to come", { eatenOn: "2999-01-01" }, { eatenOn: "Choose a day that is not in the future." }],
  ["a day too long ago", { eatenOn: "0001-01-01" }, { eatenOn: "Choose a day in 1900 or later." }],
  ["a name that is too long", { name: "m".repeat(101) }, { name: "Use at most 100 characters." }],
  ["a recipe that is not a number", { "recipe-0": "abc" }, { "recipe-0": "Choose a recipe from the list." }],
  ["a chef who is not a number", { "recipe-0": "6", "chef-0": "abc" }, { "recipe-0": "Choose someone from the list." }],
])("a meal with %s is refused, and what was typed stays", async (_name, fields, problems) => {
  const { account, headers } = await signInAs("member");

  const answer = await post({ name: "Sample meal", ...fields }, headers);

  expect(answer.status).toBe(200);
  const html = await answer.text();
  expect(problemsIn(html)).toEqual(problems);
  expect(alertIn(html)).toContain("Not saved yet.");
  expect(typedIn(html).name).toBe("name" in fields ? fields.name : "Sample meal");
  expect((await db.query("SELECT FROM meals WHERE account_id = $1", [account.id])).rowCount).toBe(0);
});

test("a chef needs a recipe, and a recipe is on a meal once", async () => {
  const { account, headers } = await signInAs("member");
  const recipe = await createRecipe();
  const [id, chef] = [String(recipe.id), String(account.id)];

  const html = await (await post({ "recipe-0": "", "chef-0": chef, "recipe-1": id, "recipe-2": id, "chef-2": chef }, headers)).text();

  expect(problemsIn(html)).toEqual({
    "recipe-0": "Choose the recipe they cooked too.",
    "recipe-2": "This recipe is here twice. Choose another one.",
  });
  expect(typedIn(html)).toMatchObject({ "recipe-0": "", "chef-0": chef, "recipe-1": id, "chef-1": "", "recipe-2": id, "chef-2": chef });
});

test("nothing is saved with a recipe or an account that is not there", async () => {
  const { account, headers } = await signInAs("member");
  const deleted = await createRecipe();
  await putInTrash(deleted, account);
  const left = await createAccount();
  await db.query("UPDATE accounts SET disabled = true WHERE id = $1", [left.id]);

  for (const fields of [{ "recipe-0": String(deleted.id) }, { "recipe-0": "999999999" }]) {
    expect(alertIn(await (await post(fields, headers)).text())).toContain("is not in the book any more");
  }
  const withoutAccount: Record<string, string>[] = [
    { [`tag-${left.id}`]: "on" },
    { "tag-999999999": "on" },
    { "recipe-0": String((await createRecipe()).id), "chef-0": String(left.id) },
  ];
  for (const fields of withoutAccount) {
    expect(alertIn(await (await post(fields, headers)).text())).toContain("no longer has an account");
  }
  expect((await db.query("SELECT FROM meals WHERE account_id = $1", [account.id])).rowCount).toBe(0);
});

test("the form offers recipes, drafts too, and names without emails", async () => {
  const { headers } = await signInAs("member");
  const person = await createPerson({ name: unique("Teta") });
  const draft = await createRecipe({ person_id: person.id, status: "draft" });
  const [other, left] = [await createAccount(), await createAccount()];
  await db.query("UPDATE accounts SET disabled = true WHERE id = $1", [left.id]);

  const html = await readPage("/meals/new", headers);

  expect(html).toContain(`>${draft.title} (draft), from ${person.name}<`);
  expect(html).toContain(other.display_name);
  expect(html).not.toContain(other.email);
  expect(html).not.toContain(left.display_name);
});

test("before scripts load, a button adds a line for another recipe and saves nothing", async () => {
  const { account, headers } = await signInAs("member");
  const recipe = await createRecipe();
  const fields = { name: "Sample meal", "recipe-0": String(recipe.id) };

  const html = await (await submitForm("/meals/new", "Add another recipe", fields, { headers })).text();

  expect(typedIn(html)).toMatchObject({ name: "Sample meal", "recipe-0": String(recipe.id), "recipe-1": "" });
  expect((await db.query("SELECT FROM meals WHERE account_id = $1", [account.id])).rowCount).toBe(0);
});

test("who posted a meal changes everything about it", async () => {
  const { account, headers } = await signInAs("member");
  const [before, after] = [await createRecipe(), await createRecipe()];
  const [was, is] = [await createAccount(), await createAccount()];
  const meal = await createMeal({ account_id: account.id, recipes: [{ id: before.id, chef: was }], tagged: [was] });
  const form = typedIn(await readPage(`/meals/${meal.id}/edit`, headers));
  expect(form).toMatchObject({ eatenOn: "2020-02-29", "recipe-0": String(before.id), "chef-0": String(was.id) });

  const answer = await edit(
    meal,
    { eatenOn: "2026-01-03", name: "Better name", "recipe-0": String(after.id), "chef-0": String(is.id), [`tag-${is.id}`]: "on" },
    headers,
  );

  expect(answer.headers.get("Location")).toBe(`/meals/${meal.id}`);
  const html = await readPage(`/meals/${meal.id}`, headers);
  for (const text of ["Better name", "Saturday, January 3, 2026", after.title, is.display_name]) expect(html).toContain(text);
  for (const text of [before.title, was.display_name]) expect(html).not.toContain(text);
});

test("someone whose account is disabled stays on their meals", async () => {
  const { account, headers } = await signInAs("member");
  const left = await createAccount();
  const recipe = await createRecipe();
  const meal = await createMeal({ account_id: account.id, recipes: [{ id: recipe.id, chef: left }], tagged: [left] });
  await db.query("UPDATE accounts SET disabled = true WHERE id = $1", [left.id]);

  const fields = { "recipe-0": String(recipe.id), "chef-0": String(left.id), [`tag-${left.id}`]: "on" };
  expect((await edit(meal, fields, headers)).status).toBe(303);

  const html = await readPage(`/meals/${meal.id}`, headers);
  expect(section(html, "What we ate")).toContain(left.display_name);
  expect(section(html, "Who was there")).toContain(left.display_name);
});

test("a recipe in the trash leaves its meals, and is back after it is restored", async () => {
  const { account, headers } = await signInAs("member");
  const [kept, deleted] = [await createRecipe(), await createRecipe()];
  const meal = await createMeal({ account_id: account.id, recipes: [deleted, kept] });
  await putInTrash(deleted, account);

  for (const address of ["/meals", `/meals/${meal.id}`, `/meals/${meal.id}/edit`]) {
    const html = await readPage(address, headers);
    expect(html, address).toContain(kept.title);
    expect(html, address).not.toContain(deleted.title);
  }
  expect(await readPage("/meals/new", headers)).not.toContain(deleted.title);
  // A change in the meantime does not take it off.
  expect((await edit(meal, { "recipe-0": String(kept.id) }, headers)).status).toBe(303);
  await db.query("UPDATE recipes SET deleted_at = NULL, deleted_by = NULL WHERE id = $1", [deleted.id]);

  const html = await readPage(`/meals/${meal.id}`, headers);
  expect(html).toContain(kept.title);
  expect(html).toContain(deleted.title);
});

test("a meal that has too many recipes after one is restored says so, and loses none", async () => {
  const { account, headers } = await signInAs("member");
  const recipes = [];
  for (let count = 0; count < 21; count++) recipes.push(await createRecipe());
  const meal = await createMeal({ account_id: account.id, recipes });
  const fields = Object.fromEntries(recipes.map(({ id }, line) => [`recipe-${line}`, String(id)]));

  const html = await (await edit(meal, fields, headers)).text();

  expect(problemsIn(html)).toEqual({ "recipe-20": "A meal can have 20 recipes. Choose “None” for the others." });
  const last = recipes[20]!;
  expect(await readPage(`/meals/${meal.id}`, headers)).toContain(last.title);
  expect((await edit(meal, { ...fields, "recipe-0": "" }, headers)).status).toBe(303);
  const saved = await readPage(`/meals/${meal.id}`, headers);
  expect(saved).toContain(last.title);
  expect(saved).not.toContain(recipes[0]!.title);
});

test("a deleted meal goes with its photos, their files and its comments", async () => {
  const { account, headers } = await signInAs("member");
  const meal = await createMeal({ account_id: account.id, recipes: [await createRecipe()], tagged: [account] });
  await insert("meal_comments", { meal_id: meal.id, account_id: account.id, text: "Sample comment" });
  await upload(`/meals/${meal.id}/photos/upload`, await jpeg(), headers);
  const [photo] = mealPhotos(await readPage(`/meals/${meal.id}`, headers));
  const fileName = await mealFileNameOf(photo);
  expect(filesKept().filter((name) => name.startsWith(fileName))).toHaveLength(3);

  const answer = await submitForm(`/meals/${meal.id}/edit`, "Delete for good", {}, { headers });

  expect(answer.headers.get("Location")).toBe("/meals");
  expect((await request(`/meals/${meal.id}`, { headers })).status).toBe(404);
  expect((await openPhoto(`meals/${photo}`, 960, headers)).status).toBe(404);
  expect(filesKept().filter((name) => name.startsWith(fileName))).toEqual([]);
});

test("photos are kept in the order they were added, up to 10, and one can be removed", async () => {
  const { account, headers } = await signInAs("member");
  const meal = await createMeal({ account_id: account.id });
  const file = await jpeg(60, 80);
  const send = () => upload(`/meals/${meal.id}/photos/upload`, file, headers);
  for (let count = 0; count < 8; count++) await send();

  // Together, so that two of them want the last place.
  const answers = await Promise.all([send(), send(), send()]);

  expect(answers.map(({ status }) => status).sort()).toEqual([200, 200, 409]);
  expect(answers.find(({ status }) => status === 409)?.problem).toBe("full");
  const all = mealPhotos(await readPage(`/meals/${meal.id}`, headers));
  expect(all).toHaveLength(10);
  expect(all).toEqual(all.toSorted((a, b) => a - b));
  const last = await openPhoto(`meals/${all[9]}`, 480, headers);
  expect(last.status).toBe(200);
  expect(last.headers.get("Cache-Control")).toBe("private, no-store");

  await submitForm(`/meals/${meal.id}/photos`, "Remove photo", { photoId: String(all[9]) }, { headers });
  expect(mealPhotos(await readPage(`/meals/${meal.id}`, headers))).toEqual(all.slice(0, 9));
});

test("a photo of a meal is not served as one of a recipe, and the other way around", async () => {
  const { account, headers } = await signInAs("member");
  const meal = await createMeal({ account_id: account.id });
  await upload(`/meals/${meal.id}/photos/upload`, await jpeg(), headers);
  const [id] = mealPhotos(await readPage(`/meals/${meal.id}`, headers));

  const [own, other] = [await openPhoto(`meals/${id}`, 480, headers), await openPhoto(id, 480, headers)];

  expect(own.status).toBe(200);
  expect(other.file.equals(own.file)).toBe(false);
  for (const wrong of ["meals/0", "meals/abc", "meals/999999999"]) {
    expect((await openPhoto(wrong, 480, headers)).status, wrong).toBe(404);
  }
  expect((await openPhoto(`meals/${id}`, 481, headers)).status).toBe(404);
});

test.each(["visitor", "admin with only a password"] as const)("a %s is not told that there are meals", async (who) => {
  const headers = await headersOf(who);
  const author = await signInAs("member");
  const name = unique("Private meal");
  const meal = await createMeal({ account_id: author.account.id, name, tagged: [author.account] });
  await upload(`/meals/${meal.id}/photos/upload`, await jpeg(), author.headers);
  const [photo] = mealPhotos(await readPage(`/meals/${meal.id}`, author.headers));

  expect(await (await request("/", { headers })).text()).not.toContain("/meals");
  const missing = await request("/meals/999999999", { headers });
  for (const address of ["/meals", "/meals/new", `/meals/${meal.id}`, `/meals/${meal.id}/edit`, `/meals/${meal.id}/photos`]) {
    const answer = await request(address, { headers });
    expect(answer.status, address).toBe(missing.status);
    const html = await answer.text();
    expect(html, address).not.toContain(name);
    expect(html, address).not.toContain(author.account.display_name);
  }
  expect(missing.status).toBe(404);
  expect((await openPhoto(`meals/${photo}`, 480, headers)).status).toBe(404);
});

test("another member reads a meal without any way to change it", async () => {
  const { headers } = await signInAs("member");
  const meal = await createMeal();

  const html = await readPage(`/meals/${meal.id}`, headers);

  expect(html).not.toContain(`/meals/${meal.id}/edit`);
  expect(html).not.toContain(`/meals/${meal.id}/photos`);
});

test("nothing is posted by someone who was signed out while filling in the form", async () => {
  const { account, headers } = await signInAs("member");

  const answer = await submitForm("/meals/new", "Post meal", { eatenOn: "2026-01-02", name: "Sample meal" }, {
    headers,
    changeHeaders: { Cookie: "" },
  });

  // Without scripts the page that comes back is the one visitors get.
  expect(answer.status).toBe(404);
  expect((await db.query("SELECT FROM meals WHERE account_id = $1", [account.id])).rowCount).toBe(0);
});

test("comments on a meal are read, changed and deleted like those on a recipe, and stay apart from them", async () => {
  const [author, reader] = [await signInAs("member"), await signInAs("member")];
  const meal = await createMeal();
  const page = `/meals/${meal.id}`;
  const text = unique("Sample comment");

  await submitForm(page, "Add comment", { text }, { headers: author.headers });
  const seen = pageIn(await (await request(page, { headers: reader.headers })).text());
  expect(seen).toContain(text);
  expect(seen).toContain(author.account.display_name);
  expect(seen).not.toContain("Save comment");

  await submitForm(page, "Save comment", { text: `${text} again` }, { headers: author.headers });
  expect(words(await readPage(page, reader.headers))).toMatch(new RegExp(`, edited .*${text} again`));

  const onRecipe = await insert("comments", { recipe_id: (await createRecipe()).id, account_id: author.account.id, text });
  await submitForm(page, "Delete comment", {}, { headers: author.headers });
  expect(await readPage(page, reader.headers)).toContain("No comments yet.");
  expect((await db.query("SELECT FROM comments WHERE id = $1", [onRecipe.id])).rowCount).toBe(1);

  const refused = await submitForm(page, "Add comment", { text: " " }, { headers: author.headers });
  expect(alertIn(await refused.text())).toBe("Write something first.");
  const gone = await submitForm(page, "Add comment", { text, mealId: "999999999" }, { headers: author.headers });
  expect(gone.status).toBe(404);
});
