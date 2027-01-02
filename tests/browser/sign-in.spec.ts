import { expect, test } from "@playwright/test";
import { createAccount, testPassword } from "../support/accounts.ts";
import { expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";

test("someone signs in with the keyboard after a mistake", async ({ page }) => {
  const problems = watchForProblems(page);
  const account = await createAccount("admin");
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in" }).click();

  await page.getByLabel("Email").focus();
  await page.keyboard.type(account.email);
  await page.keyboard.press("Tab");
  await page.keyboard.type("not the right passphrase");
  await page.keyboard.press("Enter");

  // Next has an empty alert of its own on every page.
  await expect(page.getByRole("alert").filter({ hasText: "That email and password do not match." })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(account.email);
  await expect(page.getByLabel("Password")).toHaveValue("");
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await page.screenshot({ path: test.info().outputPath("mistake.png"), fullPage: true });

  await page.getByLabel("Password").focus();
  await page.keyboard.type(testPassword);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");

  await expect(page.getByText(account.display_name)).toBeVisible();
  expect(problems).toEqual([]);
});

test("someone signs out, and the back button does not bring their name back", async ({ page }) => {
  const account = await signInBrowser(page, "member");
  await expectAccessible(page);
  const button = page.getByRole("button", { name: "Sign out" });
  expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: test.info().outputPath("signed-in.png"), fullPage: true });

  await button.click();

  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText(account.display_name)).toHaveCount(0);
});

for (const address of ["/", "/sign-in", "/no-such-page"]) {
  test(`"Sign in" is at the top right of ${address} without scrolling`, async ({ page }) => {
    await page.goto(address);
    const link = page.getByRole("banner").getByRole("link", { name: "Sign in" });

    await expect(link).toBeInViewport({ ratio: 1 });
    const box = (await link.boundingBox())!;
    const screen = page.viewportSize()!;
    expect(box.y).toBeLessThan(60);
    expect(box.x).toBeGreaterThan(screen.width / 2);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await expectAccessible(page);
    await expectNoSidewaysScroll(page);

    // It is the first thing the keyboard reaches, after Home where there is one.
    await page.keyboard.press("Tab");
    if (address !== "/") await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    await page.screenshot({ path: test.info().outputPath("top.png") });
  });
}

test("the way out takes the place of the sign-in link", async ({ page }) => {
  const account = await signInBrowser(page, "member");
  const top = page.getByRole("banner");

  await expect(top.getByText(account.display_name)).toBeVisible();
  await expect(top.getByRole("button", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});
