import { expect, test } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScroll, watchForProblems } from "../support/browser.ts";
import { createPerson, createRecipe, unique } from "../support/data.ts";

test("a visitor searches, narrows by person and category, reloads, and shows all again", async ({ page }) => {
  const problems = watchForProblems(page);
  const person = await createPerson({ name: unique("Teta") });
  const wanted = await createRecipe({ person_id: person.id, category: "Soups", ingredients: ["Lovage"] });
  const main = await createRecipe({ person_id: person.id, category: "Mains", ingredients: ["Lovage"] });
  const other = await createRecipe({ category: "Soups", ingredients: ["Lovage"] });
  const line = (recipe: { title: string }) => page.getByRole("main").getByRole("link", { name: recipe.title });
  const search = page.getByRole("searchbox", { name: "Search" });
  const personFilter = page.getByRole("combobox", { name: "Person" });
  await page.goto("/");

  await search.fill("lovage");
  await search.press("Enter");
  await expect(page).toHaveURL("/?q=lovage");
  await expect(line(other)).toBeVisible();
  await expect(search).toBeFocused();

  await personFilter.focus();
  await personFilter.selectOption(person.name);
  await expect(line(other)).toHaveCount(0);
  await expect(personFilter).toBeFocused();
  await page.getByRole("combobox", { name: "Category" }).selectOption("Soups");
  await expect(page.getByRole("status")).toHaveText("1 recipe matches.");

  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(search).toHaveValue("lovage");
  await expect(personFilter).toHaveValue(String(person.id));
  await expect(page.getByRole("combobox", { name: "Category" })).toHaveValue("Soups");
  await expect(line(wanted)).toBeVisible();
  await expect(line(main)).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  await page.goBack();
  await expect(line(main)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Category" })).toHaveValue("");

  await page.getByRole("link", { name: "Show all recipes" }).click();
  await expect(page).toHaveURL("/");
  await expect(search).toHaveValue("");
  await expect(personFilter).toHaveValue("");
  await expect(line(other)).toBeVisible();
  expect(problems).toEqual([]);
});

test("the filters stay while a recipe is open and on the way back", async ({ page }, { project }) => {
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({ person_id: person.id });
  const second = await createRecipe({ person_id: person.id });
  await page.goto(`/?person=${person.id}`);
  await page.getByRole("main").getByRole("link", { name: recipe.title }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(recipe.title);
  await expect(page).toHaveURL(`/recipes/${recipe.id}?person=${person.id}`);
  if (project.name === "desktop") {
    const contents = page.getByRole("navigation", { name: "Contents" });
    await expect(contents.getByRole("status")).toHaveText("2 recipes match.");
    // Searching again leaves the recipe open.
    await contents.getByRole("searchbox").fill(second.title);
    await contents.getByRole("button", { name: "Search" }).click();
    await expect(contents.getByRole("status")).toHaveText("1 recipe matches.");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(recipe.title);
  } else {
    await page.getByRole("link", { name: "Back to contents" }).click();
    await expect(page).toHaveURL(`/?person=${person.id}`);
    await expect(page.getByRole("status")).toHaveText("2 recipes match.");
  }
});

test("opening a recipe by keyboard keeps the place in the contents", async ({ page }, { project }) => {
  test.skip(project.name === "phone", "Phones show one page at a time.");
  const person = await createPerson({ name: unique("Teta") });
  for (let count = 0; count < 15; count++) await createRecipe({ person_id: person.id, title: `Recipe ${count + 10}` });
  await page.goto(`/?person=${person.id}`);
  const pane = page.locator("[aria-label=Contents]");
  const line = (title: string) => pane.getByRole("link", { name: title });
  await line("Recipe 20").focus();
  const place = await pane.evaluate((element) => element.scrollTop);
  expect(place).toBeGreaterThan(0);

  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Recipe 20");
  expect(await pane.evaluate((element) => element.scrollTop)).toBe(place);
  await page.keyboard.press("Tab");
  await expect(line("Recipe 21")).toBeFocused();
});

test("a search with no match says so and offers a way back", async ({ page }) => {
  await page.goto("/?q=nothinglikethis");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("status")).toHaveText("No recipes match.");
  await expect(page.getByRole("link", { name: "Show all recipes" })).toBeVisible();
  await expectAccessible(page);
});

test.describe("before scripts load", () => {
  test.use({ javaScriptEnabled: false });

  test("the search form works as a plain form", async ({ page }) => {
    const person = await createPerson({ name: unique("Teta") });
    const recipe = await createRecipe({ person_id: person.id, arabic_title: "كُبّة" });
    await createRecipe({ person_id: person.id });
    await page.goto("/");
    await page.getByRole("searchbox", { name: "Search" }).fill("كبه");
    await page.getByRole("combobox", { name: "Person" }).selectOption(person.name);
    await page.getByRole("button", { name: "Search" }).click();

    await expect(page.getByRole("status")).toHaveText("1 recipe matches.");
    await expect(page.getByRole("main").getByRole("link", { name: recipe.title })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Person" })).toHaveValue(String(person.id));
  });
});
