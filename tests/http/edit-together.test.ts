import { setTimeout as sleep } from "node:timers/promises";
import { expect, test } from "vitest";
import { signInAs } from "../support/accounts.ts";
import { createPerson, db, unique } from "../support/data.ts";
import { decode, sendForm, openForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { addRecipe, editRecipe, pageIn, problemsIn, readPage, savedAddress, typedIn } from "../support/recipe-form.ts";
import { adminWithSecondStep } from "../support/second-step.ts";

/** The author and the admin, who may both edit the author's recipe. */
async function twoEditors(button: "Publish" | "Save as draft") {
  const [author, admin] = await Promise.all([signInAs("contributor"), adminWithSecondStep()]);
  const typed = {
    title: unique("Lentil soup"),
    person: String((await createPerson()).id),
    ingredients: "1 cup lentils",
    steps: "Boil.",
  };
  const address = savedAddress(await addRecipe(button, typed, { headers: author.headers }));
  return { author, admin, typed, address };
}

const warning = (html: string) =>
  decode(/<div[^>]*role="alert"[^>]*>(.*?)<\/div>/s.exec(pageIn(html))?.[1]?.replace(/<!-- -->|<[^>]*>/g, "") ?? "");

test.each([
  ["Publish", "Save changes", "Save mine instead"],
  ["Save as draft", "Save as draft", "Save mine as a draft instead"],
] as const)(
  "after “%s”, someone who saves an older copy is told who changed it, keeps what they typed, and can save it on purpose",
  async (made, save, saveAnyway) => {
    const { author, admin, typed, address } = await twoEditors(made);
    const mine = { ...typed, title: unique("My soup"), ingredients: "3 cups lentils", notes: "Mine." };
    const edit = `${address}/edit`;
    const form = await openForm(edit, save, { headers: author.headers });
    savedAddress(await editRecipe(address, save, { ...typed, notes: "From the admin." }, { headers: admin.headers }));

    const refused = await sendForm(form, mine);

    expect(refused.status).toBe(200);
    const html = await refused.text();
    expect(warning(html)).toContain(`${admin.account.display_name} changed this recipe on `);
    expect(warning(html)).toMatch(/\d{4} at \d+:\d\d/);
    expect(pageIn(html)).toMatch(new RegExp(`<a [^>]*href="${address}"[^>]*>See the recipe as it is now`));
    expect(typedIn(html)).toMatchObject(mine);
    expect(await readPage(address, author.headers)).toContain("From the admin.");

    const again = await openForm(edit, saveAnyway, { headers: author.headers, html });
    expect(savedAddress(await sendForm(again, mine))).toBe(address);
    const page = await readPage(address, author.headers);
    expect(page).toContain("Mine.");
    expect(page).not.toContain("From the admin.");
  },
);

test("a third change while deciding is not overwritten either", async () => {
  const { author, admin, typed, address } = await twoEditors("Publish");
  const { headers } = author;
  const form = await openForm(`${address}/edit`, "Save changes", { headers });
  await editRecipe(address, "Save changes", { ...typed, notes: "Second." }, { headers: admin.headers });
  const html = await (await sendForm(form, { ...typed, notes: "Mine." })).text();
  await editRecipe(address, "Save changes", { ...typed, notes: "Third." }, { headers: admin.headers });

  const again = await openForm(`${address}/edit`, "Save mine instead", { headers, html });
  expect(warning(await (await sendForm(again, { ...typed, notes: "Mine." })).text())).toContain("changed this recipe");

  expect(await readPage(address)).toContain("Third.");
});

test("a form that came back with a problem still knows which copy it started from", async () => {
  const { author, admin, typed, address } = await twoEditors("Publish");
  const { headers } = author;
  const form = await openForm(`${address}/edit`, "Save changes", { headers });
  await editRecipe(address, "Save changes", { ...typed, notes: "From the admin." }, { headers: admin.headers });
  const html = await (await sendForm(form, { ...typed, title: "" })).text();
  expect(problemsIn(html)).toHaveProperty("title");

  const corrected = await openForm(`${address}/edit`, "Save changes", { headers, html });
  expect(warning(await (await sendForm(corrected, typed)).text())).toContain("changed this recipe");
  expect(await readPage(address)).toContain("From the admin.");
});

test("someone who hid the recipe meanwhile is not undone by an older copy", async () => {
  const { author, admin, typed, address } = await twoEditors("Publish");
  const form = await openForm(`${address}/edit`, "Save changes", { headers: author.headers });
  await editRecipe(address, "Hide from visitors and save as a draft", typed, { headers: admin.headers });

  const html = await (await sendForm(form, { ...typed, notes: "Mine." })).text();

  expect(warning(html)).toContain("It is a draft now.");
  // The buttons say what they would do to the recipe as it is now.
  expect(pageIn(html)).toContain(">Publish mine instead</button>");
  expect((await request(address)).status).toBe(404);
});

test("saving the same text twice is no conflict, and people are told when the other change was their own", async () => {
  const { author, typed, address } = await twoEditors("Publish");
  const { headers } = author;
  const form = await openForm(`${address}/edit`, "Save changes", { headers });
  const mine = { ...typed, notes: "Mine." };

  expect(savedAddress(await sendForm(form, mine))).toBe(address);
  expect(savedAddress(await sendForm(form, mine))).toBe(address);
  expect(warning(await (await sendForm(form, typed)).text())).toContain("You changed this recipe on ");
});

test.each(["Publish", "Save as draft"] as const)(
  "after “%s”, only one of two changes sent at the same moment is saved, and the other person is warned",
  async (made) => {
    const { author, admin, typed, address } = await twoEditors(made);
    const save = made === "Publish" ? "Save changes" : "Save as draft";
    const forms = await Promise.all(
      [author, admin].map(({ headers }) => openForm(`${address}/edit`, save, { headers })),
    );

    // Holding the recipe makes both requests wait here, after any check that comes before the change.
    const holder = await db.connect();
    await holder.query("BEGIN");
    await holder.query("SELECT FROM recipes WHERE id = $1 FOR UPDATE", [address.split("/")[2]]);
    const sent = Promise.all(forms.map((form, index) => sendForm(form, { ...typed, notes: `Note ${index}.` })));
    await sleep(1500);
    await holder.query("COMMIT");
    holder.release();
    const answers = await sent;

    expect(answers.map(({ status }) => status).sort()).toEqual([200, 303]);
    const winner = answers.findIndex(({ status }) => status === 303);
    const page = await readPage(address, author.headers);
    expect(page).toContain(`Note ${winner}.`);
    const lost = await answers[1 - winner]?.text();
    expect(warning(lost ?? "")).toContain([author, admin][winner]?.account.display_name);
  },
);
