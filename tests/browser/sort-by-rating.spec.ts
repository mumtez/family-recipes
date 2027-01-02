import { expect, test } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { createPerson, createRecipe, unique } from "../support/data.ts";
import { addRatings } from "../support/ratings.ts";

async function twoRecipes() {
  const person = await createPerson({ name: unique("Teta") });
  const good = await createRecipe({ person_id: person.id, title: "B good", category: "Sweets" });
  const better = await createRecipe({ person_id: person.id, title: "C better", category: "Sweets", arabic_title: "أطيب" });
  const unrated = await createRecipe({ person_id: person.id, title: "A unrated", category: "Mains" });
  await addRatings(good, 3);
  await addRatings(better, 5, 4);
  return { person, good, better, unrated };
}

test("a visitor sorts by rating, opens a recipe, comes back, and undoes it", async ({ page }, { project }) => {
  const problems = watchForProblems(page);
  const { person } = await twoRecipes();
  const contents = page.locator("[aria-label=Contents]");
  const sort = page.getByRole("combobox", { name: "Sort by" });
  const lines = contents.locator("section li");
  await page.goto(`/?person=${person.id}`);
  await page.waitForLoadState("networkidle");

  await sort.focus();
  await sort.selectOption("Highest rated");
  await expect(page).toHaveURL(`/?person=${person.id}&sort=rating`);
  await expect(contents.getByRole("heading", { name: "Highest rated first" })).toBeVisible();
  await expect(contents.getByRole("status")).toHaveText("3 recipes match. Sorted by rating.");
  await expect(lines).toContainText([/C better.*4.5 out of 5, from 2 ratings/, /B good.*3 out of 5/, /A unrated.*No ratings yet/]);
  await expect(sort).toBeFocused();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  await contents.getByRole("link", { name: "C better" }).click();
  await expect(page).toHaveURL(/\?person=\d+&sort=rating$/);
  if (project.name === "phone") await page.getByRole("link", { name: "Back to contents" }).click();
  else await page.getByRole("link", { name: "Our Aburustum family recipes" }).click();
  await expect(page).toHaveURL(`/?person=${person.id}&sort=rating`);
  await expect(sort).toHaveValue("rating");

  await page.getByRole("link", { name: "Sort by category" }).click();
  await expect(page).toHaveURL(`/?person=${person.id}`);
  await expect(sort).toHaveValue("");
  await expect(contents.getByRole("heading", { name: "Mains" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("rating a recipe moves it in the contents beside it", async ({ page }, { project }) => {
  test.skip(project.name === "phone", "Phones show one page at a time.");
  const { person, unrated } = await twoRecipes();
  await signInBrowser(page, "member");
  await page.goto(`/recipes/${unrated.id}?person=${person.id}&sort=rating`);
  await page.waitForLoadState("networkidle");

  await page.getByRole("radio", { name: "5 stars" }).check();
  await page.getByRole("button", { name: "Save my rating" }).click();

  await expect(page.locator("[aria-label=Contents] section li").first()).toContainText("A unrated");
});

test.describe("before scripts load", () => {
  test.use({ javaScriptEnabled: false });

  test("sorting works as a plain form", async ({ page }) => {
    const { person } = await twoRecipes();
    await page.goto(`/?person=${person.id}`);
    await page.getByRole("combobox", { name: "Sort by" }).selectOption("Highest rated");
    await page.getByRole("button", { name: "Search" }).click();

    await expect(page.locator("[aria-label=Contents] section li").first()).toContainText("C better");
    await expect(page.getByRole("combobox", { name: "Sort by" })).toHaveValue("rating");
  });
});
