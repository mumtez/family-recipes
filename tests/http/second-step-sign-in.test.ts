import { expect, test } from "vitest";
import { createAccount, sessionCookie } from "../support/accounts.ts";
import { db } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import {
  adminWithSecondStep,
  answerTo,
  codeFor,
  giveCode,
  givePassword,
  giveRecoveryCode,
  newAddress,
  recoveryCodesIn,
} from "../support/second-step.ts";

/** Lets a test use the same half minute's codes again. */
const forgetUsedCodes = (accountId: number) =>
  db.query("UPDATE second_steps SET last_time_step = 0 WHERE account_id = $1", [accountId]);

test("the password alone gives no access, and a code from the app then signs in", async () => {
  const { account, secret } = await adminWithSecondStep();

  const { response, headers } = await givePassword(account.email);

  expect(response.headers.get("Location")).toBe("/sign-in/code");
  expect(sessionCookie(response)).toBe("");
  const [cookie = ""] = response.headers.getSetCookie();
  expect(cookie).toMatch(/^__Host-sign-in=[\w-]{43};/);
  for (const part of [/; HttpOnly/i, /; Secure/i, /; SameSite=lax/i, /; Max-Age=600/i]) expect(cookie).toMatch(part);
  const asSession = { Cookie: headers.Cookie.replace("sign-in", "session") };
  for (const attempt of [headers, asSession]) {
    expect(await (await request("/recipes/1", { headers: attempt })).text()).not.toContain(account.display_name);
    expect((await request("/second-step", { headers: attempt })).status).toBe(404);
  }

  const signedIn = await giveCode(await codeFor(secret, 1), headers);

  expect(signedIn.status).toBe(303);
  expect(signedIn.headers.get("Location")).toBe("/");
  const session = { Cookie: sessionCookie(signedIn) };
  expect(await (await request("/recipes/1", { headers: session })).text()).toContain(account.display_name);
  expect(await (await request("/second-step", { headers: session })).text()).toContain("The second step is on.");
});

test("a code cannot be used twice, not even the one that finished setting up", async () => {
  const { account, secret } = await adminWithSecondStep();
  const code = await codeFor(secret, 1);

  expect(await answerTo(await giveCode(await codeFor(secret), (await givePassword(account.email)).headers))).toBe("wrong");
  expect(await answerTo(await giveCode(code, (await givePassword(account.email)).headers))).toBe("in");
  expect(await answerTo(await giveCode(code, (await givePassword(account.email)).headers))).toBe("wrong");
});

test("of several requests at once with the same code, one gets in", async () => {
  const { account, secret, recoveryCodes } = await adminWithSecondStep();
  const browsers = await Promise.all(Array.from({ length: 8 }, () => givePassword(account.email)));
  const code = await codeFor(secret, 1);

  const answers = await Promise.all(browsers.map(async ({ headers }) => answerTo(await giveCode(code, headers))));
  expect(answers.filter((answer) => answer === "in")).toHaveLength(1);

  const more = await Promise.all(Array.from({ length: 8 }, () => givePassword(account.email)));
  const recovered = await Promise.all(
    more.map(async ({ headers }) => answerTo(await giveRecoveryCode(recoveryCodes[0] ?? "", headers))),
  );
  expect(recovered.filter((answer) => answer === "in")).toHaveLength(1);
});

test("one password check signs in at most one browser", async () => {
  const { account, recoveryCodes } = await adminWithSecondStep();
  const { headers } = await givePassword(account.email);

  const answers = await Promise.all(
    recoveryCodes.slice(0, 5).map(async (code) => answerTo(await giveRecoveryCode(code, headers))),
  );

  expect(answers.filter((answer) => answer === "in")).toHaveLength(1);
  expect((await request("/sign-in/code", { headers })).headers.get("Location")).toBe("/sign-in");
});

test("a recovery code signs in once, however it is typed", async () => {
  const { account, recoveryCodes } = await adminWithSecondStep();
  const [first = "", second = ""] = recoveryCodes;
  const sloppy = ` ${first.toUpperCase().replaceAll("-", " ").replaceAll("0", "O").replaceAll("1", "l")} `;

  expect(await answerTo(await giveRecoveryCode(sloppy, (await givePassword(account.email)).headers))).toBe("in");
  expect(await answerTo(await giveRecoveryCode(first, (await givePassword(account.email)).headers))).toBe("wrong");
  expect(await answerTo(await giveRecoveryCode(second, (await givePassword(account.email)).headers))).toBe("in");
  expect(await answerTo(await giveRecoveryCode(first, (await givePassword(account.email)).headers))).toBe("wrong");
});

test("anything that is not a code is wrong", async () => {
  const { account } = await adminWithSecondStep();
  const { headers } = await givePassword(account.email);

  for (const code of ["", "12345", "1234567", "abcdef", "١٢٣٤٥٦"]) {
    expect(await answerTo(await giveCode(code, headers)), code).toBe("wrong");
  }
  for (const code of ["", "0000-0000-0000-0000", "x".repeat(5000)]) {
    expect(await answerTo(await giveRecoveryCode(code, headers)), code).toBe("wrong");
  }
});

test("wrong codes are limited from one address, also all at once, but the admin gets in from another", async () => {
  const { account, secret } = await adminWithSecondStep();
  const { headers } = await givePassword(account.email);
  const wrong = await codeFor(secret, 50);

  const answers = await Promise.all(Array.from({ length: 12 }, async () => answerTo(await giveCode(wrong, headers))));

  expect(answers.filter((answer) => answer === "wrong")).toHaveLength(5);
  expect(answers.filter((answer) => answer === "slowed")).toHaveLength(7);
  expect(await answerTo(await giveCode(await codeFor(secret, 1), headers))).toBe("slowed");
  expect(await answerTo(await giveCode(await codeFor(secret, 1), (await givePassword(account.email)).headers))).toBe("in");
});

test("wrong codes from many addresses are limited for the account, which recovery codes still open", async () => {
  const { account, secret, recoveryCodes } = await adminWithSecondStep();
  const wrong = await codeFor(secret, 50);
  for (let address = 0; address < 4; address++) {
    const { headers } = await givePassword(account.email);
    for (let attempt = 0; attempt < 5; attempt++) expect(await answerTo(await giveCode(wrong, headers))).toBe("wrong");
  }
  const { headers } = await givePassword(account.email);
  const move = (hours: number) =>
    db.query("UPDATE rate_limits SET ends_at = ends_at - make_interval(hours => $1) WHERE key LIKE $2", [
      hours,
      `code for account ${account.id}%`,
    ]);

  expect(await answerTo(await giveCode(await codeFor(secret, 1), headers))).toBe("slowed");
  expect(await answerTo(await giveRecoveryCode(recoveryCodes[0] ?? "", headers))).toBe("in");

  await move(23);
  const later = (await givePassword(account.email)).headers;
  expect(await answerTo(await giveCode(await codeFor(secret, 1), later))).toBe("slowed");
  await move(1);
  expect(await answerTo(await giveCode(await codeFor(secret, 1), later))).toBe("in");
});

test("wrong recovery codes are limited from one address", async () => {
  const { account, recoveryCodes } = await adminWithSecondStep();
  const { headers } = await givePassword(account.email);
  for (let attempt = 0; attempt < 10; attempt++) {
    expect(await answerTo(await giveRecoveryCode("0000-0000-0000-0000", headers))).toBe("wrong");
  }

  expect(await answerTo(await giveRecoveryCode(recoveryCodes[0] ?? "", headers))).toBe("slowed");
  const elsewhere = (await givePassword(account.email)).headers;
  expect(await answerTo(await giveRecoveryCode(recoveryCodes[0] ?? "", elsewhere))).toBe("in");
});

test("the code must follow within ten minutes of the password", async () => {
  const { account, secret } = await adminWithSecondStep();
  const { headers } = await givePassword(account.email);
  const move = (minutes: number) =>
    db.query(
      "UPDATE pending_sign_ins SET expires_at = expires_at - make_interval(mins => $1) WHERE account_id = $2",
      [minutes, account.id],
    );

  await move(9);
  expect((await request("/sign-in/code", { headers })).status).toBe(200);
  const { headers: other } = await givePassword((await adminWithSecondStep()).account.email);
  await move(1);

  expect((await request("/sign-in/code", { headers })).headers.get("Location")).toBe("/sign-in");
  // A code page left open, sent after the time is up.
  const late = await submitForm("/sign-in/code", "Sign in", { code: await codeFor(secret, 1) }, {
    headers: other,
    changeHeaders: headers,
  });
  expect(await answerTo(late)).toBe("start again");
});

test("without a password first there is no code page", async () => {
  for (const cookie of ["", "__Host-sign-in=made-up"]) {
    expect((await request("/sign-in/code", { headers: { Cookie: cookie } })).headers.get("Location")).toBe("/sign-in");
  }
});

test("members and contributors are never asked for a code", async () => {
  for (const role of ["member", "contributor"] as const) {
    const { response } = await givePassword((await createAccount(role)).email);
    expect(response.headers.get("Location")).toBe("/");
    expect(sessionCookie(response)).not.toBe("");
  }
});

test("new recovery codes need a current code and cancel the old ones", async () => {
  const { account, secret, recoveryCodes, headers } = await adminWithSecondStep();
  const renew = async (code: string) =>
    recoveryCodesIn(await (await submitForm("/second-step", "Make new codes", { code }, { headers })).text());

  expect(await renew(await codeFor(secret))).toEqual([]);
  expect(await renew(recoveryCodes[0] ?? "")).toEqual([]);
  const renewed = await renew(await codeFor(secret, 1));

  expect(renewed).toHaveLength(10);
  expect(renewed.filter((code) => recoveryCodes.includes(code))).toEqual([]);
  expect(await answerTo(await giveRecoveryCode(recoveryCodes[0] ?? "", (await givePassword(account.email)).headers))).toBe("wrong");
  expect(await answerTo(await giveRecoveryCode(renewed[0] ?? "", (await givePassword(account.email)).headers))).toBe("in");
  expect(await (await request("/second-step", { headers })).text()).toContain("9 recovery codes are");
});

test("wrong codes for new recovery codes are limited too", async () => {
  const { account, secret, headers } = await adminWithSecondStep();
  const from = { ...headers, "X-Real-IP": newAddress() };
  const wrong = await codeFor(secret, 50);
  const renew = async (code: string) =>
    (await submitForm("/second-step", "Make new codes", { code }, { headers: from })).text();
  for (let attempt = 0; attempt < 5; attempt++) expect(await renew(wrong)).toContain("That code is not right.");

  await forgetUsedCodes(account.id);

  expect(await renew(await codeFor(secret))).toContain("Too many wrong codes.");
});

test("nothing in the database can be used as it is", async () => {
  const { account, secret, recoveryCodes } = await adminWithSecondStep();
  const { headers } = await givePassword(account.email);

  // Nothing on the site can show how these are stored, so this one looks.
  const { rows: steps } = await db.query("SELECT * FROM second_steps WHERE account_id = $1", [account.id]);
  const { rows: pending } = await db.query("SELECT * FROM pending_sign_ins WHERE account_id = $1", [account.id]);

  const stored = JSON.stringify([steps, pending]);
  expect(steps[0].recovery_code_hashes).toHaveLength(10);
  expect(pending).toHaveLength(1);
  for (const value of [secret, headers.Cookie.split("=")[1] ?? "none", ...recoveryCodes]) {
    expect(stored).not.toContain(value);
    expect(stored).not.toContain(value.replaceAll("-", ""));
  }
});
