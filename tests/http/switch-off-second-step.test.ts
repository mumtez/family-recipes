import { expect, test } from "vitest";
import { createAccount, sessionCookie } from "../support/accounts.ts";
import { request } from "../support/http.ts";
import {
  adminWithSecondStep,
  answerTo,
  giveCode,
  givePassword,
  giveRecoveryCode,
  codeFor,
  setUpSecondStep,
} from "../support/second-step.ts";
import { runTool, type Step } from "../support/tools.ts";

const switchOff = (steps: Step[], args = "") => runTool(`node db/switch-off-second-step.ts ${args}`, steps);

test("the command switches the second step off and ends every session and half-finished sign-in", async () => {
  const { account, secret, recoveryCodes, headers } = await adminWithSecondStep();
  const other = await adminWithSecondStep();
  const { headers: waiting } = await givePassword(account.email);
  const { headers: alsoWaiting } = await givePassword(account.email);

  const { exitCode, screen } = await switchOff([["Email: ", ` ${account.email.toUpperCase()} `]]);

  expect(screen).toContain("The second step is off.");
  expect(exitCode).toBe(0);
  expect(await (await request("/recipes/1", { headers })).text()).not.toContain(account.display_name);
  expect((await request("/second-step", { headers })).status).toBe(404);
  for (const pending of [waiting, alsoWaiting]) {
    expect((await request("/sign-in/code", { headers: pending })).headers.get("Location")).toBe("/sign-in");
  }

  // The password now leads to setting it up again, with a new secret and new recovery codes.
  const { response } = await givePassword(account.email);
  expect(response.headers.get("Location")).toBe("/second-step");
  const again = await setUpSecondStep({ Cookie: sessionCookie(response) });
  expect(again.secret).not.toBe(secret);
  const next = await givePassword(account.email);
  expect(await answerTo(await giveRecoveryCode(recoveryCodes[0] ?? "", next.headers))).toBe("wrong");
  expect(await answerTo(await giveCode(await codeFor(again.secret, 1), next.headers))).toBe("in");

  expect(await (await request("/second-step", { headers: other.headers })).text()).toContain("The second step is on.");
});

test("the command says when there is nothing to switch off", async () => {
  for (const email of [(await createAccount("admin")).email, "nobody-with-this@example.com"]) {
    const { exitCode, screen } = await switchOff([["Email: ", email]]);
    expect(screen).toContain("No account with that email has a second step. Nothing was changed.");
    expect(exitCode).toBe(1);
  }
});
