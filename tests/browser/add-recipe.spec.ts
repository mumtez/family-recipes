import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { createPerson, createRecipe, unique } from "../support/data.ts";

const field = (page: Page, label: string) => page.getByRole("main").getByLabel(label);
const press = (page: Page, button: string) => page.getByRole("button", { name: button, exact: true }).click();
const shot = (page: Page, name: string) =>
  page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });

test("a contributor adds a recipe from someone new, after two mistakes", async ({ page }) => {
  const problems = watchForProblems(page);
  await signInBrowser(page, "contributor");
  const link = page.getByRole("link", { name: "Add a recipe" });
  await expect(link).toBeInViewport({ ratio: 1 });
  expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await shot(page, "contents");
  await link.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add a recipe");
  await expect(page.getByRole("group", { name: "Someone new" })).toBeHidden();
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await shot(page, "empty");

  const [title, name] = [unique("شوربة"), unique("ستي")];
  await field(page, "From").selectOption("Someone new…");
  await page.getByRole("textbox", { name: "Their name", exact: true }).fill(name);
  await field(page, "Category").selectOption("Soups");
  await field(page, "Ingredients").fill("كوب عدس\nSalt");
  await press(page, "Publish");

  // The first problem is far above the button, so the page goes there.
  await expect(field(page, "Title").first()).toBeFocused();
  await expect(page.getByText("Enter a title.")).toBeInViewport();
  await expect(page.getByText("Add the method, or save this as a draft.")).toBeVisible();
  await expect(field(page, "Ingredients")).toHaveValue("كوب عدس\nSalt");
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await shot(page, "problems");

  await field(page, "Title").first().fill(title);
  await field(page, "Category").selectOption("Mains");
  await press(page, "Publish");
  await expect(field(page, "Method")).toBeFocused();
  await expect(page.getByText("Enter a title.")).toHaveCount(0);
  await expect(field(page, "Title").first()).toHaveValue(title);
  await expect(field(page, "From")).toHaveValue("new");
  await expect(field(page, "Category")).toHaveValue("Mains");
  await expect(page.getByRole("textbox", { name: "Their name", exact: true })).toHaveValue(name);
  await expect(field(page, "Title").first()).toHaveCSS("direction", "rtl");
  await expect(field(page, "Arabic title")).toHaveCSS("direction", "rtl");

  await field(page, "Method").fill("اسلق العدس حتى ينضج.\nServe.");
  await press(page, "Publish");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page).toHaveURL(/\/recipes\/\d+$/);
  await expect(page.getByRole("main").getByText("اسلق العدس")).toHaveCSS("direction", "rtl");
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("link", { name: title })).toBeVisible();
  await expect(page.getByRole("list", { name: "People" }).getByText(name)).toBeVisible();
  expect(problems).toEqual([]);
});

test("a contributor saves a draft with Enter, and publishes it later", async ({ page }, { project }) => {
  await signInBrowser(page, "contributor");
  const person = await createPerson({ name: unique("Teta") });
  const title = unique("Half remembered");
  await page.goto("/recipes/new");
  await field(page, "From").selectOption(person.name);
  await field(page, "Title").first().fill(title);
  await page.keyboard.press("Enter");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${title} (draft)`);
  const line = page.getByRole("navigation", { name: "Contents" }).getByRole("link", { name: title });
  if (project.name === "desktop") await expect(line).toHaveText(new RegExp("\\(draft\\)"));
  await shot(page, "draft");
  await page.getByRole("link", { name: "Finish this draft" }).click();
  await expect(field(page, "From")).toHaveValue(String(person.id));
  await field(page, "Ingredients").fill("Salt");
  await field(page, "Method").fill("Boil.");
  await expectAccessible(page);
  await press(page, "Publish");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByRole("link", { name: "Finish this draft" })).toHaveCount(0);
  if (project.name === "desktop") await expect(line).not.toHaveText(/\(draft\)/);
});

test("someone signed out while typing keeps what they typed, and can save it after signing in", async ({ page, context }) => {
  await signInBrowser(page, "contributor");
  const title = unique("Long evening");
  const person = await createPerson();
  await page.goto("/recipes/new");
  await field(page, "Title").first().fill(title);
  await field(page, "From").selectOption(person.name);
  await field(page, "Ingredients").fill("Salt");
  await context.clearCookies();
  await press(page, "Save as draft");

  await expect(page.getByRole("alert").filter({ hasText: "Not saved: you are signed out." })).toBeFocused();
  await expect(field(page, "Title").first()).toHaveValue(title);
  await expect(field(page, "Ingredients")).toHaveValue("Salt");

  await signInBrowser(await context.newPage(), "contributor");
  await press(page, "Save as draft");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${title} (draft)`);
});

test("names and titles without spaces fit the screen", async ({ page }) => {
  const long = (letter: string, count: number) => unique("").trim() + letter.repeat(count);
  const person = await createPerson({ name: long("w", 50), arabic_name: "ع".repeat(60), relation: long("w", 90) });
  const recipe = await createRecipe({
    person_id: person.id,
    title: long("w", 110),
    arabic_title: "ع".repeat(120),
    ingredients: [long("w", 190)],
    steps: [long("w", 900)],
  });
  await signInBrowser(page, "contributor");

  for (const path of [`/?person=${person.id}`, `/recipes/${recipe.id}`, `/people/${person.id}`, "/recipes/new"]) {
    await page.goto(path);
    await expectNoSidewaysScroll(page);
    await shot(page, `long-${path.replace(/\W+/g, "-")}`);
  }
});

test.describe("before scripts load", () => {
  test.use({ javaScriptEnabled: false });

  test("the form shows the fields for someone new, keeps what was typed, and saves", async ({ page }) => {
    await signInBrowser(page, "contributor");
    const name = unique("Teta");
    await page.goto("/recipes/new");
    const group = page.getByRole("group", { name: "Someone new" });
    await expect(group).toBeHidden();
    await field(page, "From").selectOption("Someone new…");
    await expect(group).toBeVisible();
    await page.getByRole("textbox", { name: "Their name", exact: true }).fill(name);
    await field(page, "Category").selectOption("Soups");
    await field(page, "Ingredients").fill("1. Salt\n\nPepper");
    await press(page, "Publish");

    await expect(page.getByText("Enter a title.")).toBeVisible();
    await expect(group).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Their name", exact: true })).toHaveValue(name);
    await expect(field(page, "Category")).toHaveValue("Soups");
    await expect(field(page, "Ingredients")).toHaveValue("1. Salt\n\nPepper");

    const title = unique("Soup");
    await field(page, "Title").first().fill(title);
    await field(page, "Method").fill("Boil.");
    await press(page, "Publish");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByRole("main").getByRole("listitem")).toHaveText(["Salt", "Pepper", "Boil."]);
  });
});
