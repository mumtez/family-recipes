import { execFileSync } from "node:child_process";
import { signInAs } from "./accounts.ts";
import { createRecipe, db } from "./data.ts";
import { request } from "./http.ts";
import { jpeg } from "./pictures.ts";
import { pageIn } from "./recipe-form.ts";

type Headers = Record<string, string>;

/**
 * Sends one photo as the page's script does, and returns the status with the problem, if any.
 * The site takes only a few at a time from everyone together, so while it is busy this tries again.
 */
export async function upload(path: string, file: Buffer, headers: Headers = {}, name = "photo.jpg") {
  let answer = await uploadOnce(path, file, headers, name);
  for (let tries = 1; answer.problem === "busy" && tries < 50; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    answer = await uploadOnce(path, file, headers, name);
  }
  return answer;
}

async function uploadOnce(path: string, file: Buffer, headers: Headers, name: string) {
  const body = new FormData();
  body.append("photo", new Blob([new Uint8Array(file)]), name);
  const response = await request(path, { method: "POST", headers: { Accept: "application/json", ...headers }, body });
  const answer = response.status === 404 ? {} : ((await response.json()) as { problem?: string });
  return { status: response.status, problem: answer.problem };
}

export const uploadTo = (recipe: { id: number }, file: Buffer, headers?: Headers, name?: string) =>
  upload(`/recipes/${recipe.id}/photos/upload`, file, headers, name);

/** The photos on a page, in order: the number of each and what it says to someone who cannot see it. */
export async function photosOn(path: string, headers: Headers = {}) {
  const page = pageIn(await (await request(path, { headers })).text());
  return [...page.matchAll(/<img\b[^>]*>/g)].map(([tag]) => ({
    id: Number(/src="\/photos\/(\d+)\/960"/.exec(tag)?.[1]),
    alt: /\salt="([^"]*)"/.exec(tag)?.[1],
  }));
}

export async function openPhoto(id: number | string | undefined, size: number | string = 960, headers: Headers = {}) {
  const response = await request(`/photos/${id}/${size}`, { headers });
  return { status: response.status, headers: response.headers, file: Buffer.from(await response.arrayBuffer()) };
}

/** The names of the files a site keeps, without the ending that says which size. */
export function filesKept(container = process.env.TEST_APP_CONTAINER ?? ""): string[] {
  const list = execFileSync("docker", ["exec", container, "ls", "/photos"], { encoding: "utf8" });
  return list.split("\n").filter((name) => name !== "");
}

/** The name a photo's files are kept under. No page tells it, so this asks the database. */
export async function fileNameOf(photoId: number | undefined): Promise<string> {
  const { rows } = await db.query<{ file_name: string }>("SELECT file_name FROM photos WHERE id = $1", [photoId]);
  return rows[0]?.file_name ?? "no such photo";
}

/** A contributor, a recipe they entered and its photos, in order. */
export async function recipeWithPhotos(count: number, values: Parameters<typeof createRecipe>[0] = {}) {
  const { account, headers } = await signInAs("contributor");
  const recipe = await createRecipe({ ...values, entered_by: account.id });
  const file = await jpeg(60, 80);
  for (let sent = 0; sent < count; sent++) await uploadTo(recipe, file, headers);
  const photos = (await photosOn(`/recipes/${recipe.id}`, headers)).map(({ id }) => id);
  return { account, headers, recipe, photos };
}
