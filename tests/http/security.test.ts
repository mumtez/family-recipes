import { execFile, execFileSync } from "node:child_process";
import { connect, type Socket } from "node:net";
import { expect, test } from "vitest";
import { createRecipe } from "../support/data.ts";
import { baseUrl, request } from "../support/http.ts";
import { containerAt, startSecondSite } from "../support/second-site.ts";

test("every kind of response asks search engines not to index and carries the security headers", async () => {
  const recipe = await createRecipe();
  const html = await (await request(`/recipes/${recipe.id}`)).text();
  const script = /src="(\/_next\/static\/[^"]+)"/.exec(html)?.[1] ?? "no script found";

  for (const path of [`/recipes/${recipe.id}`, "/recipes/missing", "/health", script]) {
    const { headers } = await request(path);
    expect(headers.get("X-Robots-Tag"), path).toBe("noindex, nofollow");
    expect(headers.get("X-Content-Type-Options"), path).toBe("nosniff");
    expect(headers.get("X-Frame-Options"), path).toBe("DENY");
    expect(headers.get("Referrer-Policy"), path).toBe("strict-origin-when-cross-origin");
    expect(headers.get("Strict-Transport-Security"), path).toBe("max-age=63072000");
    expect(headers.get("X-Powered-By"), path).toBeNull();
  }
});

test("pages have a strict Content Security Policy with a new nonce each time", async () => {
  const recipe = await createRecipe();
  const nonces = new Set<string>();

  for (const path of [`/recipes/${recipe.id}`, `/recipes/${recipe.id}`, "/recipes/missing"]) {
    const response = await request(path);
    const policy = response.headers.get("Content-Security-Policy") ?? "";
    const nonce = /'nonce-([^']+)'/.exec(policy)?.[1] ?? "no nonce found";
    nonces.add(nonce);

    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("base-uri 'none'");
    expect(policy).not.toMatch(/unsafe-|https?:|\*/);

    const html = await response.text();
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(0);
    for (const tag of scripts) expect(tag).toContain(`nonce="${nonce}"`);
    expect(html).not.toMatch(/<[^>]+\sstyle=/);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  }
  expect(nonces.size).toBe(3);
});

test("the image optimizer is switched off", async () => {
  expect((await request("/_next/image?url=%2Ficon.svg&w=64&q=75")).status).toBe(404);
});

test.each([
  ["DATABASE_URL", ["APP_ORIGIN=http://localhost:3000"]],
  ["DATABASE_URL", ["APP_ORIGIN=http://localhost:3000", "DATABASE_URL="]],
  ["APP_ORIGIN", ["DATABASE_URL=postgres://user:hidden-value@db/recipes"]],
  ["APP_ORIGIN", ["DATABASE_URL=postgres://user:hidden-value@db/recipes", "APP_ORIGIN=example.com"]],
])("the app refuses to start without a usable %s", async (name, settings) => {
  const { exitCode, output } = await startAppWith(settings);

  expect(exitCode).toBe(1);
  expect(output).toContain(name);
  expect(output).not.toContain("hidden-value");
});

function startAppWith(settings: string[]) {
  const args = [
    ...["run", "--rm", "--label", process.env.TEST_LABEL ?? ""],
    ...settings.flatMap((setting) => ["-e", setting]),
    process.env.TEST_APP_IMAGE ?? "",
  ];
  return new Promise<{ exitCode: unknown; output: string }>((resolve) => {
    execFile("docker", args, { timeout: 20_000 }, (error, stdout, stderr) => {
      resolve({ exitCode: error ? error.code : 0, output: stdout + stderr });
    });
  });
}

test("strangers cannot fill the site's memory by sending large requests", async () => {
  // A site of its own, so that nothing else changes how much it uses.
  const site = await startSecondSite();
  const id = containerAt(site);
  const megabytesUsed = () =>
    Number(execFileSync("docker", ["exec", id, "cat", "/sys/fs/cgroup/memory.current"], { encoding: "utf8" })) / 1e6;
  const before = megabytesUsed();

  for (const path of ["/sign-in", "/recipes/1/photos/upload"]) {
    const open = await Promise.all(Array.from({ length: 60 }, () => sendMostOf(site, path, 8_000_000)));
    // Each has 8 MB under way, 480 together.
    expect(megabytesUsed() - before, path).toBeLessThan(250);
    for (const socket of open) socket.destroy();
  }
  expect((await fetch(`${site}/health`)).status).toBe(200);
});

/** Sends a request without its end, until all of it has left or the site stops taking it. */
function sendMostOf(site: string, path: string, bytes: number): Promise<Socket> {
  return new Promise((resolve) => {
    const socket = connect(Number(new URL(site).port), "127.0.0.1");
    // The site may answer and close at once, which is fine.
    socket.on("error", () => resolve(socket)).on("close", () => resolve(socket));
    socket.setTimeout(3000, () => resolve(socket));
    socket.resume();
    socket.write(
      `POST ${path} HTTP/1.1\r\nHost: localhost\r\nOrigin: ${baseUrl}\r\nContent-Length: ${bytes + 1}\r\n` +
        "Content-Type: application/x-www-form-urlencoded\r\n\r\n",
    );
    socket.write(Buffer.alloc(bytes, "a"), () => resolve(socket));
  });
}
