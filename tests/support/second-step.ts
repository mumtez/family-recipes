import { randomInt } from "node:crypto";
import { generate } from "otplib";
import { createAccount, sessionCookie, testPassword } from "./accounts.ts";
import { submitForm } from "./forms.ts";
import { request } from "./http.ts";

/** What an authenticator app shows for this secret, now or some 30-second steps away. */
export async function codeFor(secret: string, stepsAway = 0): Promise<string> {
  // Close to a change of step, a code could be one step older by the time it arrives.
  const left = 30_000 - (Date.now() % 30_000);
  if (left < 3_000) await new Promise((resolve) => setTimeout(resolve, left));
  return generate({ secret, epoch: Math.floor(Date.now() / 1000) + stepsAway * 30 });
}

/** The secret shown as text on the set-up page. */
export function secretIn(html: string): string {
  return (/<code>([A-Z2-7 ]+)<\/code>/.exec(html)?.[1] ?? "").replaceAll(" ", "");
}

/** The recovery codes shown on a page, if any. */
export function recoveryCodesIn(html: string): string[] {
  return [...html.matchAll(/<li><code>([^<]+)<\/code><\/li>/g)].map(([, code]) => code ?? "");
}

/** Asks for a secret, as the first half of setting up does, and returns it. */
export async function startSetUp(headers: Record<string, string>): Promise<string> {
  await submitForm("/second-step", "Start", {}, { headers });
  return secretIn(await (await request("/second-step", { headers })).text());
}

/** Sets up the second step on the site, using up the current code. */
export async function setUpSecondStep(headers: Record<string, string>) {
  const secret = await startSetUp(headers);
  const usedCode = await codeFor(secret);
  const response = await submitForm("/second-step", "Finish", { code: usedCode }, { headers });
  const recoveryCodes = recoveryCodesIn(await response.text());
  return { secret, usedCode, recoveryCodes, headers: { Cookie: sessionCookie(response) } };
}

export const newAddress = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;

/** An admin whose second step is on. Setting it up used up `usedCode`. A moment later the app may show another. */
export async function adminWithSecondStep() {
  const account = await createAccount("admin");
  const response = await submitForm("/sign-in", "Sign in", { email: account.email, password: testPassword });
  return { account, ...(await setUpSecondStep({ Cookie: sessionCookie(response) })) };
}

export const pendingCookie = (response: Response) =>
  response.headers.getSetCookie().find((line) => line.startsWith("__Host-sign-in="))?.split(";")[0] ?? "";

/** Gives the password, and returns what the browser then sends along. */
export async function givePassword(email: string, address = newAddress()) {
  const response = await submitForm(
    "/sign-in",
    "Sign in",
    { email, password: testPassword },
    { headers: { "X-Real-IP": address } },
  );
  return { response, headers: { Cookie: pendingCookie(response), "X-Real-IP": address } };
}

/** "in", "wrong", "slowed" or "start again": all that someone at the code page can tell. */
export async function answerTo(response: Response) {
  if (sessionCookie(response)) return "in";
  if (response.headers.get("Location") === "/sign-in") return "start again";
  const html = await response.text();
  if (html.includes("That code is not right.")) return "wrong";
  if (html.includes("Too many wrong codes.")) return "slowed";
  throw new Error(`Unexpected answer: ${response.status}`);
}

export const giveCode = (code: string, headers: Record<string, string>) =>
  submitForm("/sign-in/code", "Sign in", { code }, { headers });
export const giveRecoveryCode = (recoveryCode: string, headers: Record<string, string>) =>
  submitForm("/sign-in/code", "Use recovery code", { recoveryCode }, { headers });
