import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { createPerson, createRecipe, unique } from "../support/data.ts";
import { jpeg, phoneHeic, phoneJpeg } from "../support/pictures.ts";

const press = (page: Page, button: string | RegExp) => page.getByRole("button", { name: button }).click();
const cards = (page: Page) => page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("img") });

async function look(page: Page, name: string) {
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  // Photos far down the page load only when they are near.
  for (const image of await page.getByRole("main").getByRole("img").all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  }
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test("a contributor adds several photos at once, and sees which failed and why", async ({ page }) => {
  const problems = watchForProblems(page);
  const { id: accountId } = await signInBrowser(page, "contributor");
  const recipe = await createRecipe({ entered_by: accountId, title: unique("Mujadara"), description: "A sample story.", arabic_title: "مجدرة" });
  await page.goto(`/recipes/${recipe.id}`);
  await page.getByRole("link", { name: "Add photos" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Photos");
  await expect(page.getByText("They are added as soon as you choose them.")).toBeVisible();
  await look(page, "1-empty");

  await page.getByLabel("Add photos").setInputFiles([
    { name: "wide.jpg", mimeType: "image/jpeg", buffer: await jpeg(2400, 1600) },
    { name: "phone.heic", mimeType: "image/heic", buffer: phoneHeic() },
    { name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("just some words") },
    { name: `${"long".repeat(40)}.jpg`, mimeType: "image/jpeg", buffer: Buffer.alloc(15 * 1024 * 1024 + 1) },
    { name: "phone.jpg", mimeType: "image/jpeg", buffer: await phoneJpeg() },
  ]);
  await expect(page.getByText("3 added. 2 not added.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("The site cannot read this file.")).toBeVisible();
  await expect(page.getByText("This file is larger than 15 MB.")).toBeVisible();
  await expect(cards(page)).toHaveCount(3);
  await look(page, "2-added");
  for (const control of await page.getByRole("main").locator("button:visible, summary, input:visible, a:visible").all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole("button", { name: "Clear" }).first().click();
  await expect(page.getByText("The site cannot read this file.")).toHaveCount(0);
  await expect(page.getByLabel("Add photos")).toBeFocused();
  // The browser reports refused uploads by itself.
  expect(problems.filter((problem) => !problem.includes("415"))).toEqual([]);
});

test("order, captions and removal work with the keyboard alone", async ({ page }) => {
  const problems = watchForProblems(page);
  const { id: accountId } = await signInBrowser(page, "contributor");
  const recipe = await createRecipe({ entered_by: accountId, description: "A sample story." });
  await page.goto(`/recipes/${recipe.id}/photos`);
  await page.getByLabel("Add photos").setInputFiles([
    { name: "a.jpg", mimeType: "image/jpeg", buffer: await jpeg(900, 600) },
    { name: "b.jpg", mimeType: "image/jpeg", buffer: await jpeg(600, 800) },
    { name: "c.jpg", mimeType: "image/jpeg", buffer: await jpeg(600, 600) },
  ]);
  await expect(page.getByText("3 added.")).toBeVisible({ timeout: 20_000 });
  // They appear once the page has caught up, a moment after they are saved.
  await expect(cards(page)).toHaveCount(3);
  const sources = () => cards(page).getByRole("img").evaluateAll((all) => all.map((each) => each.getAttribute("src")));
  const [a, b, c] = await sources();

  await page.getByRole("button", { name: "Move earlier: photo 3" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("This is photo 2 now.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Move earlier: photo 2" })).toBeFocused();
  expect(await sources()).toEqual([a, c, b]);
  await page.keyboard.press("Enter");
  await expect(page.getByText("This is the main photo now.")).toBeVisible();
  // There is nothing earlier, so the keyboard stays with the photo.
  await expect(page.getByRole("button", { name: "Move later: main photo" })).toBeFocused();
  expect(await sources()).toEqual([c, a, b]);

  const caption = cards(page).first().getByLabel("Caption");
  await caption.fill("تيتا في المطبخ");
  await page.keyboard.press("Enter");
  await expect(page.getByText("The caption is saved.")).toBeVisible();
  await expect(caption).toHaveValue("تيتا في المطبخ");
  await expect(caption).toHaveCSS("direction", "rtl");

  await cards(page).nth(1).getByText("Remove", { exact: true }).click();
  await look(page, "1-changed");
  await cards(page).nth(1).getByRole("button", { name: "Remove photo" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("The photo is removed.")).toBeFocused();
  expect(await sources()).toEqual([c, b]);

  await page.getByRole("main").getByRole("link", { name: recipe.title }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(recipe.title);
  await expect(page.getByRole("img", { name: "تيتا في المطبخ" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "More photos" })).toBeVisible();
  await look(page, "2-recipe");
  expect(problems).toEqual([]);
});

test("a photo that is lost on the way can be sent again", async ({ page }) => {
  const { id: accountId } = await signInBrowser(page, "contributor");
  const recipe = await createRecipe({ entered_by: accountId });
  await page.goto(`/recipes/${recipe.id}/photos`);
  await page.route("**/photos/upload", (route) => route.abort(), { times: 1 });
  await page.getByLabel("Add photos").setInputFiles([
    { name: "a.jpg", mimeType: "image/jpeg", buffer: await jpeg() },
    { name: "b.jpg", mimeType: "image/jpeg", buffer: await jpeg() },
  ]);
  await expect(page.getByText("1 added. 1 not added.")).toBeVisible();
  await expect(page.getByText("The connection was lost. Try again.")).toBeVisible();
  await look(page, "lost");

  await press(page, "Try again");

  await expect(page.getByText("2 added.")).toBeVisible();
  await expect(cards(page)).toHaveCount(2);
});

test("someone signed out while choosing photos is told so, and can go on after signing in", async ({ page, context }) => {
  const { id: accountId } = await signInBrowser(page, "contributor");
  const recipe = await createRecipe({ entered_by: accountId });
  await page.goto(`/recipes/${recipe.id}/photos`);
  const cookies = await context.cookies();
  await context.clearCookies();
  await page.getByLabel("Add photos").setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer: await jpeg() });
  await expect(page.getByText("You are signed out.")).toBeVisible();
  await context.addCookies(cookies);
  await press(page, "Try again");
  await expect(page.getByText("1 added.")).toBeVisible();
});

test("a person's photo shows on their page", async ({ page }) => {
  const problems = watchForProblems(page);
  const { id: accountId } = await signInBrowser(page, "contributor");
  const person = await createPerson({ name: unique("Teta"), arabic_name: "تيتا", relation: "Sample grandmother", story: "A sample story." });
  await createRecipe({ entered_by: accountId, person_id: person.id });
  await page.goto(`/people/${person.id}`);
  await page.getByRole("link", { name: "Add a photo" }).click();
  await page.getByLabel("Add a photo").setInputFiles({ name: "teta.jpg", mimeType: "image/jpeg", buffer: await jpeg(900, 1200) });
  await expect(page.getByRole("img", { name: person.name })).toBeVisible({ timeout: 15_000 });
  await look(page, "1-form");
  await page.getByRole("main").getByRole("link", { name: person.name }).click();
  await expect(page.getByRole("link", { name: "Change photo" })).toBeVisible();
  await look(page, "2-person");
  expect(problems).toEqual([]);
});

test.describe("before scripts load", () => {
  test.use({ javaScriptEnabled: false });

  test("one photo at a time can be added, captioned, moved and removed", async ({ page }) => {
    const { id: accountId } = await signInBrowser(page, "contributor");
    const recipe = await createRecipe({ entered_by: accountId });
    await page.goto(`/recipes/${recipe.id}/photos`);
    const add = async (name: string, buffer: Buffer) => {
      await page.getByLabel("Add photos").setInputFiles({ name, mimeType: "image/jpeg", buffer });
      await page.getByRole("button", { name: "Add photo", exact: true }).click();
    };
    await add("notes.jpg", Buffer.from("just some words"));
    await expect(page.getByText("The site cannot read this file.")).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("refused.png"), fullPage: true });
    // Far too large, so that it is refused while the browser is still sending.
    await add("huge.jpg", Buffer.alloc(40 * 1024 * 1024));
    await expect(page.getByText("This file is larger than 15 MB.")).toBeVisible();
    await add("a.jpg", await jpeg());
    await expect(cards(page)).toHaveCount(1);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await add("b.jpg", await jpeg(400, 300));
    await expect(cards(page)).toHaveCount(2);

    await press(page, "Make main photo");
    await expect(page.getByText("This is the main photo now.")).toBeVisible();
    await cards(page).first().getByLabel("Caption").fill("Sample caption");
    await cards(page).first().getByRole("button", { name: "Save caption" }).click();
    await expect(cards(page).first().getByLabel("Caption")).toHaveValue("Sample caption");
    await cards(page).nth(1).getByText("Remove", { exact: true }).click();
    await cards(page).nth(1).getByRole("button", { name: "Remove photo" }).click();
    await expect(page.getByText("The photo is removed.")).toBeVisible();
    await expect(cards(page)).toHaveCount(1);
  });
});
