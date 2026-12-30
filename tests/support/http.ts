export const baseUrl = process.env.TEST_BASE_URL ?? "";

/**
 * Sends one request to the running app. Redirects are returned, not followed.
 * A header with an empty value is left out.
 */
export function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  // Browsers send Origin with every change. Pass your own to act as another site.
  if (init.method && init.method !== "GET" && !headers.has("Origin")) {
    headers.set("Origin", baseUrl);
  }
  for (const [name, value] of [...headers]) if (value === "") headers.delete(name);
  return fetch(new URL(path, baseUrl), { redirect: "manual", ...init, headers });
}
