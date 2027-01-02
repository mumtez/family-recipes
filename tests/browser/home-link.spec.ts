import { expect, test, type Page } from "@playwright/test";
import { createAccount } from "../support/accounts.ts";
import { becomeAdmin, expectAccessible, expectNoSidewaysScroll } from "../support/browser.ts";

const home = (page: Page) => page.getByRole("banner").getByRole("link", { name: "Home" });

async function expectHomeAtTopLeft(page: Page) {
  const link = home(page);
  await expect(link).toBeInViewport({ ratio: 1 });
  const box = (await link.boundingBox())!;
  // The bar is centered on a wide screen, so measure from its own edge.
  const bar = (await page.getByRole("banner").boundingBox())!;
  expect(box.x - bar.x).toBeLessThan(40);
  expect(box.y).toBeLessThan(60);
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await expectNoSidewaysScroll(page);
}

test("Home is at the top left of the admin's pages and leads to the cookbook", async ({ page }) => {
  await becomeAdmin(page);
  const account = await createAccount("member");
  for (const address of ["/admin/accounts", `/admin/accounts/${account.id}`, "/admin/trash", "/second-step"]) {
    await page.goto(address);
    await expectHomeAtTopLeft(page);
    await expectAccessible(page);
  }

  await page.goto("/admin/accounts");
  await page.keyboard.press("Tab");
  await expect(home(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Our Aburustum family recipes");
  await expect(home(page)).toHaveCount(0);
});

test("Home is at the top left of the other pages outside the book", async ({ page }) => {
  for (const address of ["/sign-in", "/invite", "/reset-password", "/no-such-page"]) {
    await page.goto(address);
    await expectHomeAtTopLeft(page);
  }
});

test("pages of the book have no Home, because they have their own way back", async ({ page }) => {
  for (const address of ["/", "/recipes/6", "/people/1"]) {
    await page.goto(address);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(home(page)).toHaveCount(0);
  }
});
