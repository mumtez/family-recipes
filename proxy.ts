import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

// Sets the Content Security Policy only. It is never the place for permission checks.
export function proxy(request: NextRequest) {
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
