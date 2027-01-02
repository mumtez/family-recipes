// Every page, Server Action and Route Handler against every role, in one table for each.
// The first test fails when the app has one that is missing here. Finer cases, such as drafts and
// wrong input, are in the test files about each subject.
import { randomBytes } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { afterEach, beforeAll, expect, test } from "vitest";
import { hashOf, newToken } from "#lib/tokens.ts";
import { createAccount, sessionCookie, signInAs, testPassword } from "../support/accounts.ts";
import { addEarlierVersion, createPerson, createRecipe, db, insert, putInTrash, unique } from "../support/data.ts";
import { openForm, sendForm } from "../support/forms.ts";
import { request } from "../support/http.ts";
import { createMeal, createMealPhoto } from "../support/meals.ts";
import { upload, uploadTo } from "../support/photos.ts";
import { jpeg } from "../support/pictures.ts";
import { adminWithSecondStep, codeFor, givePassword, startSetUp } from "../support/second-step.ts";

const roles = ["visitor", "member", "contributor", "other contributor", "admin with only a password", "admin"] as const;
/** The contributor is the one who entered the recipe and added its photos and its person's. The other one entered another from the same person. */
type Role = (typeof roles)[number];
type Headers = Record<string, string>;
type Sender = { id: number; headers: Headers };

const everyone = [...roles];
const family: Role[] = ["member", "contributor", "other contributor", "admin"];
const contributors: Role[] = ["contributor", "other contributor", "admin"];
const contributorOrAdmin: Role[] = ["contributor", "admin"];
const admin: Role[] = ["admin"];

const senders = {} as Record<Role, Sender>;
let adminSecret = "";

beforeAll(async () => {
  const enter = async (role: Parameters<typeof signInAs>[0]) => {
    const { account, headers } = await signInAs(role);
    return { id: account.id, headers };
  };
  const { account, headers, secret } = await adminWithSecondStep();
  adminSecret = secret;
  Object.assign(senders, {
    visitor: { id: 0, headers: {} },
    member: await enter("member"),
    contributor: await enter("contributor"),
    "other contributor": await enter("contributor"),
    "admin with only a password": await enter("admin"),
    admin: { id: account.id, headers },
  } satisfies Record<Role, Sender>);
}, 60_000);

const made = { recipes: [] as number[], people: [] as number[], accounts: [] as number[], requests: [] as number[], meals: [] as number[] };

// There are hundreds of scenes, and the contents that other tests read would grow by all of them.
afterEach(async () => {
  await db.query("DELETE FROM meals WHERE id = ANY ($1)", [made.meals]);
  await db.query("DELETE FROM recipes WHERE id = ANY ($1) OR person_id = ANY ($2)", [made.recipes, made.people]);
  await db.query("DELETE FROM people WHERE id = ANY ($1)", [made.people]);
  await db.query("DELETE FROM accounts WHERE id = ANY ($1)", [made.accounts]);
  await db.query("DELETE FROM feature_requests WHERE id = ANY ($1)", [made.requests]);
  for (const ids of Object.values(made)) ids.length = 0;
});

/** A recipe by the contributor with everything on it, a comment by the member, a draft, and more. */
async function setScene() {
  const by = senders.contributor.id;
  const person = await createPerson();
  const recipe = await createRecipe({ person_id: person.id, entered_by: by });
  const draft = await createRecipe({ entered_by: by, status: "draft", title: unique("Unfinished") });
  const deleted = await createRecipe({ entered_by: by });
  await createRecipe({ person_id: person.id, entered_by: senders["other contributor"].id });
  await putInTrash(deleted, { id: by });
  await addEarlierVersion(recipe);
  const photo = (place: object) =>
    insert("photos", { ...place, file_name: randomBytes(16).toString("hex"), width: 60, height: 80, bytes: 1 });
  const [nobodysPerson, account] = [await createPerson(), await createAccount("member")];
  const featureRequest = await insert("feature_requests", { account_id: senders.member.id, text: unique("Sample request") });
  made.requests.push(featureRequest.id);
  // Posted by the contributor too, with a comment by the member.
  const meal = await createMeal({ account_id: by, name: unique("Sample meal"), recipes: [recipe] });
  made.meals.push(meal.id);
  made.recipes.push(recipe.id, draft.id, deleted.id);
  made.people.push(person.id, draft.person_id, deleted.person_id, nobodysPerson.id);
  made.accounts.push(account.id);
  return {
    person,
    recipe,
    draft,
    deleted,
    nobodysPerson,
    photos: [await photo({ recipe_id: recipe.id, position: 1 }), await photo({ recipe_id: recipe.id, position: 2 })],
    personPhoto: await photo({ person_id: person.id, added_by: by }),
    comment: await insert("comments", { recipe_id: recipe.id, account_id: senders.member.id, text: "Sample comment" }),
    account,
    featureRequest,
    meal,
    mealPhoto: await createMealPhoto(meal),
    mealComment: await insert("meal_comments", { meal_id: meal.id, account_id: senders.member.id, text: "Sample comment" }),
  };
}
type Scene = Awaited<ReturnType<typeof setScene>>;

const isTrue = async (sql: string, values: unknown[]) =>
  (await db.query<{ yes: boolean }>(`SELECT (${sql}) AS yes`, values)).rows[0]?.yes === true;

type Action = {
  may: Role[];
  /** The page with the form, its button and what is typed. Someone who may opens it, and the role sends it. */
  form?: (scene: Scene) => [path: string, button: string, fields?: Record<string, string>];
  opener?: Role;
  /** Instead of a form. */
  send?: (scene: Scene, sender: Sender) => Promise<Response>;
  /** Whether it was done, for this sender. */
  done: (scene: Scene, sender: Sender, response: Response) => Promise<boolean> | boolean;
};

const link = { token: "", email: "" };
let copy: Headers = {};

/** A link that works, whoever opens it. */
async function makeLink(table: "invites" | "password_resets", accountId?: number) {
  link.token = newToken();
  link.email = `${unique("invited").replace(" ", "-")}@example.com`;
  const about = accountId ? { account_id: accountId } : { email: link.email, display_name: "Invited", role: "member" };
  const row = { token_hash: hashOf(link.token), expires_at: new Date(Date.now() + 600_000), ...about };
  const names = Object.keys(row);
  await db.query(
    `INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map((_, index) => `$${index + 1}`).join(", ")})`,
    Object.values(row),
  );
}

/** Calls the page's other action, the one its form does not send, as the script on the page does. */
async function callWithoutForm(page: string, argument: string, headers: Headers) {
  const html = await (await request(page)).text();
  const inForm = /name="\$ACTION_1:0" value="{&quot;id&quot;:&quot;(\w+)/.exec(html)?.[1];
  const ids = [...html.matchAll(/\\"id\\":\\"([0-9a-f]{42})\\"/g)].map(([, id]) => id);
  const id = ids.find((each) => each !== inForm);
  if (!inForm || !id) throw new Error(`${page} has no second action`);
  return request(page, { method: "POST", headers: { ...headers, "Next-Action": id }, body: JSON.stringify([argument]) });
}

/** The same person in another browser, for what ends the session it comes from. */
async function elsewhere({ headers }: Sender): Promise<Headers> {
  if (!headers.Cookie) return {};
  const token = newToken();
  await db.query(
    `INSERT INTO sessions (token_hash, account_id, proved_second_step, expires_at)
     SELECT $1, account_id, proved_second_step, expires_at FROM sessions WHERE token_hash = $2`,
    [hashOf(token), hashOf(tokenOf(headers))],
  );
  return { Cookie: `__Host-session=${token}` };
}
const tokenOf = (headers: Headers) => headers.Cookie?.split("=")[1] ?? "";

const passwords = { password: "another made-up passphrase", passwordAgain: "another made-up passphrase" };
const says = (text: string) => async (_scene: Scene, _sender: Sender, response: Response) =>
  (await response.text()).includes(text);

const actions: Record<string, Action> = {
  "people/[id]/edit editPerson": {
    may: admin,
    form: ({ person }) => [`/people/${person.id}/edit`, "Save changes", { name: "Changed" }],
    done: ({ person }) => isTrue("SELECT name = 'Changed' FROM people WHERE id = $1", [person.id]),
  },
  "people/[id]/edit removePerson": {
    may: admin,
    form: ({ nobodysPerson }) => [`/people/${nobodysPerson.id}/edit`, "Delete for good"],
    done: ({ nobodysPerson }) => isTrue("NOT EXISTS (SELECT FROM people WHERE id = $1)", [nobodysPerson.id]),
  },
  "people/[id]/photo removePersonPhoto": {
    may: contributorOrAdmin,
    form: ({ person }) => [`/people/${person.id}/photo`, "Remove photo"],
    done: ({ personPhoto }) => isTrue("NOT EXISTS (SELECT FROM photos WHERE id = $1)", [personPhoto.id]),
  },
  "people/[id]/photo/upload POST": {
    may: contributorOrAdmin,
    send: ({ person }, { headers }) => sendPhoto(`/people/${person.id}/photo/upload`, headers),
    done: ({ person, personPhoto }) =>
      isTrue("SELECT id <> $2 FROM photos WHERE person_id = $1", [person.id, personPhoto.id]),
  },
  "recipes/[id]/comments writeComment": {
    may: family,
    form: ({ recipe }) => [`/recipes/${recipe.id}`, "Add comment", { text: "New comment" }],
    done: ({ recipe }, { id }) =>
      isTrue("EXISTS (SELECT FROM comments WHERE recipe_id = $1 AND account_id = $2 AND text = 'New comment')", [
        recipe.id,
        id,
      ]),
  },
  "recipes/[id]/comments changeComment": {
    // Its writer, and not even the admin.
    may: ["member"],
    opener: "member",
    form: ({ recipe }) => [`/recipes/${recipe.id}`, "Save comment", { text: "Changed" }],
    done: ({ comment }) => isTrue("SELECT text = 'Changed' FROM comments WHERE id = $1", [comment.id]),
  },
  "recipes/[id]/comments removeComment": {
    may: ["member", "admin"],
    form: ({ recipe }) => [`/recipes/${recipe.id}`, "Delete comment"],
    done: ({ comment }) => isTrue("NOT EXISTS (SELECT FROM comments WHERE id = $1)", [comment.id]),
  },
  "recipes/[id]/delete removeRecipe": {
    may: contributorOrAdmin,
    form: ({ recipe }) => [`/recipes/${recipe.id}`, "Delete recipe"],
    done: ({ recipe }) => isTrue("SELECT deleted_at IS NOT NULL FROM recipes WHERE id = $1", [recipe.id]),
  },
  "recipes/[id]/edit editRecipe": {
    may: contributorOrAdmin,
    form: ({ recipe, person }) => [
      `/recipes/${recipe.id}/edit`,
      "Save changes",
      { person: String(person.id), title: "Changed", ingredients: "Rice", steps: "Cook." },
    ],
    done: ({ recipe }) => isTrue("SELECT title = 'Changed' FROM recipes WHERE id = $1", [recipe.id]),
  },
  "recipes/[id]/favorite setFavorite": {
    may: family,
    form: ({ recipe }) => [`/recipes/${recipe.id}`, "Add to favorites"],
    done: ({ recipe }, { id }) =>
      isTrue("EXISTS (SELECT FROM favorites WHERE recipe_id = $1 AND account_id = $2)", [recipe.id, id]),
  },
  "recipes/[id]/photos placePhoto": {
    may: contributorOrAdmin,
    form: ({ recipe }) => [`/recipes/${recipe.id}/photos`, "Make main photo"],
    done: ({ photos }) => isTrue("SELECT position = 1 FROM photos WHERE id = $1", [photos[1]?.id]),
  },
  "recipes/[id]/photos captionPhoto": {
    may: contributorOrAdmin,
    form: ({ recipe }) => [`/recipes/${recipe.id}/photos`, "Save caption", { caption: "Changed" }],
    done: ({ recipe }) =>
      isTrue("EXISTS (SELECT FROM photos WHERE recipe_id = $1 AND caption = 'Changed')", [recipe.id]),
  },
  "recipes/[id]/photos removePhoto": {
    may: contributorOrAdmin,
    form: ({ recipe }) => [`/recipes/${recipe.id}/photos`, "Remove photo"],
    done: ({ recipe }) => isTrue("SELECT count(*) = 1 FROM photos WHERE recipe_id = $1", [recipe.id]),
  },
  "recipes/[id]/photos/upload POST": {
    may: contributorOrAdmin,
    send: ({ recipe }, { headers }) => sendPhoto(`/recipes/${recipe.id}/photos/upload`, headers),
    done: ({ recipe }) => isTrue("SELECT count(*) = 3 FROM photos WHERE recipe_id = $1", [recipe.id]),
  },
  "recipes/[id]/rating rate": {
    may: family,
    form: ({ recipe }) => [`/recipes/${recipe.id}`, "Save my rating", { stars: "4" }],
    done: ({ recipe }, { id }) =>
      isTrue("EXISTS (SELECT FROM ratings WHERE recipe_id = $1 AND account_id = $2)", [recipe.id, id]),
  },
  "recipes/[id]/versions/[version] restore": {
    may: admin,
    form: ({ recipe }) => [`/recipes/${recipe.id}/versions/1`, "Restore this version"],
    done: ({ recipe }) => isTrue("SELECT version = 3 FROM recipes WHERE id = $1", [recipe.id]),
  },
  "recipes/new addNewRecipe": {
    may: contributors,
    form: ({ person }) => ["/recipes/new", "Save as draft", { person: String(person.id), title: "Added" }],
    done: ({ person }, { id }) =>
      isTrue("EXISTS (SELECT FROM recipes WHERE person_id = $1 AND entered_by = $2 AND title = 'Added')", [
        person.id,
        id,
      ]),
  },
  "admin/accounts invite": {
    may: admin,
    form: ({ account }) => [
      "/admin/accounts",
      "Create invite link",
      { displayName: "Invited", email: `for-${account.email}`, role: "member" },
    ],
    done: ({ account }) => isTrue("EXISTS (SELECT FROM invites WHERE email = $1)", [`for-${account.email}`]),
  },
  "admin/accounts/[id] changeRole": {
    may: admin,
    form: ({ account }) => [`/admin/accounts/${account.id}`, "Change role", { role: "admin" }],
    done: ({ account }) => isTrue("SELECT role = 'admin' FROM accounts WHERE id = $1", [account.id]),
  },
  "admin/accounts/[id] changeAccess": {
    may: admin,
    form: ({ account }) => [`/admin/accounts/${account.id}`, "Disable account"],
    done: ({ account }) => isTrue("SELECT disabled FROM accounts WHERE id = $1", [account.id]),
  },
  "admin/accounts/[id] makeResetLink": {
    may: admin,
    form: ({ account }) => [`/admin/accounts/${account.id}`, "Create reset link"],
    done: ({ account }) => isTrue("EXISTS (SELECT FROM password_resets WHERE account_id = $1)", [account.id]),
  },
  "admin/trash restore": {
    may: admin,
    // The number is typed over, because the list can hold other recipes first.
    form: ({ deleted }) => ["/admin/trash", "Restore", { recipeId: String(deleted.id) }],
    done: ({ deleted }) => isTrue("SELECT deleted_at IS NULL FROM recipes WHERE id = $1", [deleted.id]),
  },
  "admin/feature-requests markRequest": {
    may: admin,
    form: ({ featureRequest }) => ["/admin/feature-requests", "Mark as done", { requestId: String(featureRequest.id) }],
    done: ({ featureRequest }) =>
      isTrue("SELECT done_at IS NOT NULL FROM feature_requests WHERE id = $1", [featureRequest.id]),
  },
  "admin/feature-requests removeRequest": {
    may: admin,
    form: ({ featureRequest }) => ["/admin/feature-requests", "Delete request", { requestId: String(featureRequest.id) }],
    done: ({ featureRequest }) => isTrue("NOT EXISTS (SELECT FROM feature_requests WHERE id = $1)", [featureRequest.id]),
  },
  "meals/new postMeal": {
    may: family,
    form: ({ meal }) => ["/meals/new", "Post meal", { eatenOn: "2020-01-01", name: `After ${meal.name}` }],
    done: async ({ meal }, { id }) => {
      const { rows } = await db.query<{ id: number }>("SELECT id FROM meals WHERE account_id = $1 AND name = $2", [
        id,
        `After ${meal.name}`,
      ]);
      made.meals.push(...rows.map((row) => row.id));
      return rows.length === 1;
    },
  },
  "meals/[id]/edit editMeal": {
    may: contributorOrAdmin,
    form: ({ meal }) => [`/meals/${meal.id}/edit`, "Save changes", { eatenOn: "2020-01-01", name: "Changed" }],
    done: ({ meal }) => isTrue("SELECT name = 'Changed' FROM meals WHERE id = $1", [meal.id]),
  },
  "meals/[id]/edit removeMeal": {
    may: contributorOrAdmin,
    form: ({ meal }) => [`/meals/${meal.id}/edit`, "Delete for good"],
    done: ({ meal }) => isTrue("NOT EXISTS (SELECT FROM meals WHERE id = $1)", [meal.id]),
  },
  "meals/[id]/photos removeMealPhoto": {
    may: contributorOrAdmin,
    form: ({ meal }) => [`/meals/${meal.id}/photos`, "Remove photo"],
    done: ({ mealPhoto }) => isTrue("NOT EXISTS (SELECT FROM meal_photos WHERE id = $1)", [mealPhoto.id]),
  },
  "meals/[id]/photos/upload POST": {
    may: contributorOrAdmin,
    send: ({ meal }, { headers }) => sendPhoto(`/meals/${meal.id}/photos/upload`, headers),
    done: ({ meal }) => isTrue("SELECT count(*) = 2 FROM meal_photos WHERE meal_id = $1", [meal.id]),
  },
  "meals/[id]/comments writeMealComment": {
    may: family,
    form: ({ meal }) => [`/meals/${meal.id}`, "Add comment", { text: "New comment" }],
    done: ({ meal }, { id }) =>
      isTrue("EXISTS (SELECT FROM meal_comments WHERE meal_id = $1 AND account_id = $2 AND text = 'New comment')", [
        meal.id,
        id,
      ]),
  },
  "meals/[id]/comments changeMealComment": {
    // Its writer, and not even the admin.
    may: ["member"],
    opener: "member",
    form: ({ meal }) => [`/meals/${meal.id}`, "Save comment", { text: "Changed" }],
    done: ({ mealComment }) => isTrue("SELECT text = 'Changed' FROM meal_comments WHERE id = $1", [mealComment.id]),
  },
  "meals/[id]/comments removeMealComment": {
    may: ["member", "admin"],
    form: ({ meal }) => [`/meals/${meal.id}`, "Delete comment"],
    done: ({ mealComment }) => isTrue("NOT EXISTS (SELECT FROM meal_comments WHERE id = $1)", [mealComment.id]),
  },
  "request-a-feature sendRequest": {
    may: family,
    form: ({ recipe }) => ["/request-a-feature", "Send request", { text: `For ${recipe.title}` }],
    done: ({ recipe }, { id }) =>
      isTrue("EXISTS (SELECT FROM feature_requests WHERE account_id = $1 AND text = $2)", [id, `For ${recipe.title}`]),
  },
  // From here on, what counts is what someone knows or has, and not who they are.
  "invite findInvite": {
    may: everyone,
    send: async (_, { headers }) => {
      await makeLink("invites");
      return callWithoutForm("/invite", link.token, headers);
    },
    done: async (_scene, _sender, response) => (await response.text()).includes(link.email),
  },
  "invite createMyAccount": {
    may: everyone,
    send: async (_, sender) => {
      await makeLink("invites");
      const form = await openForm("/invite", "Create my account");
      return sendForm(form, { token: link.token, ...passwords }, await elsewhere(sender));
    },
    done: () => isTrue("EXISTS (SELECT FROM accounts WHERE email = $1)", [link.email]),
  },
  "reset-password findReset": {
    may: everyone,
    send: async ({ account }, { headers }) => {
      await makeLink("password_resets", account.id);
      return callWithoutForm("/reset-password", link.token, headers);
    },
    done: async ({ account }, _sender, response) => (await response.text()).includes(account.email),
  },
  "reset-password changeMyPassword": {
    may: everyone,
    send: async ({ account }, sender) => {
      await makeLink("password_resets", account.id);
      const form = await openForm("/reset-password", "Change my password");
      return sendForm(form, { token: link.token, ...passwords }, await elsewhere(sender));
    },
    done: ({ account }) => isTrue("SELECT password_hash <> $2 FROM accounts WHERE id = $1", [account.id, account.password_hash]),
  },
  "sign-in signIn": {
    may: everyone,
    send: async ({ account }, sender) => {
      const form = await openForm("/sign-in", "Sign in");
      return sendForm(form, { email: account.email, password: testPassword }, await elsewhere(sender));
    },
    done: (_scene, _sender, response) => sessionCookie(response) !== "",
  },
  "sign-in/code finishSignIn": {
    // Only after the right password, whoever it is. That case is in second-step-sign-in.test.ts.
    may: [],
    send: async (_, { headers }) => {
      const { account, secret } = await adminWithSecondStep();
      const { headers: pending } = await givePassword(account.email);
      const form = await openForm("/sign-in/code", "Sign in", { headers: pending });
      return sendForm(form, { code: await codeFor(secret, 1) }, { Cookie: "", ...headers });
    },
    done: (_scene, _sender, response) => sessionCookie(response) !== "",
  },
  "second-step start": {
    may: ["admin with only a password"],
    send: async (_, { headers }) =>
      sendForm(await openForm("/second-step", "Start", { headers: (await signInAs("admin")).headers }), {}, {
        Cookie: "",
        ...headers,
      }),
    done: (_scene, { headers }) =>
      isTrue("EXISTS (SELECT FROM sessions WHERE token_hash = $1 AND set_up_secret IS NOT NULL)", [
        hashOf(tokenOf(headers)),
      ]),
  },
  "second-step giveCode": {
    // To an admin with only a password it finishes setting up, and to the admin it gives new codes.
    may: ["admin with only a password", "admin"],
    send: async (_, sender) => {
      const isSettingUp = sender === senders["admin with only a password"];
      // Another account for it, because setting up ends the session that the rest of this file uses.
      const headers = isSettingUp ? (await signInAs("admin")).headers : sender.headers;
      const form = await openForm("/second-step", "Make new codes", { headers: senders.admin.headers });
      const code = isSettingUp ? await codeFor(await startSetUp(headers)) : await codeFor(adminSecret, 1);
      return sendForm(form, { code }, { Cookie: "", ...headers });
    },
    done: says("Save your recovery codes"),
  },
  "sign-out POST": {
    may: everyone,
    send: async (_, sender) => {
      copy = await elsewhere(sender);
      return request("/sign-out", { method: "POST", headers: copy });
    },
    done: async (_scene, _sender, response) =>
      response.status === 303 &&
      !(await isTrue("EXISTS (SELECT FROM sessions WHERE token_hash = $1)", [hashOf(tokenOf(copy))])),
  },
};

const sendPhoto = async (path: string, headers: Headers) => {
  const { status } = await upload(path, await jpeg(60, 80), headers);
  return new Response(null, { status });
};

const cases = Object.entries(actions).flatMap(([name, action]) => roles.map((role) => ({ name, role, action })));

test.each(cases)("$name, sent by $role", async ({ role, action }) => {
  const scene = await setScene();
  const sender = senders[role];
  let response: Response;
  if (action.send) response = await action.send(scene, sender);
  else {
    const [path, button, fields] = action.form?.(scene) ?? ["", ""];
    const form = await openForm(path, button, { headers: senders[action.opener ?? "admin"].headers });
    response = await sendForm(form, fields, { Cookie: "", ...sender.headers });
  }

  expect(response.status).toBeLessThan(500);
  expect(await action.done(scene, sender, response)).toBe(action.may.includes(role));
});

type Page = {
  may: Role[];
  path: (scene: Scene) => string;
  /** Text that only those who may can find, on a page that opens for all. */
  text?: (scene: Scene) => string;
};

const pages: Record<string, Page> = {
  "GET /": { may: everyone, path: () => "/" },
  // The contents beside every page. Everyone sees them, and only the family sees drafts there.
  "GET @contents": { may: family, path: () => "/", text: ({ draft }) => draft.title },
  "GET @contents/[...path]": { may: family, path: () => "/recipes/1", text: ({ draft }) => draft.title },
  "GET recipes/[id]": { may: family, path: ({ draft }) => `/recipes/${draft.id}` },
  "GET recipes/[id]/edit": { may: contributorOrAdmin, path: ({ recipe }) => `/recipes/${recipe.id}/edit` },
  "GET recipes/[id]/photos": { may: contributorOrAdmin, path: ({ recipe }) => `/recipes/${recipe.id}/photos` },
  "GET recipes/[id]/versions": { may: admin, path: ({ recipe }) => `/recipes/${recipe.id}/versions` },
  "GET recipes/[id]/versions/[version]": { may: admin, path: ({ recipe }) => `/recipes/${recipe.id}/versions/1` },
  "GET recipes/new": { may: contributors, path: () => "/recipes/new" },
  // Someone whose only recipe is a draft.
  "GET people/[id]": { may: family, path: ({ draft }) => `/people/${draft.person_id}` },
  "GET people/[id]/edit": { may: admin, path: ({ person }) => `/people/${person.id}/edit` },
  "GET people/[id]/photo": { may: contributorOrAdmin, path: ({ person }) => `/people/${person.id}/photo` },
  "GET photos/[id]/[size]": { may: family, path: () => `/photos/${draftPhoto}/480` },
  "GET photos/meals/[id]/[size]": { may: family, path: () => `/photos/meals/${shownMealPhoto}/480` },
  "GET meals": { may: family, path: () => "/meals" },
  "GET meals/new": { may: family, path: () => "/meals/new" },
  "GET meals/[id]": { may: family, path: ({ meal }) => `/meals/${meal.id}` },
  "GET meals/[id]/edit": { may: contributorOrAdmin, path: ({ meal }) => `/meals/${meal.id}/edit` },
  "GET meals/[id]/photos": { may: contributorOrAdmin, path: ({ meal }) => `/meals/${meal.id}/photos` },
  "GET admin/accounts": { may: admin, path: () => "/admin/accounts" },
  "GET admin/accounts/[id]": { may: admin, path: ({ account }) => `/admin/accounts/${account.id}` },
  "GET admin/feature-requests": { may: admin, path: () => "/admin/feature-requests" },
  "GET request-a-feature": { may: family, path: () => "/request-a-feature" },
  "GET admin/trash": { may: admin, path: () => "/admin/trash" },
  "GET second-step": { may: ["admin with only a password", "admin"], path: () => "/second-step" },
  // Whoever is signed in is sent on.
  "GET sign-in": { may: ["visitor"], path: () => "/sign-in" },
  // Only between the password and the code.
  "GET sign-in/code": { may: [], path: () => "/sign-in/code" },
  "GET invite": { may: everyone, path: () => "/invite" },
  "GET reset-password": { may: everyone, path: () => "/reset-password" },
  "GET health": { may: everyone, path: () => "/health" },
};

let draftPhoto = 0;
let shownMealPhoto = 0;
beforeAll(async () => {
  const draft = await createRecipe({ entered_by: senders.contributor.id, status: "draft" });
  await uploadTo(draft, await jpeg(60, 80), senders.contributor.headers);
  draftPhoto = (await db.query<{ id: number }>("SELECT id FROM photos WHERE recipe_id = $1", [draft.id])).rows[0]?.id ?? 0;
  const meal = await createMeal({ account_id: senders.contributor.id });
  await upload(`/meals/${meal.id}/photos/upload`, await jpeg(60, 80), senders.contributor.headers);
  shownMealPhoto = (await db.query<{ id: number }>("SELECT id FROM meal_photos WHERE meal_id = $1", [meal.id])).rows[0]?.id ?? 0;
});

test.each(Object.entries(pages).flatMap(([name, page]) => roles.map((role) => ({ name, role, page }))))(
  "$name, opened by $role",
  async ({ role, page }) => {
    const scene = await setScene();
    const response = await request(page.path(scene), { headers: senders[role].headers });
    const html = await response.text();

    if (page.text) expect(html.includes(page.text(scene))).toBe(page.may.includes(role));
    else if (page.may.includes(role)) expect(response.status).toBe(200);
    else expect([404, 307]).toContain(response.status);
    // Next also sends a page as data for its own links, with the same rules.
    if (!page.may.includes(role)) {
      const data = await request(page.path(scene), { headers: { ...senders[role].headers, RSC: "1" } });
      const text = await data.text();
      for (const secret of [scene.draft.title, scene.account.email, scene.featureRequest.text, scene.meal.name]) expect(text).not.toContain(secret);
    }
  },
);

test("every page, action and handler of the app is in the tables above", () => {
  const found = globSync("app/**/*.{ts,tsx}").flatMap((file) => {
    const source = readFileSync(file, "utf8");
    const address = file.replace(/^app\//, "").replace(/\([^/]+\)\//, "").replace(/\/?[^/]+$/, "") || "/";
    if (file.endsWith("/page.tsx")) return [`GET ${address}`];
    const exported = [...source.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map(([, name]) => name);
    if (file.endsWith("/route.ts")) {
      const methods = exported.filter((name) => /^[A-Z]+$/.test(name ?? ""));
      return methods.map((method) => (method === "GET" ? `GET ${address}` : `${address} ${method}`));
    }
    // Also inside a function, where it makes an action without a name of its own.
    if (!/^\s*["']use server["']/m.test(source)) return [];
    if (!/^["']use server["']/.test(source)) return [`${file} hides an action. Put it in actions.ts`];
    return exported.map((name) => `${address} ${name}`);
  });

  expect(found.toSorted()).toEqual([...Object.keys(actions), ...Object.keys(pages)].toSorted());
});
