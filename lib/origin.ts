/**
 * The answer to a request that changes something and did not come from a page of this site, or
 * undefined for one that did. proxy.ts asks this for every such request, so no action or handler
 * can forget to. Only the handlers that receive photos are outside proxy.ts, and ask it themselves.
 */
export function refuseOtherSites(headers: Headers): Response | undefined {
  if (isFromThisSite(headers)) return undefined;
  return new Response("This request did not come from this site.", { status: 403 });
}

function isFromThisSite(headers: Headers): boolean {
  const origin = headers.get("Origin");
  const site = headers.get("Sec-Fetch-Site");
  // Every current browser sends at least one of them with a form.
  if (origin === null && site === null) return false;
  return (origin ?? process.env.APP_ORIGIN) === process.env.APP_ORIGIN && (site ?? "same-origin") === "same-origin";
}
