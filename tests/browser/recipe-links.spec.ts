import { expect, test } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { createPerson, createRecipe, unique } from "../support/data.ts";

test("a contributor adds links, corrects one and sees them on the recipe", async ({ page }) => {
  const problems = watchForProblems(page);
  const person = await createPerson({ name: unique("Teta") });
  await signInBrowser(page, "contributor");
  await page.goto("/recipes/new");
  await page.getByLabel("Title", { exact: true }).fill(unique("Linked bread"));
  await page.getByLabel("From", { exact: true }).selectOption(person.name);
  const links = page.getByLabel("Links (optional)");
  await links.fill("Shaping the dough https://example.com/video\nMy other video");
  await page.getByLabel("Ingredients").fill("Flour");
  await page.getByLabel("Method").fill("Bake.");
  await page.getByRole("button", { name: "Publish" }).click();

  await expect(page.getByText("Line 2 needs an address")).toBeVisible();
  await expect(links).toBeFocused();
  await expect(links).toHaveValue("Shaping the dough https://example.com/video\nMy other video");
  await expectAccessible(page);
  await links.fill("Shaping the dough https://example.com/video\nhttps://example.org/other");
  await page.getByRole("button", { name: "Publish" }).click();

  const list = page.getByRole("list", { name: "Links" });
  await expect(list.getByRole("listitem")).toHaveText(["Shaping the doughexample.com", "example.org"]);
  for (const link of await list.getByRole("link").all()) {
    const box = await link.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.width).toBeGreaterThanOrEqual(44);
  }
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
  expect(problems).toEqual([]);
});

test("a link opens in a new tab and leaves the recipe open, and prints with its address", async ({ page, context }) => {
  await context.route("https://example.com/**", (route) => route.fulfill({ body: "A video", contentType: "text/html" }));
  const recipe = await createRecipe({
    description: "The dough is soft.",
    links: ["Shaping the dough https://example.com/video", `${"Averylongname".repeat(9)} https://example.com/${"long".repeat(40)}`],
  });
  await page.goto(`/recipes/${recipe.id}`);
  await expectNoSidewaysScroll(page);

  const opened = context.waitForEvent("page");
  await page.getByRole("link", { name: "Shaping the dough" }).click();
  const tab = await opened;
  await expect(tab.getByText("A video")).toBeVisible();
  expect(await tab.evaluate(() => [window.opener, document.referrer])).toEqual([null, ""]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(recipe.title);

  await page.emulateMedia({ media: "print" });
  const printed = await page
    .getByRole("link", { name: "Shaping the dough" })
    .evaluate((link) => getComputedStyle(link, "::after").content);
  expect(printed).toContain("https://example.com/video");
});
