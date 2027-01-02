import { expect, test } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { createPerson, createRecipe, unique } from "../support/data.ts";

test("a member rates a recipe with the keyboard, changes the rating and removes it", async ({ page }) => {
  const problems = watchForProblems(page);
  const recipe = await createRecipe({ notes: "Good with yogurt." });
  await signInBrowser(page, "member");
  await page.goto(`/recipes/${recipe.id}`);
  await page.waitForLoadState("networkidle");
  const main = page.getByRole("main");
  const star = (name: string) => main.getByRole("radio", { name, exact: true });
  await expect(main.getByText("out of 5")).toHaveCount(0);

  await star("1 star").focus();
  for (let press = 0; press < 3; press++) await page.keyboard.press("ArrowRight");
  await expect(star("4 stars")).toBeChecked();
  await expect(star("4 stars")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(main.getByText("4 out of 5, from 1 rating")).toBeVisible();
  await expect(main.getByText("You gave this recipe 4 stars.")).toBeVisible();
  await expect(star("4 stars")).toBeChecked();
  await expect(page.getByRole("button", { name: "Save my rating" })).toBeFocused();

  await star("2 stars").check();
  await page.getByRole("button", { name: "Save my rating" }).click();
  await expect(main.getByText("2 out of 5, from 1 rating")).toBeVisible();
  await expect(star("2 stars")).toBeChecked();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Remove my rating" }).press("Enter");
  await expect(main.getByText("You have not rated this recipe.")).toBeFocused();
  await expect(main.getByText("out of 5")).toHaveCount(0);
  for (const radio of await main.getByRole("radio").all()) await expect(radio).not.toBeChecked();
  expect(problems).toEqual([]);
});

test("stars and buttons are big enough to touch, and filled stars are told apart by more than color", async ({ page }) => {
  const recipe = await createRecipe();
  await signInBrowser(page, "member");
  await page.goto(`/recipes/${recipe.id}`);
  const main = page.getByRole("main");

  await main.getByRole("radio", { name: "3 stars" }).check();

  for (const control of [...(await main.getByRole("radio").all()), ...(await main.getByRole("button").all())]) {
    const box = await control.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  const fills = await main.locator("label svg").evaluateAll((stars) => stars.map((star) => getComputedStyle(star).fill));
  expect(fills.map((fill) => fill !== "none")).toEqual([true, true, true, false, false]);
});

test("a member keeps favorites and shows only those", async ({ page }, { project }) => {
  const problems = watchForProblems(page);
  const person = await createPerson({ name: unique("Teta") });
  const favorite = await createRecipe({ person_id: person.id });
  const other = await createRecipe({ person_id: person.id });
  await signInBrowser(page, "member");
  const contents = page.locator("[aria-label=Contents]");
  const onlyFavorites = page.getByRole("checkbox", { name: "Only my favorites" });
  const line = (recipe: { title: string }) => contents.getByRole("link", { name: recipe.title });
  await page.waitForLoadState("networkidle");

  await onlyFavorites.check();
  await expect(page).toHaveURL("/?favorites=yes");
  await expect(contents.getByRole("status")).toContainText("You have no favorites yet.");
  await expectAccessible(page);
  await expect(onlyFavorites).toBeFocused();

  await page.goto(`/recipes/${favorite.id}?favorites=yes`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Add to favorites" }).press("Enter");
  await expect(page.getByText("This is one of your favorites.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove from favorites" })).toBeFocused();
  if (project.name === "desktop") await expect(line(favorite)).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  if (project.name === "phone") await page.getByRole("link", { name: "Back to contents" }).click();
  else await page.getByRole("link", { name: "Our Aburustum family recipes" }).click();
  await expect(page).toHaveURL("/?favorites=yes");
  await expect(line(favorite)).toBeVisible();
  await expect(line(other)).toHaveCount(0);

  await page.goto("/?favorites=yes");
  await expect(onlyFavorites).toBeChecked();
  await expect(contents.getByRole("status")).toHaveText("1 recipe matches.");
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "Show all recipes" }).click();
  await expect(onlyFavorites).not.toBeChecked();
  await expect(line(other)).toBeVisible();
  expect(problems).toEqual([]);
});

test("the favorites filter comes with signing in and goes with signing out", async ({ page }) => {
  await page.goto("/");
  const onlyFavorites = page.getByRole("checkbox", { name: "Only my favorites" });
  await expect(onlyFavorites).toHaveCount(0);
  await signInBrowser(page, "member");
  await expect(onlyFavorites).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(onlyFavorites).toHaveCount(0);
});

test.describe("before scripts load", () => {
  test.use({ javaScriptEnabled: false });

  test("rating, favorites and the filter work as plain forms", async ({ page }) => {
    const recipe = await createRecipe();
    await signInBrowser(page, "member");
    await page.goto(`/recipes/${recipe.id}`);

    await page.getByRole("radio", { name: "5 stars" }).check();
    await page.getByRole("button", { name: "Save my rating" }).click();
    await expect(page.getByText("5 out of 5, from 1 rating")).toBeVisible();
    await expect(page.getByRole("radio", { name: "5 stars" })).toBeChecked();
    await page.getByRole("button", { name: "Add to favorites" }).click();
    await expect(page.getByText("This is one of your favorites.")).toBeVisible();

    await page.goto("/");
    await page.getByRole("checkbox", { name: "Only my favorites" }).check();
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/favorites=yes/);
    await expect(page.getByRole("status")).toHaveText("1 recipe matches.");
  });
});
