import { expect, test, type Page } from "@playwright/test";
import { createAccount } from "../support/accounts.ts";
import { becomeAdmin, expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { createPerson, createRecipe, db, unique } from "../support/data.ts";
import { createMeal } from "../support/meals.ts";
import { jpeg } from "../support/pictures.ts";

const tabs = (page: Page) => page.getByRole("navigation", { name: "Parts of the site" });
const main = (page: Page) => page.getByRole("main");

async function look(page: Page, name: string) {
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  for (const image of await main(page).getByRole("img").all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

async function expectLargeControls(page: Page) {
  const controls = page.locator("header a, main button:visible, main summary, main select, main label:has(input), main a:visible");
  // Measured in one go: the form lists every account, and asking for each one apart takes longer than a test may.
  const sizes = await controls.evaluateAll((all) =>
    all.map((control) => ({ text: control.textContent, height: control.getBoundingClientRect().height })),
  );
  expect(sizes).not.toEqual([]);
  expect(sizes.filter(({ height }) => height < 44)).toEqual([]);
}

test("a member posts a meal with recipes, a chef, who was there and photos", async ({ page }) => {
  const problems = watchForProblems(page);
  const person = await createPerson({ name: unique("Teta") });
  const [rice, bread] = [
    await createRecipe({ person_id: person.id, title: unique("Mujadara") }),
    await createRecipe({ person_id: person.id, title: unique("خبز") }),
  ];
  const chef = await createAccount();
  const me = await signInBrowser(page, "member");
  await tabs(page).getByRole("link", { name: "Meals" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meals");
  await expect(tabs(page).getByRole("link", { name: "Meals" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Add a meal" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add a meal");

  const there = page.getByRole("group", { name: "Who was there" });
  await expect(there.getByLabel(me.display_name)).toBeChecked();
  await there.getByLabel(chef.display_name).check();
  await page.getByLabel("Name (optional)").fill("غداء العيد");
  await expect(page.getByLabel("Name (optional)")).toHaveCSS("direction", "rtl");
  await page.getByLabel("Recipe 1", { exact: true }).selectOption({ label: `${rice.title}, from ${person.name}` });
  await page.getByLabel("Chef of recipe 1").selectOption({ label: chef.display_name });
  await page.getByRole("button", { name: "Add another recipe" }).click();
  await expect(page.getByLabel("Recipe 2", { exact: true })).toBeFocused();
  await page.getByLabel("Recipe 2", { exact: true }).selectOption({ label: `${bread.title}, from ${person.name}` });

  // Nothing of it is lost when the day is missing.
  await page.getByRole("button", { name: "Post meal" }).click();
  await expect(page.getByText("Choose the day of the meal.")).toBeVisible();
  await expect(page.getByLabel("Day")).toBeFocused();
  await expect(page.getByLabel("Recipe 1", { exact: true })).toHaveValue(String(rice.id));
  await expect(page.getByLabel("Chef of recipe 1")).toHaveValue(String(chef.id));
  await expect(page.getByLabel("Recipe 2", { exact: true })).toHaveValue(String(bread.id));
  await expect(there.getByLabel(chef.display_name)).toBeChecked();
  await expect(there.getByLabel(me.display_name)).toBeChecked();
  await look(page, "1-refused");
  await expectLargeControls(page);
  await page.getByLabel("Day").fill("2026-01-02");
  await page.getByRole("button", { name: "Post meal" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Photos");
  await page.getByLabel("Add photos").setInputFiles([
    { name: "table.jpg", mimeType: "image/jpeg", buffer: await jpeg(1600, 1200) },
    { name: "plate.jpg", mimeType: "image/jpeg", buffer: await jpeg(900, 1200) },
  ]);
  await expect(page.getByText("2 added.")).toBeVisible({ timeout: 20_000 });
  await look(page, "2-photos");
  await expectLargeControls(page);
  await page.getByRole("link", { name: "See the meal" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("غداء العيد");
  await expect(page.getByText("Friday, January 2, 2026")).toBeVisible();
  await expect(main(page).getByRole("img")).toHaveCount(2);
  await expect(page.getByRole("region", { name: "What we ate" })).toContainText(`Chef: ${chef.display_name}`);
  await expect(page.getByRole("region", { name: "Who was there" })).toContainText(me.display_name);
  await page.getByLabel("Add a comment").fill("Sample comment");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("Your comment is added.")).toBeVisible();
  await look(page, "3-meal");
  await expectLargeControls(page);

  await page.getByRole("link", { name: rice.title }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(rice.title);
  await expect(tabs(page).getByRole("link", { name: "Recipes" })).toHaveAttribute("aria-current", "true");
  expect(problems).toEqual([]);
});

test("the list shows meals with and without a photo or a name, and the whole card opens one", async ({ page }) => {
  const me = await signInBrowser(page, "member");
  const recipe = await createRecipe({ title: unique("Mujadara") });
  const name = unique("Long lunch");
  await createMeal({ account_id: me.id, eaten_on: "2026-06-02" });
  const meal = await createMeal({ account_id: me.id, eaten_on: "2026-06-03", name, recipes: [recipe], tagged: [me] });
  await createMeal({ account_id: me.id, eaten_on: "2026-06-04", name: "long".repeat(25) });
  await page.goto(`/meals/${meal.id}/photos`);
  await page.getByLabel("Add photos").setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer: await jpeg(900, 1200) });
  await expect(page.getByText("1 added.")).toBeVisible({ timeout: 20_000 });

  await page.goto("/meals");
  await look(page, "list");
  await expectLargeControls(page);
  const card = main(page).getByRole("listitem").filter({ hasText: name });
  await expect(card).toContainText(`Recipes: ${recipe.title}`);
  await expect(card).toContainText(`With: ${me.display_name}`);
  await card.click({ position: { x: 40, y: 40 } });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
});

test("a meal is changed and deleted with the keyboard alone", async ({ page }) => {
  const me = await signInBrowser(page, "member");
  const recipe = await createRecipe();
  const meal = await createMeal({ account_id: me.id, recipes: [recipe], tagged: [me] });
  await page.goto(`/meals/${meal.id}`);
  await page.getByRole("link", { name: "Edit this meal" }).press("Enter");

  await expect(page.getByLabel("Recipe 1", { exact: true })).toHaveValue(String(recipe.id));
  await page.getByLabel(me.display_name).press("Space");
  await page.getByLabel("Name (optional)").fill("Better name");
  await look(page, "edit");
  await page.getByLabel("Name (optional)").press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Better name");
  await expect(page.getByRole("region", { name: "Who was there" })).toHaveCount(0);

  await page.getByRole("link", { name: "Edit this meal" }).press("Enter");
  await page.locator("summary").press("Enter");
  await page.getByRole("button", { name: "Delete for good" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Meals");
});

test("someone whose session ended while filling in the form keeps everything", async ({ page }) => {
  const me = await signInBrowser(page, "member");
  await page.goto("/meals/new");
  await page.getByLabel("Day").fill("2026-01-02");
  await page.getByLabel("Name (optional)").fill("Sample meal");
  await page.context().clearCookies();

  await page.getByRole("button", { name: "Post meal" }).click();

  await expect(page.getByText("Not saved: you are signed out.")).toBeVisible();
  await expect(page.getByLabel("Day")).toHaveValue("2026-01-02");
  await expect(page.getByLabel("Name (optional)")).toHaveValue("Sample meal");
  await expect(page.getByLabel(me.display_name)).toBeChecked();
});

test("the tabs are for people who are signed in, beside the recipes and meals only", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(tabs(page)).toHaveCount(0);

  await becomeAdmin(page);
  for (const address of ["/", "/recipes/6", "/people/1", "/meals", "/meals/new"]) {
    await page.goto(address);
    await expect(tabs(page)).toBeVisible();
    await expect(page.getByRole("banner").getByRole("link", { name: "Home" })).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/meals");
  await expectNoSidewaysScroll(page);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
  await page.goto("/admin/accounts");
  await expect(tabs(page)).toHaveCount(0);
});

for (const role of ["admin", "member"] as const) {
  test(`a long name leaves the way out and the tabs of ${role === "admin" ? "an admin" : "a member"} inside the bar`, async ({ page }) => {
    const account = role === "admin" ? await becomeAdmin(page) : await signInBrowser(page, role);
    await db.query("UPDATE accounts SET display_name = $1 WHERE id = $2", ["Sample name ".repeat(5).trim(), account.id]);
    const bar = page.getByRole("banner");
    const width = page.viewportSize()!.width;
    for (const address of ["/", "/meals", role === "admin" ? "/admin/accounts" : "/request-a-feature"]) {
      await page.goto(address);
      for (const size of width < 900 ? [320, width] : [width]) {
        await page.setViewportSize({ width: size, height: 844 });
        await expectNoSidewaysScroll(page);
        const room = (await bar.boundingBox())!;
        const inside = [bar.getByRole("button", { name: "Sign out" }), ...(await bar.getByRole("link").all())];
        for (const control of inside) {
          const box = (await control.boundingBox())!;
          const where = `${await control.innerText()} on ${address} at ${size}`;
          expect(box.y, where).toBeGreaterThanOrEqual(room.y);
          expect(box.y + box.height, where).toBeLessThanOrEqual(room.y + room.height);
          expect(box.x, where).toBeGreaterThanOrEqual(room.x);
          expect(box.x + box.width, where).toBeLessThanOrEqual(room.x + room.width);
        }
      }
      await page.screenshot({ path: test.info().outputPath(`bar-${address.replaceAll("/", "-")}.png`) });
    }
  });
}

test.describe("before scripts load", () => {
  test.use({ javaScriptEnabled: false });

  test("a member posts a meal with two recipes and a photo", async ({ page }) => {
    const [first, second] = [await createRecipe(), await createRecipe()];
    await signInBrowser(page, "member");
    await page.goto("/meals/new");
    await page.getByLabel("Day").fill("2026-01-02");
    await page.getByLabel("Recipe 1", { exact: true }).selectOption(String(first.id));
    await page.getByRole("button", { name: "Add another recipe" }).click();
    await expect(page.getByLabel("Recipe 1", { exact: true })).toHaveValue(String(first.id));
    await page.getByLabel("Recipe 2", { exact: true }).selectOption(String(second.id));
    // Enter posts the meal. It does not press the button that adds a line.
    await page.getByLabel("Name (optional)").press("Enter");

    await page.getByLabel("Add photos").setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer: await jpeg() });
    await page.getByRole("button", { name: "Add photo", exact: true }).click();
    await page.getByRole("link", { name: "See the meal" }).click();

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Friday, January 2, 2026");
    await expect(main(page).getByRole("img")).toHaveCount(1);
    await expect(page.getByRole("link", { name: second.title })).toBeVisible();
  });
});
