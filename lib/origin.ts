/**
 * Whether a request that changes something came from a page of this site.
 * proxy.ts asks this for every such request, so no action or handler can forget to.
 */
export function isFromThisSite(headers: Headers): boolean {
  const origin = headers.get("Origin");
  const site = headers.get("Sec-Fetch-Site");
  // Every current browser sends at least one of them with a form.
  if (origin === null && site === null) return false;
  return (origin ?? process.env.APP_ORIGIN) === process.env.APP_ORIGIN && (site ?? "same-origin") === "same-origin";
}
