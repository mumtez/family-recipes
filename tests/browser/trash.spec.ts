import { expect, test, type Page } from "@playwright/test";
import { becomeAdmin, expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { createPerson, createRecipe, db, putInTrash, unique } from "../support/data.ts";

async function look(page: Page, name: string) {
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  for (const control of await page.getByRole("main").locator("button:visible, summary").all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test("a contributor deletes a recipe, and the admin restores it", async ({ page }) => {
  const problems = watchForProblems(page);
  const contributor = await signInBrowser(page, "contributor");
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({ person_id: person.id, entered_by: contributor.id, title: unique("Sample soup") });
  await page.goto(`/recipes/${recipe.id}`);

  await expect(page.getByRole("button", { name: "Delete recipe" })).toBeHidden();
  await page.getByText("Delete this recipe").click();
  await expect(page.getByText("The admin can bring it back for 30 days.")).toBeVisible();
  await look(page, "1-delete");
  await page.getByRole("button", { name: "Delete recipe" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Our Aburustum family recipes" })).toBeVisible();
  await expect(page.getByText(recipe.title)).toHaveCount(0);

  await page.context().clearCookies();
  const admin = await becomeAdmin(page);
  const arabic = await createRecipe({ title: "شوربة عدس تجريبية", status: "draft" });
  await putInTrash(arabic, admin, 29);
  const long = await createRecipe({ title: "Long".repeat(40) });
  await putInTrash(long, admin, 10);
  await page.goto("/");
  await look(page, "2-contents");
  await page.getByRole("link", { name: "Trash" }).click();
  await expect(page.getByRole("heading", { name: "Trash" })).toBeVisible();
  const line = page.getByRole("listitem").filter({ hasText: recipe.title });
  await expect(line).toContainText("30 days left");
  await look(page, "3-trash");

  await page.getByRole("button", { name: `Restore ${recipe.title}` }).press("Enter");
  await expect(line).toHaveCount(0);
  await expect(page.getByRole("status")).toBeFocused();
  await expect(page.getByRole("status")).toHaveText(`${recipe.title} is restored.`);
  await look(page, "4-restored");
  await page.getByRole("link", { name: recipe.title }).click();
  await expect(page.getByRole("heading", { name: recipe.title })).toBeVisible();
  expect(problems).toEqual([]);
  // Other tests look at every recipe in the contents, so these do not stay.
  await db.query("DELETE FROM recipes WHERE id = ANY ($1)", [[arabic.id, long.id]]);
});

test.describe("before scripts load", () => {
  test.use({ javaScriptEnabled: false });

  test("deleting asks first, and restoring works", async ({ page }) => {
    await becomeAdmin(page);
    const recipe = await createRecipe();
    await page.goto(`/recipes/${recipe.id}`);

    await expect(page.getByRole("button", { name: "Delete recipe" })).toBeHidden();
    await page.getByText("Delete this recipe").click();
    await page.getByRole("button", { name: "Delete recipe" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByText(recipe.title)).toHaveCount(0);

    await page.goto("/admin/trash");
    await page.getByRole("button", { name: `Restore ${recipe.title}` }).click();
    await expect(page.getByText("is restored.")).toBeVisible();
    await page.goto(`/recipes/${recipe.id}`);
    await expect(page.getByRole("heading", { name: recipe.title })).toBeVisible();
  });
});
