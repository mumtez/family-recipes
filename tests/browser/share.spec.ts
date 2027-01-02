import { expect, test, type Page } from "@playwright/test";
import { becomeAdmin, expectAccessible, expectNoSidewaysScroll, watchForProblems } from "../support/browser.ts";
import { createRecipe } from "../support/data.ts";
import { baseUrl } from "../support/http.ts";

const shareButton = (page: Page) => page.getByRole("main").getByRole("button", { name: "Share" });
const status = (page: Page, text: string) => page.getByRole("main").getByRole("status").filter({ hasText: text });

/** Stands in for the device's share menu, which a test cannot see. It notes what it was given. */
async function giveShareMenu(page: Page, closes: boolean) {
  await page.addInitScript((closes) => {
    const shared: unknown[] = [];
    const share = async (data: unknown) => {
      shared.push(data);
      if (closes) throw new DOMException("Closed", "AbortError");
    };
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    Object.assign(window, { shared });
  }, closes);
}

const withoutShareMenu = (page: Page) =>
  page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));

for (const closes of [false, true]) {
  test(`sharing opens the device's menu with the plain address${closes ? ", and closing it is not a problem" : ""}`, async ({ page }) => {
    const problems = watchForProblems(page);
    await giveShareMenu(page, closes);
    const recipe = await createRecipe();
    await page.goto(`/recipes/${recipe.id}?q=test&sort=rating#comments`);

    await shareButton(page).click();

    await expect
      .poll(() => page.evaluate(() => (window as unknown as { shared: unknown }).shared))
      .toEqual([{ title: recipe.title, url: new URL(`/recipes/${recipe.id}`, baseUrl).href }]);
    await expect(status(page, "Link copied")).toHaveCount(0);
    await expect(page.getByLabel("Link to this recipe")).toHaveCount(0);
    expect(problems).toEqual([]);
  });
}

test("without a share menu, the keyboard copies the link and the page says so", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await withoutShareMenu(page);
  const recipe = await createRecipe();
  await page.goto(`/recipes/${recipe.id}?sort=rating`);

  await shareButton(page).press("Enter");

  await expect(status(page, "Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(`/recipes/${recipe.id}`, baseUrl).href);
  const box = await shareButton(page).boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
});

test("when copying is blocked, the link is there to select", async ({ page }) => {
  await withoutShareMenu(page);
  await page.addInitScript(() => {
    const writeText = () => Promise.reject(new DOMException("Blocked", "NotAllowedError"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  });
  const recipe = await createRecipe();
  await page.goto(`/recipes/${recipe.id}`);

  await shareButton(page).click();

  await expect(status(page, "could not be copied")).toBeVisible();
  const link = page.getByLabel("Link to this recipe");
  await expect(link).toHaveValue(new URL(`/recipes/${recipe.id}`, baseUrl).href);
  await link.focus();
  expect(await page.evaluate(() => String(window.getSelection()))).toContain(`/recipes/${recipe.id}`);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
});

test("a draft has no share button, and a printed recipe does not show it", async ({ page }) => {
  await becomeAdmin(page);
  const draft = await createRecipe({ status: "draft" });
  await page.goto(`/recipes/${draft.id}`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("link", { name: "Finish this draft" })).toBeVisible();
  await expect(shareButton(page)).toHaveCount(0);

  const recipe = await createRecipe();
  await page.goto(`/recipes/${recipe.id}`);
  await expect(shareButton(page)).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(shareButton(page)).toBeHidden();
});
