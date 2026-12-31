import { expect, test, type Page } from "@playwright/test";
import { createAccount, testPassword } from "../support/accounts.ts";
import { expectAccessible, expectNoSidewaysScroll, watchForProblems } from "../support/browser.ts";
import { db, unique } from "../support/data.ts";
import { baseUrl } from "../support/http.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

async function look(page: Page, name: string) {
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

/** Opens the site as an admin who has given the second step, which has browser tests of its own. */
async function becomeAdmin(page: Page) {
  const { account, headers } = await adminWithSecondStep();
  const [name = "", value = ""] = headers.Cookie.split("=");
  await page.context().addCookies([{ name, value, domain: new URL(baseUrl).hostname, path: "/", secure: true, httpOnly: true }]);
  return account;
}

test("the admin invites someone, whose link survives being opened first", async ({ page, browser }) => {
  const problems = watchForProblems(page);
  await becomeAdmin(page);
  await page.goto("/");
  await page.getByRole("banner").getByRole("link", { name: "Accounts" }).click();
  await expect(page.getByRole("heading", { name: "Accounts", exact: true })).toBeVisible();
  const displayName = unique("Sample cousin");
  const email = `${displayName.replaceAll(" ", "-").toLowerCase()}@example.com`;
  await page.getByLabel("Name shown on the site").fill(displayName);
  await page.getByLabel("Email they will sign in with").fill(email);
  await page.getByLabel("What they can do").selectOption("contributor");
  await page.getByRole("button", { name: "Create invite link" }).click();
  const field = page.getByLabel(`Invite link for ${displayName}`);
  await expect(field).toBeVisible();
  const link = await field.inputValue();
  await look(page, "1-invite");
  expect(problems).toEqual([]);

  const theirs = await (await browser.newContext(test.info().project.use)).newPage();
  const theirProblems = watchForProblems(theirs);
  for (let opened = 0; opened < 2; opened++) {
    await theirs.goto("about:blank");
    await theirs.goto(link);
    await expect(theirs.getByLabel("You sign in with this email")).toHaveValue(email);
  }
  await look(theirs, "2-join");
  await theirs.getByLabel("New password, at least 12 characters").fill(testPassword);
  await theirs.getByLabel("New password again").fill(testPassword);
  await theirs.getByRole("button", { name: "Create my account" }).click();
  await expect(theirs.getByText(displayName)).toBeVisible();

  await theirs.goto("about:blank");
  await theirs.goto(link);
  await expect(theirs.getByText("This link no longer works.")).toBeVisible();
  expect(theirProblems).toEqual([]);
  await theirs.context().close();
});

test("the admin changes, disables and enables an account and makes a reset link for it", async ({ page, browser }) => {
  const problems = watchForProblems(page);
  await becomeAdmin(page);
  const account = await createAccount("member");
  await page.goto("/admin/accounts");
  await page.getByRole("link", { name: account.display_name }).click();
  await expect(page.getByRole("heading", { name: account.display_name })).toBeVisible();

  await page.getByLabel("Role").selectOption("contributor");
  await page.getByRole("button", { name: "Change role" }).click();
  await expect(page.getByText("The role is now Contributor.")).toBeVisible();
  await expect(page.getByLabel("Role")).toHaveValue("contributor");

  await page.getByRole("button", { name: "Disable account" }).click();
  await expect(page.getByText("The account is disabled.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Create reset link" })).toHaveCount(0);
  await look(page, "1-disabled");
  await page.getByRole("button", { name: "Enable account" }).click();
  await expect(page.getByText("The account is enabled.")).toBeVisible();

  await page.getByRole("button", { name: "Create reset link" }).click();
  const link = await page.getByLabel("Reset link", { exact: true }).inputValue();
  await look(page, "2-reset-link");
  for (const control of await page.getByRole("main").locator("button, select, a").all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  expect(problems).toEqual([]);

  const theirs = await (await browser.newContext(test.info().project.use)).newPage();
  await theirs.goto(link);
  await expect(theirs.getByLabel("You sign in with this email")).toHaveValue(account.email);
  await look(theirs, "3-new-password");
  await theirs.getByLabel("New password, at least 12 characters").fill("another made-up passphrase");
  await theirs.getByLabel("New password again").fill("another made-up passphrase");
  await theirs.getByRole("button", { name: "Change my password" }).click();
  await expect(theirs.getByText("Your password is changed.")).toBeVisible();
  await look(theirs, "4-sign-in");
  await theirs.context().close();
});

test("the admin's bar has room for both links, a long name and the way out", async ({ page }) => {
  const account = await becomeAdmin(page);
  await db.query("UPDATE accounts SET display_name = $1 WHERE id = $2", [
    "Sample admin with a very long name that goes on",
    account.id,
  ]);
  await page.goto("/");
  const top = page.getByRole("banner");

  for (const control of [
    top.getByRole("link", { name: "Accounts" }),
    top.getByRole("link", { name: "Second step" }),
    top.getByRole("button", { name: "Sign out" }),
  ]) {
    await expect(control).toBeInViewport({ ratio: 1 });
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  // Some of the name still shows. The part around it is what cuts it short.
  expect((await top.getByText("Sample admin").locator("..").boundingBox())!.width).toBeGreaterThan(60);
  await look(page, "bar");
  await page.screenshot({ path: test.info().outputPath("top.png") });
});
