import { execFileSync } from "node:child_process";
import sharp from "sharp";
import { beforeAll, beforeEach, expect, test } from "vitest";
import { signInAs } from "../support/accounts.ts";
import { createRecipe, db, putInTrash } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { secondSiteHost, startSecondSite } from "../support/second-site.ts";

// The limit counts every photo there is, so this site has photos of its own: tables in another
// schema, which it finds before the shared ones, and a folder that only it writes to.
const schema = "photo_storage_test";
let site = "";
let container = "";
let headers: Record<string, string> = {};
let account = { id: 0 };
let file: Buffer;

const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8" }).trim();
const files = () => docker("exec", container, "ls", "/own").split("\n").filter(Boolean);
const bytesKept = () =>
  Number(docker("exec", container, "sh", "-c", "cat /own/* 2>/dev/null | wc -c"));

beforeAll(async () => {
  await db.query(`CREATE SCHEMA ${schema}`);
  for (const table of ["photos", "meal_photos", "loose_photo_files"]) {
    await db.query(`CREATE TABLE ${schema}.${table} (LIKE public.${table} INCLUDING ALL)`);
  }
  await db.query(`
    CREATE TRIGGER photos_deleted AFTER DELETE ON ${schema}.photos
      FOR EACH ROW EXECUTE FUNCTION public.list_loose_photo_file();
    GRANT USAGE ON SCHEMA ${schema} TO recipes_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${schema} TO recipes_app`);
  site = await startSecondSite(schema, [
    ...["--tmpfs", "/own:uid=1000,mode=0700"],
    ...["-e", "PHOTOS_DIR=/own", "-e", "PHOTO_STORAGE_MB=1"],
  ]);
  const running = docker("ps", "--format", "{{.ID}} {{.Ports}}").split("\n");
  container = running.find((line) => line.includes(`:${new URL(site).port}->`))?.split(" ")[0] ?? "";
  const signedIn = await signInAs("contributor");
  account = signedIn.account;
  headers = { ...secondSiteHost, ...signedIn.headers };
  // About 280 KB in all its sizes, so three fit in 1 MB.
  file = await sharp({
    create: { width: 700, height: 700, channels: 3, background: "gray", noise: { type: "gaussian", mean: 128, sigma: 22 } },
  }).jpeg({ quality: 90 }).toBuffer();
}, 60_000);

beforeEach(async () => {
  await db.query(`DELETE FROM ${schema}.photos`);
  await db.query(`DELETE FROM ${schema}.meal_photos`);
  await db.query(`DELETE FROM ${schema}.loose_photo_files`);
  docker("exec", container, "sh", "-c", "rm -f /own/*");
});

const newRecipe = () => createRecipe({ entered_by: account.id });
async function send(recipe: { id: number }) {
  const body = new FormData();
  body.append("photo", new Blob([new Uint8Array(file)]), "photo.jpg");
  const answer = await request(`${site}/recipes/${recipe.id}/photos/upload`, {
    method: "POST",
    headers: { ...headers, Accept: "application/json" },
    body,
  });
  return ((await answer.json()) as { problem?: string }).problem ?? "added";
}
const photosOf = async (recipe: { id: number }) =>
  ((await (await request(`${site}/recipes/${recipe.id}`, { headers })).text()).match(/<img /g) ?? []).length;

test("photos that arrive together stop at the limit on all storage, and removing one makes room", async () => {
  const recipe = await newRecipe();

  const answers = await Promise.all(Array.from({ length: 6 }, () => send(recipe)));

  const added = answers.filter((answer) => answer === "added").length;
  expect(added).toBeGreaterThan(0);
  expect(answers.filter((answer) => answer === "no-room")).toHaveLength(6 - added);
  expect(bytesKept()).toBeLessThanOrEqual(1_000_000);
  expect(bytesKept()).toBeGreaterThan(600_000);
  expect(files()).toHaveLength(added * 3);
  expect(await photosOf(recipe)).toBe(added);

  await submitForm(`${site}/recipes/${recipe.id}/photos`, "Remove photo", {}, { headers });
  expect(await send(recipe)).toBe("added");
  expect(await send(recipe)).toBe("no-room");
});

test("photos of meals count too", async () => {
  await db.query(
    `INSERT INTO ${schema}.meal_photos (meal_id, file_name, width, height, bytes) VALUES (1, repeat('a', 32), 60, 80, 900000)`,
  );

  expect(await send(await newRecipe())).toBe("no-room");
});

test("photos in the trash still count", async () => {
  const [recipe, other] = [await newRecipe(), await newRecipe()];
  while ((await send(recipe)) === "added");
  const kept = files();

  await putInTrash(recipe, account);

  expect(await send(other)).toBe("no-room");
  expect(files()).toEqual(kept);
});

test("when the database fails, no file stays, and the next try works", async () => {
  const recipe = await newRecipe();
  await db.query(`
    CREATE FUNCTION ${schema}.fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'made-up failure'; END $$;
    CREATE TRIGGER fail BEFORE INSERT ON ${schema}.photos FOR EACH ROW EXECUTE FUNCTION ${schema}.fail()`);
  try {
    expect(await send(recipe)).toBe("failed");
    expect(files()).toEqual([]);
  } finally {
    await db.query(`DROP FUNCTION ${schema}.fail CASCADE`);
  }
  expect(await photosOf(recipe)).toBe(0);
  expect(await send(recipe)).toBe("added");
});

test("when the files cannot be written, no photo stays, and the next try works", async () => {
  const recipe = await newRecipe();
  docker("exec", container, "chmod", "500", "/own");
  try {
    expect(await send(recipe)).toBe("failed");
  } finally {
    docker("exec", container, "chmod", "700", "/own");
  }
  expect(await photosOf(recipe)).toBe(0);
  expect(files()).toEqual([]);
  expect(await send(recipe)).toBe("added");
});

test("what a crash left behind is removed later, but not a photo that is still being saved", async () => {
  const [left, saving] = ["a".repeat(32), "b".repeat(32)];
  for (const name of [left, saving]) docker("exec", container, "touch", `/own/${name}-480.webp`);
  await db.query(
    `INSERT INTO ${schema}.loose_photo_files VALUES ($1, 10, now() - interval '1 second'), ($2, 10, now() + interval '1 hour')`,
    [left, saving],
  );

  expect(await send(await newRecipe())).toBe("added");

  expect(files()).not.toContain(`${left}-480.webp`);
  expect(files()).toContain(`${saving}-480.webp`);
});

test("the site does not start when it cannot write to the photo folder", async () => {
  const refused = (folder: string) => {
    try {
      docker("run", "--rm", "--label", process.env.TEST_LABEL ?? "", "-e", `PHOTOS_DIR=${folder}`, process.env.TEST_APP_IMAGE ?? "");
      return "it started";
    } catch (error) {
      return String((error as { stderr: unknown }).stderr);
    }
  };
  for (const folder of ["/root", "/not-there", "photos", ""]) expect(refused(folder), folder).toMatch(/unusable settings:.*PHOTOS_DIR/);
});
