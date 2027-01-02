import { expect, test } from "vitest";
import { request } from "../support/http.ts";

type Manifest = { name: string; short_name: string; start_url: string; display: string; icons: { src: string; sizes: string }[] };

/** The size a PNG says it has, and whether it has an alpha channel, which iOS would fill with black. */
async function picture(address: string) {
  const response = await request(address);
  expect(response.status, address).toBe(200);
  expect(response.headers.get("Content-Type")).toBe("image/png");
  const bytes = Buffer.from(await response.arrayBuffer());
  return { size: `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`, hasAlpha: [4, 6].includes(bytes[25] ?? 0) };
}

test("a visitor's phone gets a name, an icon and a page without browser buttons", async () => {
  const html = await (await request("/")).text();
  const linked = (rel: string) => new RegExp(`<link rel="${rel}" href="([^"]+)"`).exec(html)?.[1] ?? `no ${rel}`;

  expect(html).toContain('<meta name="apple-mobile-web-app-title" content="Recipes"/>');
  expect(html).toContain("viewport-fit=cover");
  expect(await picture(linked("apple-touch-icon"))).toEqual({ size: "180x180", hasAlpha: false });

  const response = await request(linked("manifest"));
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  const manifest = (await response.json()) as Manifest;
  expect(manifest).toMatchObject({
    name: "Our Aburustum family recipes",
    short_name: "Recipes",
    start_url: "/",
    display: "standalone",
  });
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual(["192x192", "512x512", "512x512"]);
  for (const icon of manifest.icons) {
    expect(await picture(icon.src)).toEqual({ size: icon.sizes, hasAlpha: false });
  }
});
