import { expect, test, type Page } from "@playwright/test";
import { testPassword } from "../support/accounts.ts";
import { expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { db } from "../support/data.ts";
import { codeFor } from "../support/second-step.ts";

async function look(page: Page, name: string) {
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test("the admin sets up the second step, then signs in with a code or a recovery code", async ({ page }) => {
  const problems = watchForProblems(page);
  const account = await signInBrowser(page, "admin");
  await expect(page.getByRole("heading", { name: "Sign-in security" })).toBeVisible();
  await look(page, "1-start");

  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("img", { name: "Code to scan" })).toBeVisible();
  await look(page, "2-scan");
  const secret = (await page.locator("code").innerText()).replaceAll(" ", "");
  await page.getByLabel("6-digit code").fill("12");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "That code is not right." })).toBeVisible();
  await page.getByLabel("6-digit code").fill(await codeFor(secret));
  await page.keyboard.press("Enter");

  await expect(page.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(10);
  const recoveryCode = await page.getByRole("listitem").first().innerText();
  await look(page, "3-recovery-codes");
  await page.getByRole("link", { name: "I have saved them" }).click();

  // Once it is set up, the bar no longer asks for it. The accounts page leads to it.
  const top = page.getByRole("banner");
  await top.getByRole("link", { name: "Accounts" }).click();
  await expect(page.getByRole("heading", { name: "Accounts", exact: true })).toBeVisible();
  await expect(top.getByRole("link", { name: "Finish sign-in setup" })).toHaveCount(0);
  const security = page.getByRole("main").getByRole("link", { name: "Sign-in security" });
  expect((await security.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await security.click();
  await expect(page.getByText("The second step is on.")).toBeVisible();
  await look(page, "3-set-up");
  await page.getByRole("button", { name: "Sign out" }).click();

  const givePassword = async () => {
    await page.getByRole("link", { name: "Sign in" }).click();
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password").fill(testPassword);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "One more step" })).toBeVisible();
  };
  await givePassword();
  await look(page, "4-code");
  await page.getByLabel("6-digit code").fill(await codeFor(secret, 1));
  await page.keyboard.press("Enter");
  await expect(page.getByText(account.display_name)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();

  await givePassword();
  await page.getByText("I do not have my phone").click();
  await page.getByLabel("Recovery code").fill("not a recovery code");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "That code is not right." })).toBeVisible();
  await look(page, "5-recovery-code");
  await page.getByLabel("Recovery code").fill(recoveryCode);
  await page.keyboard.press("Enter");
  await expect(page.getByText(account.display_name)).toBeVisible();
  expect(problems).toEqual([]);
});

test("an admin who has not set up the second step is asked to at the top, even with a long name", async ({ page }) => {
  const account = await signInBrowser(page, "admin");
  await db.query("UPDATE accounts SET display_name = $1 WHERE id = $2", [
    "Sample admin with a very long name that goes on",
    account.id,
  ]);
  await page.goto("/");
  const top = page.getByRole("banner");
  const link = top.getByRole("link", { name: "Finish sign-in setup" });

  await expect(link).toBeInViewport({ ratio: 1 });
  await expect(top.getByRole("button", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
  const box = (await link.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThanOrEqual(44);
  // Some of the name still shows.
  expect((await top.getByText("Sample admin").boundingBox())!.width).toBeGreaterThan(80);
  await look(page, "bar");

  await link.click();
  await expect(page.getByRole("heading", { name: "Sign-in security" })).toBeVisible();
  // Home is in the bar here too. The smallest phones are this wide.
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(top.getByRole("link", { name: "Home" })).toBeInViewport({ ratio: 1 });
  await expect(link).toBeInViewport({ ratio: 1 });
  await expect(top.getByRole("button", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
  await look(page, "bar-narrow");
});

test("members and contributors have no link to it", async ({ page }) => {
  for (const role of ["member", "contributor"] as const) {
    await signInBrowser(page, role);
    await expect(page.getByRole("link", { name: /Finish sign-in setup|Sign-in security/ })).toHaveCount(0);
    expect((await page.goto("/second-step"))!.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  }
});
