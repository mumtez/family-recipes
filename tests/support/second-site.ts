import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { baseUrl } from "./http.ts";
import { lockedLikeCompose } from "./locked.ts";

const containers = new Map<string, string>();
/** The container that `startSecondSite` started for a site. */
export const containerAt = (site: string) => containers.get(site) ?? "";

/** Send this with every request to a second site: it is at another port than the address it was given. */
export const secondSiteHost = { "X-Forwarded-Host": new URL(baseUrl).host };

/**
 * A second copy of the site, with no proxy in front of it. The test script removes it by its label.
 * It uses the same database and photos, looking for tables first in `schema` if one is given.
 * `options` go to `docker run`, such as another folder for photos or another setting.
 */
export async function startSecondSite(schema?: string, options: string[] = []): Promise<string> {
  const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8" }).trim();
  const search = schema ? `?options=${encodeURIComponent(`-c search_path=${schema},public`)}` : "";
  const id = docker(
    ...["run", "-d", "--label", process.env.TEST_LABEL ?? "", "--network", process.env.TEST_NETWORK ?? ""],
    ...["-p", "127.0.0.1::3000", ...lockedLikeCompose],
    ...["-e", `DATABASE_URL=${process.env.TEST_APP_DATABASE_URL}${search}`],
    ...["-e", `APP_ORIGIN=${baseUrl}`],
    ...["-e", `SECRETS_KEY=${process.env.TEST_SECRETS_KEY}`],
    ...["-v", `${process.env.TEST_PHOTOS_VOLUME}:/photos`],
    ...options,
    process.env.TEST_APP_IMAGE ?? "",
  );
  const site = `http://${docker("port", id, "3000").split("\n")[0]}`;
  containers.set(site, id);
  for (let attempt = 0; attempt < 60; attempt++) {
    if ((await fetch(`${site}/health`).catch(() => undefined))?.ok) return site;
    await sleep(250);
  }
  throw new Error("The second site did not start");
}
