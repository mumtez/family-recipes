import { expect, test } from "vitest";
import { createAccount, sessionCookie, signInAs, testPassword } from "../support/accounts.ts";
import { createRecipe } from "../support/data.ts";
import { submitForm } from "../support/forms.ts";
import { baseUrl, request } from "../support/http.ts";
import { createMeal } from "../support/meals.ts";
import { photosOn } from "../support/photos.ts";
import { jpeg } from "../support/pictures.ts";

// An empty value means the header is not sent.
const refused: Record<string, string>[] = [
  { Origin: "https://elsewhere.example" },
  { Origin: "https://elsewhere.example", "Sec-Fetch-Site": "same-origin" },
  { Origin: "null" },
  { Origin: `${baseUrl}.elsewhere.example` },
  { Origin: baseUrl, "Sec-Fetch-Site": "cross-site" },
  { Origin: baseUrl, "Sec-Fetch-Site": "same-site" },
  { Origin: "", "Sec-Fetch-Site": "cross-site" },
  { Origin: "", "Sec-Fetch-Site": "none" },
  { Origin: "" },
  // What the host is said to be makes no difference.
  { Origin: "https://elsewhere.example", "X-Forwarded-Host": "elsewhere.example" },
];

test.each(refused)("a sign-in sent with %j is refused", async (changeHeaders) => {
  const { email } = await createAccount();

  const response = await submitForm("/sign-in", "Sign in", { email, password: testPassword }, { changeHeaders });

  expect(response.status).toBe(403);
  expect(response.headers.getSetCookie()).toEqual([]);
  expect(await response.text()).toBe("This request did not come from this site.");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
});

test.each(refused)("a sign-out sent with %j is refused and the session stays", async (changeHeaders) => {
  const { account, headers } = await signInAs("member");

  const response = await submitForm("/recipes/1", "Sign out", {}, { headers, changeHeaders });

  expect(response.status).toBe(403);
  expect(await (await request("/recipes/1", { headers })).text()).toContain(account.display_name);
});

test.each([baseUrl, ""].map((Origin) => ({ Origin, "Sec-Fetch-Site": "same-origin" })))(
  "a sign-in sent with %j works",
  async (changeHeaders) => {
    const { email } = await createAccount();

    const response = await submitForm("/sign-in", "Sign in", { email, password: testPassword }, { changeHeaders });

    expect(sessionCookie(response)).not.toBe("");
  },
);

// proxy.ts leaves these out, so that Next does not keep every photo in memory.
test.each(refused)("photos sent with %j are refused, by whoever may add them", async (changeHeaders) => {
  const { account, headers } = await signInAs("contributor");
  const recipe = await createRecipe({ entered_by: account.id, status: "draft" });

  const meal = await createMeal({ account_id: account.id });
  for (const path of [
    `/recipes/${recipe.id}/photos/upload`,
    `/people/${recipe.person_id}/photo/upload`,
    `/meals/${meal.id}/photos/upload`,
  ]) {
    const body = new FormData();
    body.append("photo", new Blob([new Uint8Array(await jpeg())]), "photo.jpg");
    const response = await request(path, { method: "POST", headers: { ...headers, ...changeHeaders }, body });
    expect(response.status, path).toBe(403);
    expect(response.headers.get("Content-Security-Policy"), path).toContain("default-src 'none'");
  }
  expect(await photosOn(`/recipes/${recipe.id}`, headers)).toEqual([]);
});

test("every other kind of change is refused from elsewhere, on any page", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const response = await request("/recipes/1", { method, headers: { Origin: "https://elsewhere.example" } });
    expect(response.status, method).toBe(403);
  }
});

test("a link from another site still opens a page", async () => {
  const headers = { "Sec-Fetch-Site": "cross-site" };

  expect((await request("/recipes/1", { headers })).status).toBe(200);
});

test("signing out is not possible with a link", async () => {
  const { account, headers } = await signInAs("member");

  expect((await request("/sign-out", { headers })).status).toBe(405);
  expect(await (await request("/recipes/1", { headers })).text()).toContain(account.display_name);
});
