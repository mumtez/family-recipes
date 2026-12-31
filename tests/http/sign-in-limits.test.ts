import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { expect, test } from "vitest";
import { createAccount, testPassword } from "../support/accounts.ts";
import { db, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { baseUrl } from "../support/http.ts";

// The test site trusts X-Real-IP, as if a proxy in front of it had set it.
const newAddress = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;
const newEmail = () => `${unique("nobody").replace(" ", "-")}@example.com`;

/** "in", "wrong" or "slowed": all that someone at the sign-in page can tell. */
async function trySignIn(email: string, password: string, headers: Record<string, string>, site = "") {
  const response = await submitForm(`${site}/sign-in`, "Sign in", { email, password }, { headers });
  if (response.status === 303) return "in";
  const html = await response.text();
  if (html.includes("That email and password do not match.")) return "wrong";
  if (html.includes("Too many tries. Wait 15 minutes, then try again.")) return "slowed";
  throw new Error(`Unexpected answer: ${response.status}`);
}

const from = (address: string) => ({ "X-Real-IP": address });

async function fail(times: number, email: string, headers: Record<string, string>, site?: string) {
  const results: string[] = [];
  for (let attempt = 0; attempt < times; attempt++) {
    results.push(await trySignIn(email, "a wrong passphrase", headers, site));
  }
  return results;
}

test("after five failures, that account is slowed from that address but not from others", async () => {
  const { email } = await createAccount("admin");
  const stranger = newAddress();

  expect(await fail(7, email, from(stranger))).toEqual([...Array(5).fill("wrong"), "slowed", "slowed"]);
  expect(await trySignIn(email, testPassword, from(stranger))).toBe("slowed");
  expect(await trySignIn(email, testPassword, from(newAddress()))).toBe("in");
});

test("an email without an account is slowed in the same way", async () => {
  expect(await fail(6, newEmail(), from(newAddress()))).toEqual([...Array(5).fill("wrong"), "slowed"]);
});

test("the wait ends by itself, and trying during it does not make it longer", async () => {
  const { email } = await createAccount();
  const address = from(newAddress());
  const move = (minutes: number) =>
    db.query(
      "UPDATE rate_limits SET ends_at = ends_at - make_interval(mins => $1) WHERE strpos(key, $2) > 0",
      [minutes, email],
    );

  await fail(6, email, address);
  await move(14);
  expect(await trySignIn(email, testPassword, address)).toBe("slowed");
  await move(1);
  expect(await trySignIn(email, testPassword, address)).toBe("in");
});

test("tries sent all at once are counted too", async () => {
  const { email } = await createAccount();
  const address = from(newAddress());

  const results = await Promise.all(Array.from({ length: 15 }, () => fail(1, email, address)));

  expect(results.flat().filter((result) => result === "wrong")).toHaveLength(5);
});

test("signing in correctly many times is never slowed", async () => {
  const { email } = await createAccount();
  const address = from(newAddress());

  for (let attempt = 0; attempt < 8; attempt++) {
    expect(await trySignIn(email, testPassword, address)).toBe("in");
  }
});

test("one address trying many emails is slowed for all of them", async () => {
  const address = newAddress();
  const { email } = await createAccount();

  for (let attempt = 0; attempt < 30; attempt++) {
    expect(await trySignIn(newEmail(), "a wrong passphrase", from(address))).toBe("wrong");
  }

  expect(await trySignIn(email, testPassword, from(address))).toBe("slowed");
  expect(await trySignIn(email, testPassword, from(newAddress()))).toBe("in");
});

test("one account tried from many addresses is slowed, and one stranger alone cannot cause that", async () => {
  const { email } = await createAccount("admin");
  await fail(25, email, from(newAddress()));
  expect(await trySignIn(email, testPassword, from(newAddress()))).toBe("in");

  // The stranger's first five count, so nine more addresses reach fifty.
  for (let address = 0; address < 9; address++) await fail(5, email, from(newAddress()));

  expect(await trySignIn(email, testPassword, from(newAddress()))).toBe("slowed");
});

test("addresses in one home's IPv6 network count as one", async () => {
  const { email } = await createAccount();
  const network = `2001:db8:${randomInt(65536).toString(16)}:${randomInt(65536).toString(16)}`;

  for (let host = 1; host <= 5; host++) await fail(1, email, from(`${network}::${host}`));

  expect(await trySignIn(email, testPassword, from(`${network}:a:b:c:d`))).toBe("slowed");
  expect(await trySignIn(email, testPassword, from("2001:db9::1"))).toBe("in");
});

test("a visitor cannot pass for someone else with other address headers", async () => {
  const { email } = await createAccount();
  const address = newAddress();
  const forge = () => ({
    // Proxies that add to the header put the real address last.
    "X-Real-IP": `${newAddress()}, ${address}`,
    "X-Forwarded-For": newAddress(),
    Forwarded: `for=${newAddress()}`,
  });

  for (let attempt = 0; attempt < 5; attempt++) await fail(1, email, forge());

  expect(await trySignIn(email, testPassword, forge())).toBe("slowed");
});

test("without the setting, no address header is believed", async () => {
  const site = await startSiteWithoutProxy();
  const { email } = await createAccount();
  // Tests reach this copy at another port than the address it was given.
  const host = { "X-Forwarded-Host": new URL(baseUrl).host };

  for (let attempt = 0; attempt < 5; attempt++) {
    expect(await fail(1, email, { ...host, ...from(newAddress()) }, site)).toEqual(["wrong"]);
  }

  expect(await trySignIn(email, testPassword, { ...host, ...from(newAddress()) }, site)).toBe("slowed");
  expect(await trySignIn((await createAccount()).email, testPassword, host, site)).toBe("in");
});

/** A second copy of the site on the same database. The test script removes it by its label. */
async function startSiteWithoutProxy(): Promise<string> {
  const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8" }).trim();
  const id = docker(
    ...["run", "-d", "--label", process.env.TEST_LABEL ?? "", "--network", process.env.TEST_NETWORK ?? ""],
    ...["-p", "127.0.0.1::3000"],
    ...["-e", `DATABASE_URL=${process.env.TEST_APP_DATABASE_URL}`],
    ...["-e", `APP_ORIGIN=${baseUrl}`],
    ...["-e", `SECRETS_KEY=${process.env.TEST_SECRETS_KEY}`],
    process.env.TEST_APP_IMAGE ?? "",
  );
  const site = `http://${docker("port", id, "3000").split("\n")[0]}`;
  for (let attempt = 0; attempt < 60; attempt++) {
    if ((await fetch(`${site}/health`).catch(() => undefined))?.ok) return site;
    await sleep(250);
  }
  throw new Error("The second site did not start");
}
