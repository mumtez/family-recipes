import { expect, test, type Page } from "@playwright/test";
import { createAccount } from "../support/accounts.ts";
import { expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { createRecipe, insert } from "../support/data.ts";

const comment = (page: Page, text: string) => page.getByRole("listitem").filter({ has: page.getByText(text, { exact: true }) });

async function look(page: Page, name: string) {
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test("a member adds, edits and deletes a comment", async ({ page }) => {
  const problems = watchForProblems(page);
  const recipe = await createRecipe();
  const other = await createAccount();
  await insert("comments", { recipe_id: recipe.id, account_id: other.id, text: "Sample comment from someone else" });
  await signInBrowser(page, "member");
  await page.goto(`/recipes/${recipe.id}`);

  await page.getByLabel("Add a comment").fill("Sample comment\nwith two lines");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("Your comment is added.")).toBeVisible();
  await expect(page.getByLabel("Add a comment")).toHaveValue("");
  await expect(page.getByText("Edit", { exact: true })).toHaveCount(1);

  const own = comment(page, "Sample comment with two lines");
  await own.getByText("Edit", { exact: true }).click();
  await expect(own.getByLabel("Your comment")).toHaveValue("Sample comment\nwith two lines");
  await own.getByLabel("Your comment").fill("m".repeat(1001));
  await own.getByRole("button", { name: "Save comment" }).click();
  await expect(page.getByText("Use at most 1,000 characters.")).toBeVisible();
  await expect(page.getByLabel("Your comment")).toHaveValue("m".repeat(1001));
  await look(page, "1-refused");
  await page.getByLabel("Your comment").fill("Better words");
  await page.getByRole("button", { name: "Save comment" }).click();

  const edited = comment(page, "Better words");
  await expect(edited).toContainText(", edited");
  await expect(edited.getByRole("button", { name: "Save comment" })).toBeHidden();
  await expect(edited.getByText("Edit", { exact: true })).toBeFocused();
  await look(page, "2-edited");

  await edited.getByText("Delete", { exact: true }).click();
  await expect(edited.getByText("Delete this comment for good?")).toBeVisible();
  await look(page, "3-delete");
  for (const control of await page.getByRole("main").locator("button:visible, summary, textarea:visible").all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await edited.getByRole("button", { name: "Delete comment" }).click();
  await expect(page.getByText("The comment is deleted.")).toBeFocused();
  await expect(page.getByText("Better words")).toHaveCount(0);
  await expect(page.getByText("Sample comment from someone else")).toBeVisible();
  expect(problems).toEqual([]);
});

test("Arabic comments read right to left, and long words fit the screen", async ({ page }) => {
  const recipe = await createRecipe();
  const author = await createAccount();
  for (const text of ["صحتين! أطيب مجدرة\nتعليق تجريبي", `https://example.com/${"long".repeat(60)}`, "Sample comment in English"]) {
    await insert("comments", { recipe_id: recipe.id, account_id: author.id, text });
  }
  await signInBrowser(page, "member");
  await page.goto(`/recipes/${recipe.id}`);

  await expect(page.getByText("أطيب مجدرة")).toHaveCSS("direction", "rtl");
  await expect(page.getByText("Sample comment in English")).toHaveCSS("direction", "ltr");
  await page.getByLabel("Add a comment").fill("طيب جدا");
  await expect(page.getByLabel("Add a comment")).toHaveCSS("direction", "rtl");
  await look(page, "arabic");
});

test("someone whose session ended while writing keeps their words", async ({ page }) => {
  const recipe = await createRecipe();
  await signInBrowser(page, "member");
  await page.goto(`/recipes/${recipe.id}`);
  await page.getByLabel("Add a comment").fill("Sample comment");
  await page.context().clearCookies();

  await page.getByRole("button", { name: "Add comment" }).click();

  await expect(page.getByText("You are signed out.")).toBeVisible();
  await expect(page.getByLabel("Add a comment")).toHaveValue("Sample comment");
});

test("a visitor is only invited to sign in", async ({ page }) => {
  const recipe = await createRecipe();
  await page.goto(`/recipes/${recipe.id}`);

  await look(page, "visitor");
  await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test.describe("before scripts load", () => {
  test.use({ javaScriptEnabled: false });

  test("a member adds, edits and deletes a comment", async ({ page }) => {
    const recipe = await createRecipe();
    await signInBrowser(page, "member");
    await page.goto(`/recipes/${recipe.id}`);

    await page.getByLabel("Add a comment").fill("Sample comment");
    await page.getByRole("button", { name: "Add comment" }).click();
    await comment(page, "Sample comment").getByText("Edit", { exact: true }).click();
    await page.getByLabel("Your comment").fill("m".repeat(1001));
    await page.getByRole("button", { name: "Save comment" }).click();
    // The answer is a new page, open at the form that needs mending.
    await expect(page.getByLabel("Your comment")).toHaveValue("m".repeat(1001));
    await expect(page.getByLabel("Your comment")).toBeInViewport();
    await page.getByLabel("Your comment").fill("Better words");
    await page.getByRole("button", { name: "Save comment" }).click();

    const edited = comment(page, "Better words");
    await expect(edited).toContainText(", edited");
    await expect(edited.getByRole("button", { name: "Delete comment" })).toBeHidden();
    await edited.getByText("Delete", { exact: true }).click();
    await edited.getByRole("button", { name: "Delete comment" }).click();
    await expect(page.getByText("The comment is deleted.")).toBeVisible();
    await expect(page.getByText("Better words")).toHaveCount(0);
  });
});
