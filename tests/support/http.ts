export const baseUrl = process.env.TEST_BASE_URL ?? "";

/** Sends one request to the running app. Redirects are returned, not followed. */
export function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  // Browsers send Origin with every change. Pass your own to act as another site.
  if (init.method && init.method !== "GET" && !headers.has("Origin")) {
    headers.set("Origin", baseUrl);
  }
  return fetch(new URL(path, baseUrl), { redirect: "manual", ...init, headers });
}
