import { beforeAll, expect, test } from "vitest";
import { signInAs } from "../support/accounts.ts";
import { db, unique } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { secondSiteHost, startSecondSite } from "../support/second-site.ts";

// This site finds a recipes table of its own, which refuses every recipe, beside the shared people.
const schema = "add_together_test";
let site = "";

beforeAll(async () => {
  await db.query(`CREATE SCHEMA ${schema}`);
  await db.query(`CREATE TABLE ${schema}.recipes (LIKE public.recipes INCLUDING ALL, CONSTRAINT refuse_all CHECK (false))`);
  await db.query(`GRANT USAGE ON SCHEMA ${schema} TO recipes_app`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${schema} TO recipes_app`);
  site = await startSecondSite(schema);
}, 60_000);

test("a new person is not added when their recipe cannot be saved", async () => {
  const { headers } = await signInAs("contributor");
  const newName = unique("Teta Alone");

  const response = await submitForm(
    `${site}/recipes/new`,
    "Save as draft",
    { title: "Soup", person: "new", newName },
    { headers: { ...headers, ...secondSiteHost } },
  );

  expect(response.status).toBe(500);
  expect(await (await request("/", { headers })).text()).not.toContain(newName);
});
