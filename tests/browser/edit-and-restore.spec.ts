import { expect, test, type Page } from "@playwright/test";
import {
  becomeAdmin,
  expectAccessible,
  expectNoSidewaysScroll,
  signInBrowser,
  watchForProblems,
} from "../support/browser.ts";
import { createPerson, createRecipe, unique } from "../support/data.ts";

const field = (page: Page, label: string) => page.getByRole("main").getByLabel(label);
const press = (page: Page, button: string) => page.getByRole("button", { name: button, exact: true }).click();

/** Everything a page of this ticket must pass, and a picture of it. */
async function check(page: Page, name: string) {
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

async function createSoup(enteredBy: number) {
  const person = await createPerson({ name: unique("Teta") });
  return createRecipe({
    entered_by: enteredBy,
    person_id: person.id,
    title: unique("Lentil soup"),
    arabic_title: "شوربة عدس",
    category: "Soups",
    ingredients: ["1 cup red lentils", "كمشة بقدونس", "Salt"],
    steps: ["Rinse the lentils.", "Boil until soft."],
  });
}

const changedIngredients = "2 cups red lentils\nكمشة بقدونس\nSalt\nLemon";

test("two people edit a recipe at once, and the second is warned before saving over the first", async ({ page, browser }) => {
  const problems = watchForProblems(page);
  const author = await signInBrowser(page, "contributor");
  const recipe = await createSoup(author.id);
  await page.goto(`/recipes/${recipe.id}`);
  await page.getByRole("link", { name: "Edit this recipe" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Edit this recipe");
  await check(page, "edit");

  const context = await browser.newContext({ baseURL: test.info().project.use.baseURL ?? "" });
  const adminPage = await context.newPage();
  await adminPage.setViewportSize(page.viewportSize() ?? { width: 390, height: 844 });
  const admin = await becomeAdmin(adminPage);
  await adminPage.goto(`/recipes/${recipe.id}/edit`);
  await field(adminPage, "Notes").fill("Better the next day.");
  await press(adminPage, "Save changes");
  await expect(adminPage.getByText("Better the next day.")).toBeVisible();

  await field(page, "Ingredients").fill(changedIngredients);
  await field(page, "Category").selectOption("Mains");
  await press(page, "Save changes");

  const warning = page.getByRole("alert").filter({ hasText: `${admin.display_name} changed this recipe on` });
  await expect(warning).toBeFocused();
  // By the reader's own clock.
  await expect(warning).not.toContainText("UTC");
  await expect(field(page, "Ingredients")).toHaveValue(changedIngredients);
  await expect(field(page, "Category")).toHaveValue("Mains");
  await check(page, "changed-meanwhile");
  const [current] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("link", { name: "See the recipe as it is now" }).click(),
  ]);
  await expect(current.getByText("Better the next day.")).toBeVisible();
  await current.close();
  await press(page, "Save mine instead");
  await expect(page.getByRole("main").getByText("Lemon")).toBeVisible();
  await expect(page.getByText("Better the next day.")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Earlier versions" })).toHaveCount(0);
  await context.close();
  expect(problems).toEqual([]);
});

test("the admin restores the first text of a recipe that was changed twice", async ({ page }) => {
  const problems = watchForProblems(page);
  const admin = await becomeAdmin(page);
  const recipe = await createSoup(admin.id);
  await page.goto(`/recipes/${recipe.id}`);
  await page.getByRole("link", { name: "Edit this recipe" }).click();
  await field(page, "Notes").fill("Better the next day.");
  await press(page, "Save changes");
  await expect(page.getByText("Better the next day.")).toBeVisible();
  await page.getByRole("link", { name: "Edit this recipe" }).click();
  await field(page, "Notes").fill("");
  await expect(field(page, "Notes")).toHaveValue("");
  await field(page, "Ingredients").fill(changedIngredients);
  await field(page, "Category").selectOption("Mains");
  await press(page, "Save changes");
  await expect(page.getByRole("main").getByText("Lemon")).toBeVisible();
  await expect(page.getByText("Better the next day.")).toHaveCount(0);

  await page.getByRole("link", { name: "Earlier versions" }).click();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(3);
  await check(page, "versions");
  await page.getByRole("link", { name: "Version 1", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Version 1");
  await expect(page.locator("mark")).toHaveText([
    "Soups",
    "Mains",
    "1 cup red lentils",
    "2 cups red lentils",
    "Lemon",
  ]);
  await page.getByText("Everything that is the same").click();
  await check(page, "version");
  await press(page, "Restore this version");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(recipe.title);
  await expect(page.getByRole("main").getByText("1 cup red lentils")).toBeVisible();
  await expect(page.getByRole("main").getByText("Lemon")).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("an admin in two tabs is warned before one overwrites what the other said about a person", async ({ page }) => {
  const problems = watchForProblems(page);
  await becomeAdmin(page);
  const person = await createPerson({ name: unique("Teta"), arabic_name: "تيتا", relation: "Grandma" });
  await createRecipe({ person_id: person.id });
  const other = await page.context().newPage();
  for (const tab of [page, other]) await tab.goto(`/people/${person.id}/edit`);
  await field(other, "Their story").fill("From the other tab.");
  await press(other, "Save changes");
  await expect(other.getByText("From the other tab.")).toBeVisible();

  await field(page, "Their story").fill("Mine.");
  await press(page, "Save changes");
  await expect(page.getByRole("alert").filter({ hasText: "Someone changed this person" })).toBeFocused();
  await expect(field(page, "Their story")).toHaveValue("Mine.");
  await check(page, "person-changed-meanwhile");
  const [current] = await Promise.all([
    page.waitForEvent("popup"),
    page.getByRole("link", { name: "See this person as they are now" }).click(),
  ]);
  await expect(current.getByText("From the other tab.")).toBeVisible();
  await press(page, "Save mine instead");
  await expect(page.getByRole("main").getByText("Mine.")).toBeVisible();
  expect(problems).toEqual([]);
});

test("the admin corrects a person, and is told why someone with recipes cannot be deleted", async ({ page }) => {
  const problems = watchForProblems(page);
  await becomeAdmin(page);
  const person = await createPerson({ name: unique("Teta"), arabic_name: "تيتا", relation: "Grandma" });
  await createRecipe({ person_id: person.id });
  await page.goto(`/people/${person.id}`);
  await page.screenshot({ path: test.info().outputPath("person.png"), fullPage: true });
  await page.getByRole("link", { name: "Edit or delete this person" }).click();
  await expect(page.getByText("has 1 recipe in the book")).toBeVisible();
  await check(page, "edit-person");

  await field(page, "Name").first().fill("");
  await press(page, "Save changes");
  await expect(field(page, "Name").first()).toBeFocused();
  const name = unique("Tayta");
  await field(page, "Name").first().fill(name);
  await press(page, "Save changes");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);

  const nobody = await createPerson({ name: unique("Added by mistake") });
  await page.goto(`/people/${nobody.id}/edit`);
  await page.getByText("Delete this person").click();
  await check(page, "delete-person");
  await press(page, "Delete for good");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("list", { name: "People" }).getByText(nobody.name)).toHaveCount(0);
  expect(problems).toEqual([]);
});
