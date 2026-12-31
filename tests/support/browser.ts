import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import type { Role } from "#lib/permissions.ts";
import { createAccount, testPassword } from "./accounts.ts";
import { baseUrl } from "./http.ts";
import { adminWithSecondStep } from "./second-step.ts";

/** Collects script errors and anything the Content Security Policy blocks. Call before page.goto. */
export function watchForProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (message) => {
    // Next preloads the styles of the "not found" page everywhere, and Chrome says so after a few seconds.
    if (message.text().includes("was preloaded using link preload but not used")) return;
    if (["error", "warning"].includes(message.type())) problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  return problems;
}

export async function expectAccessible(page: Page) {
  // Next takes the title away for a moment while a form's answer changes the page.
  await expect(page).toHaveTitle(/./);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

/** Signs in a new account by filling in the sign-in page, and waits until it is in. */
export async function signInBrowser(page: Page, role: Role) {
  const account = await createAccount(role);
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(testPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(account.display_name)).toBeVisible();
  // The name can show a moment before the rest of the next page.
  await expect(page.getByRole("main")).toBeVisible();
  return account;
}

/** Opens the site as an admin who has given the second step, which has browser tests of its own. */
export async function becomeAdmin(page: Page) {
  const { account, headers } = await adminWithSecondStep();
  const [name = "", value = ""] = headers.Cookie.split("=");
  await page.context().addCookies([{ name, value, domain: new URL(baseUrl).hostname, path: "/", secure: true, httpOnly: true }]);
  return account;
}
