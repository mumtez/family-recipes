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
  await expect(page.getByRole("heading", { name: "Second step" })).toBeVisible();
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

test("the admin finds the second step in the bar at the top, even with a long name", async ({ page }) => {
  const account = await signInBrowser(page, "admin");
  await db.query("UPDATE accounts SET display_name = $1 WHERE id = $2", [
    "Sample admin with a very long name that goes on",
    account.id,
  ]);
  await page.goto("/");
  const top = page.getByRole("banner");
  const link = top.getByRole("link", { name: "Second step" });

  await expect(link).toBeInViewport({ ratio: 1 });
  await expect(top.getByRole("button", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
  const box = (await link.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThanOrEqual(44);
  // Some of the name still shows.
  expect((await top.getByText("Sample admin").boundingBox())!.width).toBeGreaterThan(80);
  await look(page, "bar");

  await link.click();
  await expect(page.getByRole("heading", { name: "Second step" })).toBeVisible();
});

test("members and contributors have no link to it", async ({ page }) => {
  for (const role of ["member", "contributor"] as const) {
    await signInBrowser(page, role);
    await expect(page.getByRole("link", { name: "Second step" })).toHaveCount(0);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  }
});
