import sharp from "sharp";
import { expect, test } from "vitest";
import { signInAs } from "../support/accounts.ts";
import { createRecipe } from "../support/data.ts";
import { baseUrl, request } from "../support/http.ts";
import { openPhoto, photosOn, uploadTo } from "../support/photos.ts";
import { cameraName, jpeg, look, phoneHeic, phoneJpeg, picture } from "../support/pictures.ts";

const LIMIT = 15 * 1024 * 1024;

async function contributorWithRecipe(values: Parameters<typeof createRecipe>[0] = {}) {
  const { account, headers } = await signInAs("contributor");
  const recipe = await createRecipe({ ...values, entered_by: account.id });
  return { account, headers, recipe };
}

test.each([
  ["JPEG", jpeg],
  ["PNG", picture],
  ["WebP", async () => sharp(await picture()).webp().toBuffer()],
  ["JPEG that a phone saved on its side", phoneJpeg],
  ["HEIC that a phone saved on its side", async () => phoneHeic()],
])("a %s shows up on the recipe the right way up, with no notes in it", async (_name, make) => {
  const { headers, recipe } = await contributorWithRecipe();
  const original = await make();

  expect(await uploadTo(recipe, original, headers, "IMG_1.txt")).toEqual({ status: 200, problem: undefined });

  const [photo] = await photosOn(`/recipes/${recipe.id}`);
  expect(photo?.alt).toBe(recipe.title);
  for (const size of [480, 960, 1920]) {
    const { status, headers: sent, file } = await openPhoto(photo?.id, size);
    expect(status).toBe(200);
    expect(sent.get("Content-Type")).toBe("image/webp");
    expect(sent.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await look(file)).toEqual({ width: 300, height: 400, top: "red", bottom: "blue" });
    const { exif, xmp, iptc, icc, orientation, format } = await sharp(file).metadata();
    expect({ exif, xmp, iptc, icc, orientation, format }).toEqual({ format: "webp" });
    expect(file.includes(cameraName)).toBe(false);
    expect(file.includes("GPS")).toBe(false);
  }
});

test("the test photos do carry a location, so the test above means something", async () => {
  for (const file of [await phoneJpeg(), phoneHeic()]) {
    expect(file.includes(cameraName)).toBe(true);
    // The tag that points to the location, 0x8825, in either order of bytes.
    const notes = file.toString("latin1");
    expect(notes.includes("\x88\x25") || notes.includes("\x25\x88")).toBe(true);
  }
});

test("a large photo is kept in three smaller sizes", async () => {
  const { headers, recipe } = await contributorWithRecipe();
  await uploadTo(recipe, await jpeg(3000, 4000), headers);

  const [photo] = await photosOn(`/recipes/${recipe.id}`);
  for (const [size, width] of [[480, 360], [960, 720], [1920, 1440]] as const) {
    expect(await look((await openPhoto(photo?.id, size)).file)).toEqual({ width, height: size, top: "red", bottom: "blue" });
  }
  expect((await openPhoto(photo?.id, 4000)).status).toBe(404);
});

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>';
const frames = async () => {
  const frame = { create: { width: 20, height: 20, channels: 3, background: "red" } } as const;
  const other = { create: { ...frame.create, background: "blue" } } as const;
  return sharp([await sharp(frame).png().toBuffer(), await sharp(other).png().toBuffer()], { join: { animated: true } });
};
const cut = (file: Buffer) => file.subarray(0, Math.floor(file.length * 0.6));
const flat = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "red" }, limitInputPixels: false });

test.each<[string, () => Promise<Buffer> | Buffer, number, string]>([
  ["text file with a photo's name", () => Buffer.from("just some words"), 415, "not-a-photo"],
  ["SVG", () => Buffer.from(svg), 415, "not-a-photo"],
  ["web page", () => Buffer.from("<!doctype html><script>alert(1)</script>"), 415, "not-a-photo"],
  ["GIF", async () => (await frames()).gif().toBuffer(), 415, "not-a-photo"],
  ["TIFF", async () => sharp(await picture()).tiff().toBuffer(), 415, "not-a-photo"],
  ["AVIF", async () => sharp(await picture()).avif().toBuffer(), 415, "not-a-photo"],
  ["animated WebP", async () => (await frames()).webp().toBuffer(), 422, "moving"],
  ["JPEG cut short", async () => cut(await jpeg(1200, 1600)), 422, "damaged"],
  ["PNG cut short", async () => cut(await picture()), 422, "damaged"],
  ["HEIC cut short", () => cut(phoneHeic()), 422, "damaged"],
  ["file that only starts like a JPEG", () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(svg)]), 422, "damaged"],
  ["file that only starts like a HEIC", () => Buffer.concat([phoneHeic().subarray(0, 60), Buffer.alloc(900, 0x5a)]), 422, "damaged"],
  ["small file that unpacks to 400 megapixels", () => flat(20_000, 20_000).png().toBuffer(), 422, "too-many-pixels"],
  ["JPEG with too many pixels", () => flat(10_000, 5_001).jpeg().toBuffer(), 422, "too-many-pixels"],
  ["empty file", () => Buffer.alloc(0), 400, "missing"],
])("a %s is refused, and the site carries on", async (_name, make, status, problem) => {
  const { headers, recipe } = await contributorWithRecipe();

  expect(await uploadTo(recipe, await make(), headers)).toEqual({ status, problem });

  expect(await photosOn(`/recipes/${recipe.id}`)).toEqual([]);
  expect((await request("/health")).status).toBe(200);
});

test("of a photo that is also a web page, only the picture is kept", async () => {
  const { headers, recipe } = await contributorWithRecipe();
  const page = Buffer.from("<!doctype html><script>alert(1)</script>");
  const both = Buffer.concat([await jpeg(), page]);

  expect(await uploadTo(recipe, both, headers, "photo.html")).toEqual({ status: 200, problem: undefined });

  const [photo] = await photosOn(`/recipes/${recipe.id}`);
  for (const size of [480, 960, 1920]) {
    const { headers: sent, file } = await openPhoto(photo?.id, size);
    expect(sent.get("Content-Type")).toBe("image/webp");
    expect(file.includes("script")).toBe(false);
  }
});

test("a photo with as many pixels as the best phones make is taken", async () => {
  const { headers, recipe } = await contributorWithRecipe();
  const turned = await sharp(await flat(8000, 6000).png().toBuffer()).withMetadata({ orientation: 6 }).jpeg().toBuffer();

  expect(await uploadTo(recipe, turned, headers)).toEqual({ status: 200, problem: undefined });

  const [photo] = await photosOn(`/recipes/${recipe.id}`);
  expect(await sharp((await openPhoto(photo?.id, 1920)).file).metadata()).toMatchObject({ width: 1440, height: 1920 });
});

test("a photo of 15 MB arrives whole, and one byte more is refused", async () => {
  const { headers, recipe } = await contributorWithRecipe();
  const photo = await jpeg();
  // Cameras also leave things after the picture. The mark at the end shows that nothing was cut off.
  const ofSize = (size: number) => Buffer.concat([photo, Buffer.alloc(size - photo.length)]);

  expect(await uploadTo(recipe, ofSize(LIMIT), headers)).toEqual({ status: 200, problem: undefined });
  for (const size of [LIMIT + 1, LIMIT + 100_000, LIMIT + 2_000_000, LIMIT * 2]) {
    expect(await uploadTo(recipe, ofSize(size), headers), String(size)).toEqual({ status: 413, problem: "too-large" });
  }
  expect(await photosOn(`/recipes/${recipe.id}`)).toHaveLength(1);
});

test("a photo that needs all of its 15 MB is not cut short", async () => {
  const { headers, recipe } = await contributorWithRecipe();
  const plain = await sharp(await picture(1500, 2000)).raw().toBuffer();
  // Unpacked like this, a picture is as large as its pixels: 9 MB, and with a note before them 14.
  const png = await sharp(plain, { raw: { width: 1500, height: 2000, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer();
  const start = 8 + 25;
  const note = Buffer.alloc(5_500_000);
  const chunk = Buffer.concat([Buffer.alloc(4), Buffer.from("noTe"), note, Buffer.alloc(4)]);
  chunk.writeUInt32BE(note.length, 0);
  chunk.writeUInt32BE((await import("node:zlib")).crc32(chunk.subarray(4, -4)), chunk.length - 4);
  const file = Buffer.concat([png.subarray(0, start), chunk, png.subarray(start)]);
  expect(file.length).toBeGreaterThan(14_000_000);
  expect(file.length).toBeLessThan(LIMIT);

  expect(await uploadTo(recipe, file, headers)).toEqual({ status: 200, problem: undefined });
});

test("a request that hides its length is counted while it arrives", async () => {
  const { headers, recipe } = await contributorWithRecipe();
  const send = async (size: number) => {
    const form = new FormData();
    form.append("photo", new Blob([new Uint8Array(await jpeg()), new Uint8Array(size)]), "photo.jpg");
    const whole = new Response(form);
    const response = await fetch(`${baseUrl}/recipes/${recipe.id}/photos/upload`, {
      method: "POST",
      headers: { ...headers, Origin: baseUrl, Accept: "application/json", "Content-Type": whole.headers.get("Content-Type") ?? "" },
      body: whole.body,
      duplex: "half",
    } as RequestInit);
    return response.status;
  };
  expect(await send(1_000_000)).toBe(200);
  expect(await send(LIMIT + 200_000)).toBe(413);
  expect(await send(LIMIT * 2)).toBe(413);
});

test("a request that is not a form with a photo is refused", async () => {
  const { headers, recipe } = await contributorWithRecipe();
  const send = async (body: BodyInit) =>
    (await request(`/recipes/${recipe.id}/photos/upload`, { method: "POST", headers: { ...headers, Accept: "application/json" }, body })).json();
  const text = new FormData();
  text.append("photo", "not a file");

  for (const body of ["", "words", new URLSearchParams({ photo: "x" }), text, new FormData()]) {
    expect(await send(body)).toEqual({ problem: "missing" });
  }
});

test("up to 10 photos fit on a recipe, also when many arrive at once", async () => {
  const { headers, recipe } = await contributorWithRecipe();
  const photo = await jpeg(60, 80);
  for (let sent = 0; sent < 7; sent++) await uploadTo(recipe, photo, headers);

  const answers = await Promise.all(Array.from({ length: 5 }, () => uploadTo(recipe, photo, headers)));

  expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 200, 200, 409, 409]);
  expect(answers.find(({ status }) => status === 409)?.problem).toBe("full");
  expect(new Set((await photosOn(`/recipes/${recipe.id}`)).map(({ id }) => id)).size).toBe(10);
  const page = await (await request(`/recipes/${recipe.id}/photos`, { headers })).text();
  expect(page).toContain("This recipe has 10 photos, which is the most it can have.");
  expect(page).not.toContain('type="file"');
});

test("someone who sends far too many photos has to wait, and others do not", async () => {
  const [one, other] = [await contributorWithRecipe(), await contributorWithRecipe()];
  const words = Buffer.from("just some words");
  const statuses = new Set<number>();
  for (let sent = 0; sent < 25; sent++) {
    for (const { status } of await Promise.all(Array.from({ length: 4 }, () => uploadTo(one.recipe, words, one.headers)))) {
      statuses.add(status);
    }
  }
  expect([...statuses]).toEqual([415]);

  await expect.poll(async () => (await uploadTo(one.recipe, words, one.headers)).problem).toBe("slowed");
  expect((await uploadTo(other.recipe, await jpeg(), other.headers)).status).toBe(200);
});

test("the plain form adds a photo, and shows the problem when it cannot", async () => {
  const { headers, recipe } = await contributorWithRecipe();
  const path = `/recipes/${recipe.id}/photos`;
  const html = await (await request(path, { headers })).text();
  expect(html).toMatch(/<form [^>]*action="[^"]*\/upload"[^>]*>/);
  const send = (file: Buffer) => {
    const body = new FormData();
    body.append("photo", new Blob([new Uint8Array(file)]), "photo.jpg");
    return request(`${path}/upload`, { method: "POST", headers, body });
  };

  const refused = await send(Buffer.from("just some words"));
  expect(refused.status).toBe(303);
  expect(refused.headers.get("Location")).toBe(`${path}?problem=not-a-photo`);
  const problemPage = await (await request(`${path}?problem=not-a-photo`, { headers })).text();
  expect(problemPage).toContain("The site cannot read this file. Choose a JPEG, PNG, WebP or HEIC photo.");

  const added = await send(await jpeg());
  expect([added.status, added.headers.get("Location")]).toEqual([303, path]);
  expect(await photosOn(path, { ...headers })).toHaveLength(1);

  for (const problem of ["%3Cscript%3E", "constructor", "missing&problem=full"]) {
    const response = await request(`${path}?problem=${problem}`, { headers });
    expect(response.status, problem).toBe(200);
    expect(await response.text(), problem).not.toContain('role="alert"');
  }
});

test("a recipe without photos says nothing about photos", async () => {
  const recipe = await createRecipe();
  const html = await (await request(`/recipes/${recipe.id}`)).text();
  expect(html).not.toMatch(/<img|<figure|Add photos|More photos/);
});

test("photos sent from another site are refused", async () => {
  const { headers, recipe } = await contributorWithRecipe();
  const body = new FormData();
  body.append("photo", new Blob([new Uint8Array(await jpeg())]), "photo.jpg");
  const response = await request(`/recipes/${recipe.id}/photos/upload`, {
    method: "POST",
    headers: { ...headers, Origin: "https://elsewhere.example.com" },
    body,
  });
  expect(response.status).toBe(403);
  expect(await photosOn(`/recipes/${recipe.id}`)).toEqual([]);
});

