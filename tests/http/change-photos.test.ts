import { randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, db, insert } from "../support/data.ts";
import { openForm, sendForm, submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { alertIn } from "../support/links.ts";
import { fileNameOf, filesKept, openPhoto, photosOn, recipeWithPhotos, upload, uploadTo } from "../support/photos.ts";
import { jpeg, phoneJpeg } from "../support/pictures.ts";
import { readPage } from "../support/recipe-form.ts";
import { adminWithSecondStep } from "../support/second-step.ts";
import { inThisOrder } from "../support/turns.ts";

type Headers = Record<string, string>;

/** Presses a button for one of the photos of a recipe. */
const press = (recipe: { id: number }, button: string, photoId: number | undefined, headers: Headers, fields = {}, changeHeaders?: Headers) =>
  submitForm(`/recipes/${recipe.id}/photos`, button, { photoId: String(photoId), ...fields }, { headers, ...(changeHeaders && { changeHeaders }) });
const orderOf = async (recipe: { id: number }, headers?: Headers) =>
  (await photosOn(`/recipes/${recipe.id}`, headers)).map(({ id }) => id);

test("photos are put in order with buttons, and the first is the main one", async () => {
  const { headers, recipe, photos } = await recipeWithPhotos(4);
  const [a, b, c, d] = photos;

  expect(await (await press(recipe, "Move later", a, headers)).text()).toContain("This is photo 2 now.");
  expect(await orderOf(recipe)).toEqual([b, a, c, d]);
  expect(await (await press(recipe, "Make main photo", d, headers)).text()).toContain("This is the main photo now.");
  expect(await orderOf(recipe)).toEqual([d, b, a, c]);
  await press(recipe, "Move earlier", c, headers);
  expect(await orderOf(recipe)).toEqual([d, b, c, a]);
  // From a page that was open while someone else moved it to the end already.
  await press(recipe, "Move later", a, headers);
  await press(recipe, "Move earlier", d, headers);
  expect(await orderOf(recipe)).toEqual([d, b, c, a]);
});

test("moving and removing at the same moment loses no photo", async () => {
  const { headers, recipe, photos } = await recipeWithPhotos(5);
  await Promise.all([
    ...photos.slice(1).map((id) => press(recipe, "Make main photo", id, headers)),
    ...photos.slice(1).map((id) => press(recipe, "Move later", id, headers)),
    press(recipe, "Remove photo", photos[0], headers),
    uploadTo(recipe, await jpeg(), headers),
  ]);
  const order = await orderOf(recipe);
  expect(order).toHaveLength(5);
  expect(order).toEqual(expect.arrayContaining(photos.slice(1)));
  expect(order).not.toContain(photos[0]);
});

test("a caption is shown as plain text, stands in for the picture, and can be changed or taken away", async () => {
  const { headers, recipe, photos } = await recipeWithPhotos(1);
  const attack = `<img src=x onerror="alert(1)">`;
  const read = async () => (await request(`/recipes/${recipe.id}`)).text();

  await press(recipe, "Save caption", photos[0], headers, { caption: "  مجدرة   تيتا " });
  expect(await photosOn(`/recipes/${recipe.id}`)).toEqual([{ id: photos[0], alt: "مجدرة تيتا" }]);
  expect(await read()).toMatch(/<figcaption dir="auto">مجدرة تيتا<\/figcaption>/);

  await press(recipe, "Save caption", photos[0], headers, { caption: attack });
  expect(await read()).not.toContain("<img src=x");

  const refused = await (await press(recipe, "Save caption", photos[0], headers, { caption: "c".repeat(201) })).text();
  expect(refused).toContain("Use at most 200 characters.");
  expect(refused).toContain(`value="${"c".repeat(201)}"`);

  await press(recipe, "Save caption", photos[0], headers, { caption: "   " });
  expect(await photosOn(`/recipes/${recipe.id}`)).toEqual([{ id: photos[0], alt: recipe.title }]);
  expect(await read()).not.toContain("<figcaption");
});

test("a removed photo is gone with its files, and the next one is the main photo", async () => {
  const { headers, recipe, photos } = await recipeWithPhotos(2);
  const name = await fileNameOf(photos[0]);
  expect(filesKept().filter((file) => file.startsWith(name))).toHaveLength(3);

  expect(await (await press(recipe, "Remove photo", photos[0], headers)).text()).toContain("The photo is removed.");

  expect(await orderOf(recipe)).toEqual([photos[1]]);
  expect((await openPhoto(photos[0], 960, headers)).status).toBe(404);
  expect(filesKept().filter((file) => file.startsWith(name))).toEqual([]);
  expect((await press(recipe, "Remove photo", photos[0], headers)).status).toBe(404);
});

const strangers = ["visitor", "member", "contributor", "admin with only a password"] as const;

test.each(strangers)("a %s who did not enter the recipe can change none of its photos", async (who) => {
  const { headers: author, recipe, photos } = await recipeWithPhotos(2);
  const headers = await headersOf(who);
  const before = await photosOn(`/recipes/${recipe.id}`);

  expect(await (await request(`/recipes/${recipe.id}`, { headers })).text()).not.toMatch(/Add photos|Change photos/);
  expect((await request(`/recipes/${recipe.id}/photos`, { headers })).status).toBe(404);
  // A visitor may have been signed out since the page opened, so they are told that instead.
  expect(await uploadTo(recipe, await jpeg(), headers)).toEqual(
    who === "visitor" ? { status: 401, problem: "signed-out" } : { status: 404, problem: undefined },
  );
  for (const button of ["Make main photo", "Move earlier", "Move later", "Save caption", "Remove photo"]) {
    const answer = await press(recipe, button, photos[1], author, { caption: "Not theirs" }, { Cookie: "", ...headers });
    if (who === "visitor") expect(await answer.text(), button).not.toMatch(/now\.|is saved|is removed/);
    else expect(answer.status, button).toBe(404);
  }
  expect(await photosOn(`/recipes/${recipe.id}`)).toEqual(before);
});

test("a contributor who became a member can no longer change the photos of what they entered", async () => {
  const { account, headers, recipe } = await recipeWithPhotos(1);
  await db.query("UPDATE accounts SET role = 'member' WHERE id = $1", [account.id]);
  expect((await request(`/recipes/${recipe.id}/photos`, { headers })).status).toBe(404);
  expect((await uploadTo(recipe, await jpeg(), headers)).status).toBe(404);
});

test("the admin can change the photos of any recipe", async () => {
  const { headers } = await adminWithSecondStep();
  const { recipe, photos } = await recipeWithPhotos(2);
  expect(await (await request(`/recipes/${recipe.id}`, { headers })).text()).toContain("Change photos");

  expect((await uploadTo(recipe, await jpeg(), headers)).status).toBe(200);
  await press(recipe, "Make main photo", photos[1], headers);
  await press(recipe, "Save caption", photos[1], headers, { caption: "By the admin" });
  await press(recipe, "Remove photo", photos[0], headers);

  expect(await photosOn(`/recipes/${recipe.id}`)).toEqual([
    { id: photos[1], alt: "By the admin" },
    { id: expect.any(Number), alt: recipe.title },
  ]);
});

test("a photo that does not exist, or is a person's, cannot be changed as a recipe's", async () => {
  const { headers, recipe } = await recipeWithPhotos(2);
  await upload(`/people/${recipe.person_id}/photo/upload`, await jpeg(), headers);
  const [ofPerson] = await photosOn(`/people/${recipe.person_id}`);
  for (const id of [999_999_999, 99_999_999_999, 0, ofPerson?.id]) {
    for (const button of ["Make main photo", "Save caption", "Remove photo"]) {
      expect((await press(recipe, button, id, headers, { caption: "x" })).status, `${button} ${id}`).toBe(404);
    }
  }
  expect((await press(recipe, "Move later", undefined, headers, { move: "sideways" })).status).toBe(404);
  expect((await uploadTo({ id: 999_999_999 }, await jpeg(), headers)).status).toBe(404);
});

test("a person has one photo: another takes its place, and it can be removed", async () => {
  const { account, headers } = await signInAs("contributor");
  const person = await createPerson();
  await createRecipe({ person_id: person.id, entered_by: account.id });
  const page = `/people/${person.id}`;
  expect(await (await request(page, { headers })).text()).toContain("Add a photo");

  expect((await upload(`${page}/photo/upload`, await phoneJpeg(), headers)).status).toBe(200);
  const [first] = await photosOn(page);
  const firstName = await fileNameOf(first?.id);
  await Promise.all([1, 2, 3].map(async () => upload(`${page}/photo/upload`, await jpeg(), headers)));

  const [second, ...others] = await photosOn(page);
  expect(others).toEqual([]);
  expect(second?.id).not.toBe(first?.id);
  expect(second?.alt).toBe(person.name);
  expect((await openPhoto(first?.id, 960, headers)).status).toBe(404);
  expect(filesKept().filter((file) => file.startsWith(firstName))).toEqual([]);

  const secondName = await fileNameOf(second?.id);
  expect(await (await submitForm(`${page}/photo`, "Remove photo", {}, { headers })).text()).toContain("The photo is removed.");
  expect(await photosOn(page)).toEqual([]);
  expect(filesKept().filter((file) => file.startsWith(secondName))).toEqual([]);
});

test.each(strangers)("a %s who entered none of their recipes cannot change a person's photo", async (who) => {
  const { headers: author, recipe } = await recipeWithPhotos(0);
  const page = `/people/${recipe.person_id}`;
  await upload(`${page}/photo/upload`, await jpeg(), author);
  const before = await photosOn(page);
  const headers = await headersOf(who);

  expect(await (await request(page, { headers })).text()).not.toMatch(/Add a photo|Change photo/);
  expect((await request(`${page}/photo`, { headers })).status).toBe(404);
  expect((await upload(`${page}/photo/upload`, await jpeg(), headers)).status).toBe(who === "visitor" ? 401 : 404);
  const answer = await submitForm(`${page}/photo`, "Remove photo", {}, { headers: author, changeHeaders: { Cookie: "", ...headers } });
  if (who === "visitor") expect(await answer.text()).toContain("You are signed out.");
  else expect(answer.status).toBe(404);
  expect(await photosOn(page)).toEqual(before);
});

test("the admin can give anyone a photo, also someone without recipes", async () => {
  const { headers } = await adminWithSecondStep();
  const person = await createPerson();
  expect((await upload(`/people/${person.id}/photo/upload`, await jpeg(), headers)).status).toBe(200);
  expect(await photosOn(`/people/${person.id}`, headers)).toHaveLength(1);
});

/** A person with a recipe from each of two contributors, who may both give them a photo. */
async function personWithTwoContributors() {
  const [one, other] = await Promise.all([signInAs("contributor"), signInAs("contributor")]);
  const person = await createPerson();
  for (const { account } of [one, other]) await createRecipe({ person_id: person.id, entered_by: account.id });
  const page = `/people/${person.id}`;
  return { one, other, person, page, send: async ({ headers }: { headers: Headers }) => upload(`${page}/photo/upload`, await jpeg(), headers) };
}
const taken = { status: 409, problem: "taken" };

test("a contributor cannot replace or remove a person's photo that someone else added, and the admin can", async () => {
  const { one, other, page, send } = await personWithTwoContributors();
  expect(await readPage(page, other.headers)).toContain("Add a photo");
  expect((await send(one)).status).toBe(200);
  const before = await photosOn(page);

  expect(await readPage(page, one.headers)).toContain("Change photo");
  expect(await readPage(page, other.headers)).not.toMatch(/Add a photo|Change photo/);
  expect((await request(`${page}/photo`, { headers: other.headers })).status).toBe(404);
  expect(await send(other)).toEqual(taken);
  const refused = await submitForm(`${page}/photo`, "Remove photo", {}, { headers: one.headers, changeHeaders: other.headers });
  expect(refused.headers.get("Location")).toBe(`${page}?problem=taken`);
  expect(alertIn(await readPage(`${page}?problem=taken`, other.headers))).toContain("Someone else added the photo");
  expect(await photosOn(page)).toEqual(before);

  const admin = await adminWithSecondStep();
  expect(await readPage(page, admin.headers)).toContain("Change photo");
  expect((await send(admin)).status).toBe(200);
  expect(await send(one)).toEqual(taken);
  await submitForm(`${page}/photo`, "Remove photo", {}, { headers: admin.headers });
  expect((await send(other)).status).toBe(200);
});

test("a photo from before the site kept who added it can be changed only by the admin", async () => {
  const { one, person, page, send } = await personWithTwoContributors();
  await insert("photos", { person_id: person.id, file_name: randomBytes(16).toString("hex"), width: 60, height: 80, bytes: 1 });

  expect(await readPage(page, one.headers)).not.toMatch(/Add a photo|Change photo/);
  expect(await send(one)).toEqual(taken);
  expect((await send(await adminWithSecondStep())).status).toBe(200);
});

test("of two contributors who add a person's photo at the same moment, the second does not replace the first", async () => {
  const { one, other, person, page, send } = await personWithTwoContributors();

  const answers = await inThisOrder({ people: person.id }, () => send(one), () => send(other));

  expect(answers).toEqual([{ status: 200, problem: undefined }, taken]);
  expect(await photosOn(page)).toHaveLength(1);
  expect(await readPage(page, one.headers)).toContain("Change photo");
});

test("someone who removes their photo while the admin replaces it does not remove the admin's", async () => {
  const { one, person, page, send } = await personWithTwoContributors();
  await send(one);
  const admin = await adminWithSecondStep();
  const removal = await openForm(`${page}/photo`, "Remove photo", { headers: one.headers });

  await inThisOrder<unknown>({ people: person.id }, () => send(admin), () => sendForm(removal));

  expect(await photosOn(page, admin.headers)).toHaveLength(1);
});
