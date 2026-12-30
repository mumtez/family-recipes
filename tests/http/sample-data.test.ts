import { expect, test } from "vitest";
import { request } from "../support/http.ts";

// The test script loads the sample data first, into an empty database, so its people are 1 to 3.
const read = async (path: string) => (await request(path)).text();
const page = (html: string) => /<main id="page".*?<\/main>/s.exec(html)?.[0] ?? "";
const headings = ["Breakfast", "Mains", "Soups", "Salads", "Sides and dips", "Breads", "Sweets", "Drinks"];

test("the sample data fills every category and is plainly marked as sample", async () => {
  const addresses = new Set<string>();
  for (const id of [1, 2, 3]) {
    const html = page(await read(`/people/${id}`));
    expect(html).toContain("Sample story");
    for (const [, address] of html.matchAll(/href="(\/recipes\/\d+)"/g)) addresses.add(address ?? "");
  }
  expect(addresses.size).toBeGreaterThan(8);
  for (const address of addresses) expect(page(await read(address)), address).toContain("Sample");

  const contents = await read("/");
  for (const heading of headings) {
    const section = contents.split(`>${heading}</h2>`)[1]?.split("<h2")[0] ?? "";
    const isSample = [...addresses].some((address) => section.includes(`href="${address}"`));
    expect(isSample, heading).toBe(true);
  }
});
