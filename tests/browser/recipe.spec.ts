import { expect, test } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScroll, watchForProblems } from "../support/browser.ts";
import { createRecipe } from "../support/data.ts";

test("a recipe page loads its scripts, styles and Arabic font under the strict policy", async ({ page }, { project }) => {
  const problems = watchForProblems(page);

  const response = await page.goto("/recipes/1");
  await page.waitForLoadState("networkidle");

  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mujadara");
  await expect(page.getByRole("main").getByText("مجدرة")).toHaveCSS("direction", "rtl");
  // Gray-green beside the white sheet, where there is room beside it.
  const body = project.name === "phone" ? "rgb(253, 254, 252)" : "rgb(233, 237, 230)";
  await expect(page.locator("body")).toHaveCSS("background-color", body);
  const fonts = await page.evaluate(() =>
    [...document.fonts].filter((font) => font.status === "loaded").map((font) => font.family),
  );
  expect(fonts.join()).toContain("Source Serif 4");
  expect(fonts.join()).toContain("Amiri");
  // Next's scripts ran, so the policy let them.
  expect(await page.evaluate(() => "next" in window)).toBe(true);
  expect(problems).toEqual([]);

  await expectAccessible(page);
});

test("a recipe with long words, Arabic lines and few details fits the screen", async ({ page }) => {
  const recipe = await createRecipe({
    title: "Averyverylongunbrokenrecipetitlethatdoesnotfit",
    ingredients: ["كوب عدس", "Salt"],
    steps: ["اسلق العدس حتى ينضج.", "Serve."],
  });

  await page.goto(`/recipes/${recipe.id}`);

  await expect(page.getByText("كوب عدس")).toHaveCSS("direction", "rtl");
  await expectNoSidewaysScroll(page);
});

test("a missing page says so and offers a way back", async ({ page }) => {
  await page.goto("/recipes/missing");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  await expect(page.getByRole("link", { name: "Go to the recipes" })).toBeVisible();
});
