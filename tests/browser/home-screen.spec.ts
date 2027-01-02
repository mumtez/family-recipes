import { expect, test, type Page } from "@playwright/test";
import { becomeAdmin, expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { createRecipe, db, unique } from "../support/data.ts";
import { startSecondSite } from "../support/second-site.ts";

/** What someone sees while the site runs on a copy of a table that lacks every column. */
async function siteWithBroken(table: string) {
  const schema = unique("broken").replaceAll(" ", "_");
  await db.query(`CREATE SCHEMA ${schema}`);
  await db.query(`CREATE TABLE ${schema}.${table} ()`);
  await db.query(`GRANT USAGE ON SCHEMA ${schema} TO PUBLIC`);
  return startSecondSite(schema);
}

async function expectWayOut(page: Page) {
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
  const home = page.getByRole("link", { name: "Go to the recipes" });
  for (const control of [home, page.getByRole("button", { name: "Try again" })]) {
    await expect(control).toBeInViewport({ ratio: 1 });
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await expect(home).toHaveAttribute("href", "/");
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
}

test("the browser accepts the manifest and its icons", async ({ page }) => {
  const problems = watchForProblems(page);
  await page.goto("/");
  const devtools = await page.context().newCDPSession(page);

  const manifest = await devtools.send("Page.getAppManifest");

  expect(manifest.errors).toEqual([]);
  expect(JSON.parse(manifest.data ?? "")).toMatchObject({ short_name: "Recipes", display: "standalone", start_url: "/" });
  expect((await devtools.send("Page.getInstallabilityErrors")).installabilityErrors).toEqual([]);
  expect(problems).toEqual([]);
});

test("nothing is under the notch or the home indicator", async ({ page }, { project }) => {
  await signInBrowser(page, "member");
  const recipe = await createRecipe();
  const devtools = await page.context().newCDPSession(page);
  // As an iPhone has them, upright and on its side.
  const upright = { top: 59, bottom: 34, left: 0, right: 0 };
  const sideways = { top: 0, bottom: 21, left: 59, right: 59 };
  const isPhone = project.name === "phone";
  for (const [size, insets] of [
    [{ width: 393, height: 852 }, upright],
    [{ width: 852, height: 393 }, sideways],
    [{ width: 956, height: 440 }, sideways],
  ] as const) {
    if (!isPhone && size.width < 900) continue;
    await page.setViewportSize(size);
    await devtools.send("Emulation.setSafeAreaInsetsOverride", { insets });
    for (const address of ["/", `/recipes/${recipe.id}`, "/request-a-feature"]) {
      await page.goto(address);
      const safe = { right: size.width - insets.right, bottom: size.height - insets.bottom };
      const expectClear = async () => {
        for (const control of await page.getByRole("banner").locator("a, button").all()) {
          const box = (await control.boundingBox())!;
          expect(box.y).toBeGreaterThanOrEqual(insets.top);
          expect(box.x).toBeGreaterThanOrEqual(insets.left);
          expect(box.x + box.width).toBeLessThanOrEqual(safe.right);
        }
      };
      await expectClear();
      const heading = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
      expect(heading.x).toBeGreaterThanOrEqual(insets.left);
      await expectNoSidewaysScroll(page);
      await page.screenshot({ path: test.info().outputPath(`${size.width}${address.replaceAll("/", "-")}.png`) });

      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const sheet = (await page.locator("footer, .book").last().boundingBox())!;
      expect(sheet.y + sheet.height).toBeLessThanOrEqual(safe.bottom + 1);
    }
  }
});

test("only the app on a home screen does not bounce, on a short and a long page", async ({ page }) => {
  const short = await createRecipe({ ingredients: ["Salt"], steps: ["Stir."] });
  const long = await createRecipe({ steps: Array.from({ length: 60 }, (_, index) => `Stir ${index + 1} times.`) });
  const pastTheEnds = () =>
    page.evaluate(() =>
      [document.documentElement, document.querySelector("[aria-label=Contents]")!].map(
        (scroller) => getComputedStyle(scroller).overscrollBehaviorY,
      ),
    );
  // A test cannot open the site from a home screen, so this makes the rules for that count here too.
  const applyHomeScreenRules = () =>
    page.evaluate(() => {
      for (const sheet of document.styleSheets) {
        for (const rule of sheet.cssRules) {
          if (rule instanceof CSSMediaRule && rule.conditionText === "(display-mode: standalone)") rule.media.mediaText = "all";
        }
      }
    });

  for (const recipe of [short, long]) {
    await page.goto(`/recipes/${recipe.id}`);
    await page.waitForLoadState("networkidle");
    expect(await pastTheEnds()).toEqual(["auto", "auto"]);
    await applyHomeScreenRules();
    expect(await pastTheEnds()).toEqual(["none", "none"]);
    // The page still scrolls to its end.
    await page.mouse.move(page.viewportSize()!.width - 100, 400);
    await page.mouse.wheel(0, 20_000);
    await expect(page.getByRole("heading", { name: "Comments" })).toBeInViewport();
  }
});

test("a page that fails has a way back", async ({ page }) => {
  await page.goto(`${await siteWithBroken("recipes")}/recipes/1`);

  await expectWayOut(page);
  await expect(page.getByRole("banner")).toBeVisible();
});

test("there is a way back even when the bar at the top fails", async ({ page }) => {
  await becomeAdmin(page);
  await page.goto(`${await siteWithBroken("sessions")}/`);

  await expectWayOut(page);
  await expect(page.getByRole("banner")).toHaveCount(0);
});

test("no page leaves someone without a way back, and no field makes an iPhone zoom in", async ({ page }) => {
  const account = await becomeAdmin(page);
  const recipe = await createRecipe();
  const addresses = [
    `/recipes/${recipe.id}`,
    "/recipes/new",
    `/recipes/${recipe.id}/edit`,
    `/recipes/${recipe.id}/photos`,
    `/recipes/${recipe.id}/versions`,
    `/people/${recipe.person_id}`,
    `/people/${recipe.person_id}/edit`,
    `/people/${recipe.person_id}/photo`,
    "/recipes/999999",
    "/admin/accounts",
    `/admin/accounts/${account.id}`,
    "/admin/trash",
    "/admin/feature-requests",
    "/request-a-feature",
    "/second-step",
    "/invite",
    "/reset-password",
  ];
  for (const address of ["/", ...addresses]) {
    await page.goto(address);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (address !== "/") await expect(page.locator('a[href="/"]:visible').first(), address).toBeVisible();
    // Safari zooms in on a field with smaller text, and does not zoom out again.
    const sizes = await page
      .locator("input:not([type=hidden], [type=checkbox], [type=radio], [type=file]), select, textarea")
      .evaluateAll((fields) => fields.map((field) => parseFloat(getComputedStyle(field).fontSize)));
    for (const size of sizes) expect(size, address).toBeGreaterThanOrEqual(16);
  }
});
