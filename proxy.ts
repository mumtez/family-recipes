import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isFromThisSite } from "#lib/origin.ts";

const harmlessMethods = ["GET", "HEAD", "OPTIONS"];

// Refuses changes sent from other sites and sets the Content Security Policy.
// It is never the place for permission checks.
export function proxy(request: NextRequest) {
  // Here rather than in each action, because Next itself answers some of these with a 500
  // before the action runs, and does not check handlers at all.
  if (!harmlessMethods.includes(request.method) && !isFromThisSite(request.headers)) {
    return new NextResponse("This request did not come from this site.", { status: 403 });
  }

  const policy = contentSecurityPolicy(randomBytes(16).toString("base64"));
  // Next reads the nonce from the request's policy and puts it on its own scripts.
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);

  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

function contentSecurityPolicy(nonce: string): string {
  // `next dev` needs eval and inline styles to reload code. The built site has neither.
  const isDevelopment = process.env.NODE_ENV === "development";
  const directives = [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${isDevelopment ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ];
  // Over plain local HTTP this would make Safari ask for stylesheets over HTTPS.
  if (process.env.APP_ORIGIN?.startsWith("https:")) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export const config = { matcher: "/((?!_next/static/).*)" };
