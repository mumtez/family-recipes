import { expect, test } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScroll, watchForProblems } from "../support/browser.ts";
import { createPerson, createRecipe, unique } from "../support/data.ts";

const isWide = (project: string) => project === "desktop";

for (const [name, address] of [
  ["contents", "/"],
  ["person", "/people/1"],
  ["recipe with a long title", "/recipes/3"],
  ["recipe entered in Arabic", "/recipes/6"],
  ["recipe with only the basics", "/recipes/10"],
] as const) {
  test(`the ${name} page fits the screen and passes the accessibility check`, async ({ page }) => {
    const problems = watchForProblems(page);

    await page.goto(address);
    await page.waitForLoadState("networkidle");

    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
    expect(problems).toEqual([]);
  });
}

test("a visitor goes from the contents to a recipe, to its person, and back", async ({ page }, { project }) => {
  const person = await createPerson({ name: unique("Teta") });
  const recipe = await createRecipe({ person_id: person.id, category: "Mains" });
  await page.goto("/");
  const contents = page.getByRole("navigation", { name: "Contents" });
  const back = page.getByRole("link", { name: "Back to contents" });

  await page.getByRole("main").getByRole("link", { name: recipe.title }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(recipe.title);
  await expect(contents).toBeVisible({ visible: isWide(project.name) });
  await expect(back).toBeVisible({ visible: !isWide(project.name) });

  await page.getByRole("main").getByRole("link", { name: person.name }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(person.name);
  await expect(page.getByRole("main").getByRole("link", { name: recipe.title })).toBeVisible();

  await (isWide(project.name) ? page.getByRole("link", { name: "Our Aburustum family recipes" }) : back).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Our Aburustum family recipes");
});

test("the contents keep their place when a recipe opens beside them", async ({ page }, { project }) => {
  test.skip(!isWide(project.name), "Phones show one page at a time.");
  const recipe = await createRecipe({ title: unique("Zzz last"), category: null });
  await page.goto("/");
  const line = page.getByRole("main").getByRole("link", { name: recipe.title });
  await line.click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(recipe.title);
  await expect(page.getByRole("navigation").getByRole("link", { name: recipe.title })).toBeInViewport();
});

test("a visitor can open a recipe and reach its text with only a keyboard", async ({ page }, { project }) => {
  // Searched for, because other tests can put hundreds of recipes before it.
  // The people are still all there.
  await page.goto("/?q=lentil+soup");
  const line = page.getByRole("main").getByRole("link").filter({ has: page.getByText("Lentil soup", { exact: true }) });
  for (let presses = 0; presses < 600; presses++) {
    await page.keyboard.press("Tab");
    if (await line.evaluate((link) => link === document.activeElement)) break;
  }
  await expect(line).toBeFocused();
  await expect(line).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lentil soup");

  await page.reload();
  // The bar comes first on the screen, so it comes first for the keyboard too.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeFocused();
  await page.keyboard.press("Tab");
  if (isWide(project.name)) {
    await expect(page.getByRole("link", { name: "Skip the contents" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("main").getByRole("link", { name: "Tayta" })).toBeFocused();
  } else {
    await expect(page.getByRole("link", { name: "Back to contents" })).toBeFocused();
  }
});

test("Arabic text reads right to left, and the whole numbered method shows", async ({ page }) => {
  await page.goto("/recipes/6");
  const main = page.getByRole("main");

  await expect(main.getByRole("heading", { level: 1 })).toHaveCSS("direction", "rtl");
  const steps = main.locator("ol > li");
  await expect(steps).toHaveCount(3);
  for (const step of await steps.all()) {
    await expect(step).toBeVisible();
    await expect(step).toHaveCSS("direction", "rtl");
  }
  // The number sits before the text, which is on the right in Arabic.
  await expect(steps.first()).toHaveCSS("padding-right", "40px");
});
