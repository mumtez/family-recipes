import { beforeAll, expect, test } from "vitest";
import { signInAs } from "../support/accounts.ts";
import { createPerson, createRecipe, db, unique } from "../support/data.ts";
import { decode, submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { addRecipe, editRecipe, problemsIn, readPage, savedAddress, typedIn } from "../support/recipe-form.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

let author: Awaited<ReturnType<typeof signInAs>>;
let fields: Record<string, string>;
beforeAll(async () => {
  author = await signInAs("contributor");
  const person = await createPerson({ name: unique("Teta") });
  fields = { title: unique("Linked bread"), person: String(person.id), ingredients: "Flour", steps: "Bake." };
});

const publish = (links: string) => addRecipe("Publish", { ...fields, links }, { headers: author.headers });

/** The links a page shows: where each goes, its text, and the site named beside it. */
function linksIn(page: string) {
  const list = /<ul aria-label="Links".*?<\/ul>/s.exec(page)?.[0] ?? "";
  return [...list.matchAll(/<li><a href="([^"]*)"([^>]*)><bdi>(.*?)<\/bdi><\/a>(?:<span[^>]*>(.*?)<\/span>)?<\/li>/g)].map(
    ([, url = "", , text = "", site]) => [decode(url), decode(text), site],
  );
}

test("links are shown in order, each with its name and its site, and open safely", async () => {
  const address = savedAddress(
    await publish(
      "Shaping the dough https://www.youtube.com/watch?v=abc&t=10\r\n\r\n• https://example.com/bread\r\nhttp://example.org:8080 Older page\r\nخبز - https://example.com/خبز",
    ),
  );

  const page = await readPage(address);

  expect(linksIn(page)).toEqual([
    ["https://www.youtube.com/watch?v=abc&t=10", "Shaping the dough", "youtube.com"],
    ["https://example.com/bread", "example.com", undefined],
    ["http://example.org:8080/", "Older page", "example.org:8080"],
    [`https://example.com/${encodeURIComponent("خبز")}`, "خبز", "example.com"],
  ]);
  expect(page.match(/target="_blank" rel="noopener noreferrer nofollow ugc"/g)).toHaveLength(4);
});

test("a recipe without links shows no list", async () => {
  expect(await readPage(savedAddress(await publish(" \r\n ")))).not.toContain('aria-label="Links"');
});

test.each([
  ["a script", "javascript:alert(1)", "needs an address that starts with https:// or http://."],
  ["a script after a name", "Video javascript:alert(1)//https://example.com", "needs an address that starts with https:// or http://."],
  ["data", "data:text/html,<script>alert(1)</script>", "needs an address that starts with https:// or http://."],
  ["a file", "file:///etc/passwd", "needs an address that starts with https:// or http://."],
  ["no address", "My video", "needs an address that starts with https:// or http://."],
  ["an address that does not work", "https://", "has an address that does not work. Copy it again."],
  ["a hidden destination", "https://youtube.com@example.com/", "has an address with a username or password in it."],
  ["a password", "https://me:secret@example.com/", "has an address with a username or password in it."],
  ["two addresses", "https://example.com https://example.org", "has more than one address. Put each on a line of its own."],
  ["a long address", `https://example.com/${"a".repeat(2_000)}`, "has an address that is too long."],
  ["a long name", `${"a".repeat(121)} https://example.com`, "has a name that is too long. Use at most 120 characters."],
])("%s is refused, and what was typed stays", async (_, line, problem) => {
  const links = `https://example.com/fine\n${line}`;

  const html = await (await publish(links)).text();

  expect(problemsIn(html)).toEqual({ links: `Line 2 ${problem}` });
  expect(typedIn(html)).toMatchObject({ links, title: fields.title });
});

test("ten links are allowed and eleven are not", async () => {
  const lines = (count: number) => Array.from({ length: count }, (_, index) => `https://example.com/${index}`).join("\n");

  expect(linksIn(await readPage(savedAddress(await publish(lines(10)))))).toHaveLength(10);
  expect(problemsIn(await (await publish(lines(11))).text())).toEqual({ links: "Use at most 10 links." });
});

test("a name that looks like HTML is only text, and an address cannot imitate another alphabet", async () => {
  const page = await readPage(savedAddress(await publish('<img src=x onerror=alert(1)> https://example.com/"><b>\nhttps://аpple.com/')));

  expect(page).not.toContain("<img src=x");
  expect(linksIn(page)).toEqual([
    ["https://example.com/%22%3E%3Cb%3E", "<img src=x onerror=alert(1)>", "example.com"],
    ["https://xn--pple-43d.com/", "xn--pple-43d.com", undefined],
  ]);
});

test("a stored line that is not a web address never becomes a link", async () => {
  const recipe = await createRecipe({ links: ["Bad javascript:alert(1)", "Good https://example.com/"] });

  expect(linksIn(await readPage(`/recipes/${recipe.id}`))).toEqual([["https://example.com/", "Good", "example.com"]]);
});

test("earlier versions keep their links, and restoring one brings them back", async () => {
  const admin = await adminWithSecondStep();
  const address = savedAddress(await publish("Old video https://example.com/old"));
  const form = typedIn(await (await request(`${address}/edit`, { headers: author.headers })).text());
  expect(form.links).toBe("Old video https://example.com/old");
  // Saving what the form shows is no change.
  await editRecipe(address, "Save changes", form, { headers: author.headers });
  expect(await readPage(address, admin.headers)).not.toContain(`${address}/versions`);

  await editRecipe(address, "Save changes", { ...form, links: "New video https://example.com/new" }, { headers: author.headers });
  expect(await readPage(`${address}/versions`, admin.headers)).toContain("Changed: links.");
  const before = await readPage(`${address}/versions/1`, admin.headers);
  expect(before).toContain("Old video https://example.com/old");
  expect(before).toContain("New video https://example.com/new");

  savedAddress(await submitForm(`${address}/versions/1`, "Restore this version", {}, { headers: admin.headers }));
  expect(linksIn(await readPage(address))).toEqual([["https://example.com/old", "Old video", "example.com"]]);
});

test("a change by a version of the site without links leaves them on the recipe", async () => {
  const admin = await adminWithSecondStep();
  const address = savedAddress(await publish("Video https://example.com/v"));
  const id = Number(address.split("/").at(-1));
  // What that version's queries do: they never name the links.
  await db.query(
    `INSERT INTO recipe_versions (recipe_id, version, changed_at, person_name, person_id, title, ingredients, steps, status)
     SELECT id, version, changed_at, 'Teta', person_id, title, ingredients, steps, status FROM recipes WHERE id = $1`,
    [id],
  );
  await db.query("UPDATE recipes SET notes = 'Changed', version = version + 1 WHERE id = $1", [id]);

  expect(linksIn(await readPage(address))).toHaveLength(1);
  savedAddress(await submitForm(`${address}/versions/1`, "Restore this version", {}, { headers: admin.headers }));
  expect(linksIn(await readPage(address))).toEqual([]);
});

test("the links of a draft are only for people who can read it", async () => {
  const draft = savedAddress(await addRecipe("Save as draft", { ...fields, links: "https://example.com/draft-only" }, { headers: author.headers }));

  const visitors = await request(draft);
  expect(visitors.status).toBe(404);
  expect(await visitors.text()).not.toContain("draft-only");
  expect(linksIn(await readPage(draft, author.headers))).toHaveLength(1);
});
