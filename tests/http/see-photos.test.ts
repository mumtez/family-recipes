import { expect, test } from "vitest";
import { headersOf, signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, db, insert, putInTrash } from "../support/data.ts";
import { request } from "../support/http.ts";
import { fileNameOf, filesKept, openPhoto, photosOn, recipeWithPhotos, upload } from "../support/photos.ts";
import { jpeg } from "../support/pictures.ts";
import { adminWithSecondStep } from "../support/second-step.ts";
import { startSecondSite } from "../support/second-site.ts";
import { submitForm } from "../support/forms.ts";

test("a published recipe's photo is for everyone, and kept for a while only by the browser that asked", async () => {
  const { photos } = await recipeWithPhotos(1);

  const { status, headers } = await openPhoto(photos[0]);
  expect(status).toBe(200);
  expect(headers.get("Cache-Control")).toBe("private, max-age=600");

  const again = await openPhoto(photos[0], 960, { "If-None-Match": headers.get("ETag") ?? "" });
  expect([again.status, again.file.length]).toEqual([304, 0]);
});

test("a draft's photo is for the family, and no browser keeps it", async () => {
  const { photos, headers: author } = await recipeWithPhotos(1, { status: "draft" });
  const { headers: sent } = await openPhoto(photos[0], 960, author);
  const readers = { author, member: (await signInAs("member")).headers, admin: (await adminWithSecondStep()).headers };

  for (const [who, headers] of Object.entries(readers)) {
    const photo = await openPhoto(photos[0], 480, headers);
    expect(photo.status, who).toBe(200);
    expect(photo.headers.get("Cache-Control"), who).toBe("private, no-store");
  }
  for (const who of ["visitor", "admin with only a password"] as const) {
    // Knowing what a browser that saw it knows does not help either.
    const photo = await openPhoto(photos[0], 960, { ...(await headersOf(who)), "If-None-Match": sent.get("ETag") ?? "" });
    expect(photo.status, who).toBe(404);
    expect(photo.file.length, who).toBe(0);
    expect(photo.headers.get("Cache-Control"), who).toBe("private, no-store");
    expect(photo.headers.get("ETag"), who).toBeNull();
  }
});

test("a draft's photo opens for visitors once the recipe is published", async () => {
  const { photos, recipe } = await recipeWithPhotos(1, { status: "draft" });
  expect((await openPhoto(photos[0])).status).toBe(404);
  await db.query("UPDATE recipes SET status = 'published' WHERE id = $1", [recipe.id]);
  expect((await openPhoto(photos[0])).status).toBe(200);
});

test("no other address leads to a photo or to anything else that is kept", async () => {
  const { photos } = await recipeWithPhotos(1);
  const name = await fileNameOf(photos[0]);
  for (const [id, size] of [
    [photos[0], 100],
    [photos[0], "960.webp"],
    [photos[0], "..%2F960"],
    [999_999_999, 960],
    [99_999_999_999, 960],
    [`${photos[0]}%00`, 960],
    [`0${photos[0]}`, 960],
    [name, 960],
    [`..%2F..%2Fphotos%2F${name}`, 960],
  ] as const) {
    expect((await openPhoto(id as number, size)).status, `${id}/${size}`).toBe(404);
  }
});

test("a photo whose file is missing is not found, and its recipe still opens", async () => {
  const recipe = await createRecipe();
  const { id } = await insert("photos", {
    recipe_id: recipe.id, position: 1, file_name: recipe.id.toString(16).padStart(32, "0"), width: 3, height: 4, bytes: 5,
  });
  expect((await openPhoto(id)).status).toBe(404);
  expect(await photosOn(`/recipes/${recipe.id}`)).toHaveLength(1);
});

test("a deleted recipe's photos open for nobody, and come back as they were when it is restored", async () => {
  const { account, headers, recipe, photos } = await recipeWithPhotos(3);
  const admin = await adminWithSecondStep();
  await submitForm(`/recipes/${recipe.id}/photos`, "Save caption", { photoId: String(photos[2]), caption: "In the garden" }, { headers });
  await submitForm(`/recipes/${recipe.id}/photos`, "Make main photo", { photoId: String(photos[2]) }, { headers });
  const before = await photosOn(`/recipes/${recipe.id}`);
  expect(before).toEqual([
    { id: photos[2], alt: "In the garden" },
    { id: photos[0], alt: recipe.title },
    { id: photos[1], alt: recipe.title },
  ]);

  await putInTrash(recipe, account);
  for (const reader of [{}, headers, admin.headers, (await signInAs("member")).headers]) {
    expect((await openPhoto(photos[0], 960, reader)).status).toBe(404);
  }

  // This removes another recipe's photo and whatever else is left over, but not what can come back.
  const other = await recipeWithPhotos(1);
  const gone = await fileNameOf(other.photos[0]);
  await submitForm(`/recipes/${other.recipe.id}/photos`, "Remove photo", {}, { headers: other.headers });
  expect(filesKept().filter((name) => name.startsWith(gone))).toEqual([]);

  await submitForm("/admin/trash", "Restore", { recipeId: String(recipe.id) }, { headers: admin.headers });
  expect(await photosOn(`/recipes/${recipe.id}`)).toEqual(before);
  for (const { id } of before) for (const size of [480, 960, 1920]) expect((await openPhoto(id, size)).status).toBe(200);
});

test("after 30 days in the trash the files are gone too", async () => {
  const old = await recipeWithPhotos(2);
  const almost = await recipeWithPhotos(1);
  const files = await Promise.all([...old.photos, ...almost.photos].map(fileNameOf));
  const kept = () => files.map((name) => filesKept().filter((file) => file.startsWith(name)).length);
  expect(kept()).toEqual([3, 3, 3]);
  await putInTrash(old.recipe, old.account, 30);
  await putInTrash(almost.recipe, almost.account, 29);

  // The site checks as it starts, and then daily.
  await startSecondSite();

  await expect.poll(kept, { timeout: 10_000 }).toEqual([0, 0, 3]);
});

test("a person's photo is hidden from visitors while the person is", async () => {
  const person = await createPerson();
  const { account, headers } = await signInAs("contributor");
  const recipe = await createRecipe({ person_id: person.id, entered_by: account.id, status: "draft" });
  expect((await upload(`/people/${person.id}/photo/upload`, await jpeg(), headers)).status).toBe(200);
  const [photo] = await photosOn(`/people/${person.id}`, headers);
  expect(photo?.alt).toBe(person.name);
  const statusFor = async (reader = {}) => (await openPhoto(photo?.id, 960, reader)).status;

  expect(await statusFor()).toBe(404);
  expect(await statusFor(await headersOf("admin with only a password"))).toBe(404);
  expect(await statusFor((await signInAs("member")).headers)).toBe(200);
  await db.query("UPDATE recipes SET status = 'published' WHERE id = $1", [recipe.id]);
  expect(await statusFor()).toBe(200);
  await putInTrash(recipe, account);
  expect(await statusFor()).toBe(404);
});

test("the first photo is near the top of the recipe, and the others after the method", async () => {
  const { recipe, photos } = await recipeWithPhotos(3);
  expect(photos).toHaveLength(3);
  const html = await (await request(`/recipes/${recipe.id}`)).text();
  const places = [`/photos/${photos[0]}/960`, ">Ingredients<", ">More photos<", `/photos/${photos[1]}/960`, `/photos/${photos[2]}/960`, ">Comments<"].map((text) => html.indexOf(text));
  expect(places).not.toContain(-1);
  expect(places).toEqual(places.toSorted((one, other) => one - other));
});

