import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { createAccount, sessionCookie, signInAs, testPassword } from "../support/accounts.ts";
import { db } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { adminWithSecondStep, codeFor, givePassword, recoveryCodesIn, setUpSecondStep, startSetUp } from "../support/second-step.ts";

const open = async (headers: Record<string, string>) => (await request("/second-step", { headers })).text();

/** An admin who has given only a password. */
async function newAdmin() {
  const account = await createAccount("admin");
  const response = await submitForm("/sign-in", "Sign in", { email: account.email, password: testPassword });
  return { account, response, headers: { Cookie: sessionCookie(response) } };
}

test("an admin without a second step is sent to set it up, scans a code and finishes with a correct one", async () => {
  const { account, response, headers } = await newAdmin();
  expect(response.headers.get("Location")).toBe("/second-step");

  const secret = await startSetUp(headers);
  expect(secret).toMatch(/^[A-Z2-7]{32}$/);
  expect(await open(headers)).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Code to scan"/);

  const wrong = await submitForm("/second-step", "Finish", { code: await codeFor(secret, 10) }, { headers });
  const wrongHtml = await wrong.text();
  expect(wrongHtml).toContain("That code is not right.");
  expect(wrongHtml).toContain("Code to scan");
  expect(recoveryCodesIn(wrongHtml)).toEqual([]);

  const right = await submitForm("/second-step", "Finish", { code: await codeFor(secret) }, { headers });
  expect(recoveryCodesIn(await right.text())).toHaveLength(10);
  const after = await open({ Cookie: sessionCookie(right) });
  expect(after).toContain("The second step is on.");
  expect(after).not.toContain(account.email);
});

test("the recovery codes and the secret are not shown again", async () => {
  const { headers: before } = await newAdmin();
  const { secret, recoveryCodes, headers } = await setUpSecondStep(before);
  expect(new Set(recoveryCodes).size).toBe(10);
  for (const code of recoveryCodes) expect(code).toMatch(/^([0-9a-hjkmnp-tv-z]{4}-){3}[0-9a-hjkmnp-tv-z]{4}$/);

  const html = await open(headers);

  expect(recoveryCodesIn(html)).toEqual([]);
  expect(html).not.toContain(recoveryCodes[0]);
  expect(html.replaceAll(" ", "")).not.toContain(secret);
});

test("finishing signs out every browser that gave only a password", async () => {
  const { account, headers } = await newAdmin();
  const other = await submitForm("/sign-in", "Sign in", { email: account.email, password: testPassword });

  await setUpSecondStep(headers);

  for (const old of [headers, { Cookie: sessionCookie(other) }]) {
    expect(await (await request("/recipes/1", { headers: old })).text()).not.toContain(account.display_name);
  }
});

test("each browser that starts setting up gets its own secret", async () => {
  const { account, headers } = await newAdmin();
  const other = await submitForm("/sign-in", "Sign in", { email: account.email, password: testPassword });

  const [first, second] = [await startSetUp(headers), await startSetUp({ Cookie: sessionCookie(other) })];

  expect(second).not.toBe(first);
  expect(await startSetUp(headers).catch(() => first)).toBe(first);
});

test("the page and its forms do not exist for anyone but an admin", async () => {
  const { headers: adminHeaders } = await newAdmin();
  const { headers: started } = await newAdmin();
  const secret = await startSetUp(started);

  // Someone who gave an admin's password and still owes the code is no more than a visitor.
  const { headers: pending } = await givePassword((await adminWithSecondStep()).account.email);
  const { headers: member } = await signInAs("member");
  const { headers: contributor } = await signInAs("contributor");

  for (const headers of [{}, pending, member, contributor]) {
    expect((await request("/second-step", { headers })).status).toBe(404);
    // The forms of an admin's page, sent as someone else.
    for (const [button, page, fields] of [
      ["Start", adminHeaders, {}],
      ["Finish", started, { code: await codeFor(secret) }],
    ] as const) {
      const response = await submitForm("/second-step", button, fields, {
        headers: page,
        changeHeaders: { Cookie: "", ...headers },
      });
      expect(response.status).toBe(404);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
  }
});

/** Sends the form that only an admin who proved the second step can use, as someone else. */
async function askForNewCodes(proved: Record<string, string>, code: string, headers: Record<string, string>) {
  const response = await submitForm("/second-step", "Make new codes", { code }, { headers: proved, changeHeaders: headers });
  return recoveryCodesIn(await response.text());
}

test("someone made an admin while signed in has no powers until the second step is set up", async () => {
  const { account, headers } = await signInAs("contributor");
  const { secret, headers: proved } = await adminWithSecondStep();
  await db.query("UPDATE accounts SET role = 'admin' WHERE id = $1", [account.id]);

  const html = await open(headers);
  expect(html).toContain("stays closed");
  expect(html).not.toContain("Make new codes");
  expect(await askForNewCodes(proved, await codeFor(secret, 1), headers)).toEqual([]);

  const { headers: after } = await setUpSecondStep(headers);
  expect(await open(after)).toContain("The second step is on.");
});

test("a session that gave only a password gains nothing when the second step is on", async () => {
  const { account, secret, headers: proved } = await adminWithSecondStep();
  const { headers } = await signInAs("admin");
  // As if this sign-in had finished just after the second step was switched on elsewhere.
  await db.query("UPDATE sessions SET account_id = $1 WHERE token_hash = $2", [
    account.id,
    createHash("sha256").update(headers.Cookie.split("=")[1] ?? "").digest("hex"),
  ]);
  expect(await open(headers)).toContain(account.display_name);

  expect(await askForNewCodes(proved, await codeFor(secret, 1), headers)).toEqual([]);
  const own = await startSetUp(headers);
  const response = await submitForm("/second-step", "Finish", { code: await codeFor(own) }, { headers });

  const html = await response.text();
  expect(html).toContain("The second step is on already.");
  expect(recoveryCodesIn(html)).toEqual([]);
  expect(sessionCookie(response)).toBe("");
  expect(await open(proved)).toContain("10 recovery codes are");
});
