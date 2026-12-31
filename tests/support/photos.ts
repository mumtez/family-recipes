import { execFileSync } from "node:child_process";
import { request } from "./http.ts";
import { pageIn } from "./recipe-form.ts";

type Headers = Record<string, string>;

/** Sends one photo as the page's script does, and returns the status with the problem, if any. */
export async function upload(path: string, file: Buffer, headers: Headers = {}, name = "photo.jpg") {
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

export async function openPhoto(id: number | undefined, size: number | string = 960, headers: Headers = {}) {
  const response = await request(`/photos/${id}/${size}`, { headers });
  return { status: response.status, headers: response.headers, file: Buffer.from(await response.arrayBuffer()) };
}

/** The names of the files a site keeps, without the ending that says which size. */
export function filesKept(container = process.env.TEST_APP_CONTAINER ?? ""): string[] {
  const list = execFileSync("docker", ["exec", container, "ls", "/photos"], { encoding: "utf8" });
  return list.split("\n").filter((name) => name !== "");
}
