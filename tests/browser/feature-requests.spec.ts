import { expect, test, type Page } from "@playwright/test";
import { becomeAdmin, expectAccessible, expectNoSidewaysScroll, signInBrowser, watchForProblems } from "../support/browser.ts";
import { unique } from "../support/data.ts";

async function look(page: Page, name: string) {
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

test("someone asks for a feature, and the admin marks it as done and deletes it", async ({ page }) => {
  const problems = watchForProblems(page);
  const account = await signInBrowser(page, "member");
  const link = page.getByRole("contentinfo").getByRole("link", { name: "Request a feature" });
  for (const address of ["/", "/recipes/1", "/people/1"]) {
    await page.goto(address);
    await expect(link).toBeVisible();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expectNoSidewaysScroll(page);
  }
  await link.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath("1-footer.png") });

  await link.click();
  await expect(page.getByRole("heading", { name: "Request a feature" })).toBeVisible();
  // On a short page the footer shows without scrolling.
  await expect(link).toBeInViewport({ ratio: 1 });
  const text = unique("A button to print a recipe, please");
  await page.getByLabel("Your request").fill("   ");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Write something first." })).toBeVisible();
  await page.getByLabel("Your request").fill(text);
  await look(page, "2-form");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Your request is sent.")).toBeVisible();
  await expect(page.getByLabel("Your request")).toHaveValue("");
  await look(page, "3-sent");

  await page.context().clearCookies();
  await becomeAdmin(page);
  await page.goto("/admin/accounts");
  await page.getByRole("link", { name: "Feature requests" }).click();
  const line = page.getByRole("listitem").filter({ hasText: text });
  await expect(line).toContainText(account.display_name);
  await line.getByRole("button", { name: "Mark as done" }).click();
  await expect(line).toContainText(", done");
  await expect(line.getByRole("button", { name: "Open again" })).toBeVisible();
  await look(page, "4-admin");
  await line.getByText("Delete", { exact: true }).click();
  await line.getByRole("button", { name: "Delete request" }).click();
  await expect(page.getByText("The request is deleted.")).toBeFocused();
  await expect(line).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("visitors have no footer", async ({ page }) => {
  for (const address of ["/", "/recipes/1", "/sign-in"]) {
    await page.goto(address);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Request a feature" })).toHaveCount(0);
  }
});
