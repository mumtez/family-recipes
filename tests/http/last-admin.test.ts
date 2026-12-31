import { setTimeout as sleep } from "node:timers/promises";
import { beforeAll, expect, test } from "vitest";
import { createAccount, sessionCookie, testPassword } from "../support/accounts.ts";
import { db } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { alertIn } from "../support/links.ts";
import { secondSiteHost, startSecondSite } from "../support/second-site.ts";

// Other tests make admins all the time, so this site gets accounts of its own: tables in
// another schema of the same database, which it finds before the shared ones.
const schema = "last_admin_test";
let site = "";

beforeAll(async () => {
  await db.query(`CREATE SCHEMA ${schema}`);
  for (const table of ["accounts", "sessions", "invites", "password_resets", "second_steps", "pending_sign_ins"]) {
    await db.query(`CREATE TABLE ${schema}.${table} (LIKE public.${table} INCLUDING ALL)`);
  }
  await db.query(`GRANT USAGE ON SCHEMA ${schema} TO recipes_app`);
  await db.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${schema} TO recipes_app`);
  site = await startSecondSite(schema);
}, 60_000);

/** Starts over with only this many admins, each signed in. */
async function onlyAdmins(count: number) {
  await db.query(`DELETE FROM ${schema}.sessions`);
  await db.query(`DELETE FROM ${schema}.accounts`);
  const admins = [];
  for (let made = 0; made < count; made++) {
    const { email, id } = await createAccount("admin", `${schema}.accounts`);
    const response = await submitForm(
      `${site}/sign-in`,
      "Sign in",
      { email, password: testPassword },
      { headers: secondSiteHost },
    );
    // Setting up the second step has tests of its own.
    await db.query(`UPDATE ${schema}.sessions SET proved_second_step = true WHERE account_id = $1`, [id]);
    admins.push({ id, headers: { ...secondSiteHost, Cookie: sessionCookie(response) } });
  }
  return admins;
}

type Admin = Awaited<ReturnType<typeof onlyAdmins>>[number];

const demote = (by: Admin, target: Admin) =>
  submitForm(`${site}/admin/accounts/${target.id}`, "Change role", { role: "member" }, { headers: by.headers });
const disable = (by: Admin, target: Admin) =>
  submitForm(`${site}/admin/accounts/${target.id}`, "Disable account", {}, { headers: by.headers });

const refusal = "This is the only admin. Make someone else an admin first.";

test("the last admin cannot be demoted or disabled", async () => {
  const [admin] = (await onlyAdmins(1)) as [Admin];

  const html = await (await demote(admin, admin)).text();
  expect(alertIn(html)).toBe(refusal);
  // What they chose stays chosen.
  expect(html).toMatch(/<option value="member" selected="">/);
  expect(alertIn(await (await disable(admin, admin)).text())).toBe(refusal);
});

test("a disabled admin does not count as another admin", async () => {
  const [admin, other] = (await onlyAdmins(2)) as [Admin, Admin];

  await disable(admin, other);

  expect(alertIn(await (await demote(admin, admin)).text())).toBe(refusal);
});

test.each([
  ["demoting", demote],
  ["disabling", disable],
])("two admins %s each other at the same moment leave one", async (_name, change) => {
  const [first, second] = (await onlyAdmins(2)) as [Admin, Admin];

  // Holding both accounts makes the two requests wait for each other's turn, so that any
  // check made before the change has already passed for both.
  const holder = await db.connect();
  await holder.query("BEGIN");
  await holder.query(`SELECT FROM ${schema}.accounts FOR UPDATE`);
  const changes = Promise.all([change(first, second), change(second, first)]);
  await sleep(1500);
  await holder.query("COMMIT");
  holder.release();
  await changes;

  const { rows } = await db.query(`SELECT id FROM ${schema}.accounts WHERE role = 'admin' AND NOT disabled`);
  expect(rows).toHaveLength(1);
});
