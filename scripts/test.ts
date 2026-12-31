// Runs the tests against the built app image and a real temporary PostgreSQL.
//   npm test                                    everything
//   npm test -- tests/http/recipe.test.ts       only the files named
// Names are random and ports are free ones, so several worktrees can run this at once.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";

// The same database image as the site itself, so there is one place to update it.
const postgresImage = /image: (postgres:\S+)/.exec(readFileSync("compose.yaml", "utf8"))?.[1];
if (!postgresImage) throw new Error("No postgres image found in compose.yaml");

const files = process.argv.slice(2);
const httpFiles = files.filter((file) => file.includes("tests/http/"));
const browserFiles = files.filter((file) => file.includes("tests/browser/"));
if (httpFiles.length + browserFiles.length !== files.length) {
  throw new Error("Name files under tests/http/ or tests/browser/");
}

const runId = `recipes-test-${randomBytes(4).toString("hex")}`;
const label = `recipes-test-run=${runId}`;
const appImage = `${runId}-app`;
const toolsImage = `${runId}-tools`;
const dbName = `${runId}-db`;
const appName = `${runId}-app`;
const photosVolume = `${runId}-photos`;
const ownerPassword = randomBytes(16).toString("hex");
const appPassword = randomBytes(16).toString("hex");
const secretsKey = randomBytes(32).toString("hex");
const appDatabaseUrl = `postgres://recipes_app:${appPassword}@${dbName}:5432/recipes`;

let child: ChildProcess | undefined;
let stopping = false;

function run(command: string, args: string[], env: Record<string, string> = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    child = spawn(command, args, { stdio: "inherit", env: { ...process.env, ...env } });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args[0]} failed`));
    });
  });
}

function docker(...args: string[]): string {
  return execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function cleanUp() {
  const remove = (kind: string, ids: string, ...command: string[]) => {
    if (ids === "") return;
    try {
      docker(...command, ...ids.split("\n"));
    } catch (error) {
      console.error(`Could not remove a test ${kind}:`, error);
    }
  };
  remove("container", docker("ps", "-aq", "--filter", `label=${label}`), "rm", "-f", "-v");
  remove("volume", docker("volume", "ls", "-q", "--filter", `label=${label}`), "volume", "rm");
  remove("network", docker("network", "ls", "-q", "--filter", `label=${label}`), "network", "rm");
  // The build cache stays, so building the same code again takes seconds.
  remove("image", docker("images", "-q", "--filter", `label=${label}`), "image", "rm", "-f");
}

async function waitFor(what: string, isReady: () => Promise<boolean> | boolean) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (await isReady()) return;
    await sleep(500);
  }
  throw new Error(`${what} did not become ready`);
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

/** The app must know its own address, so the port is chosen before it starts. */
async function startApp(): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    try {
      docker(
        ...["run", "-d", "--name", appName, "--label", label, "--network", runId],
        ...["-p", `127.0.0.1:${port}:3000`],
        // The same limit as in compose.yaml, so that a photo that needs more fails here first.
        ...["-v", `${photosVolume}:/photos`, "--memory", "1500m", "--memory-swap", "1500m"],
        ...["-e", `DATABASE_URL=${appDatabaseUrl}`],
        ...["-e", `APP_ORIGIN=${baseUrl}`],
        ...["-e", `SECRETS_KEY=${secretsKey}`],
        ...["-e", "CLIENT_ADDRESS_HEADER=X-Real-IP"],
        appImage,
      );
      return baseUrl;
    } catch (error) {
      if (attempt === 5) throw error;
      docker("rm", "-f", appName);
    }
  }
}

async function main(postgresImage: string) {
  await run("docker", ["build", "--target", "app", "--label", label, "-t", appImage, "."]);
  await run("docker", ["build", "--target", "tools", "--label", label, "-t", toolsImage, "."]);

  docker("network", "create", "--label", label, runId);
  docker("volume", "create", "--label", label, photosVolume);
  docker(
    ...["run", "-d", "--name", dbName, "--label", label, "--network", runId, "--user", "postgres"],
    ...["-p", "127.0.0.1::5432", "--tmpfs", "/var/lib/postgresql:mode=1777"],
    ...["-v", `${process.cwd()}/db/init:/docker-entrypoint-initdb.d:ro`],
    ...["-e", `POSTGRES_PASSWORD=${randomBytes(16).toString("hex")}`],
    ...["-e", `RECIPES_OWNER_PASSWORD=${ownerPassword}`],
    ...["-e", `RECIPES_APP_PASSWORD=${appPassword}`],
    postgresImage,
  );
  await waitFor("PostgreSQL", () => {
    try {
      docker("exec", dbName, "pg_isready", "-h", "127.0.0.1");
      return true;
    } catch {
      return false;
    }
  });

  const ownerUrl = (host: string) => `postgres://recipes_owner:${ownerPassword}@${host}/recipes`;
  for (const command of ["db/migrate.ts", "db/sample-data.ts"]) {
    await run("docker", [
      ...["run", "--rm", "--label", label, "--network", runId],
      ...["-e", `OWNER_DATABASE_URL=${ownerUrl(`${dbName}:5432`)}`],
      ...[toolsImage, "node", command],
    ]);
  }

  const baseUrl = await startApp();
  await waitFor("The app", async () => {
    const response = await fetch(`${baseUrl}/health`).catch(() => undefined);
    return response?.ok ?? false;
  });

  const env = {
    TEST_BASE_URL: baseUrl,
    TEST_DATABASE_URL: ownerUrl(docker("port", dbName, "5432").split("\n")[0] ?? ""),
    TEST_APP_IMAGE: appImage,
    TEST_APP_CONTAINER: appName,
    TEST_PHOTOS_VOLUME: photosVolume,
    TEST_TOOLS_IMAGE: toolsImage,
    TEST_NETWORK: runId,
    TEST_APP_DATABASE_URL: appDatabaseUrl,
    TEST_SECRETS_KEY: secretsKey,
    TEST_LABEL: label,
  };
  const all = files.length === 0;
  const suites: [boolean, string[]][] = [
    [all || httpFiles.length > 0, ["vitest", "run", ...httpFiles]],
    [all || browserFiles.length > 0, ["playwright", "test", ...browserFiles]],
  ];
  let failed = false;
  for (const [wanted, args] of suites) {
    if (!wanted || stopping) continue;
    await run("npx", args, env).catch(() => (failed = true));
  }
  if (failed) {
    if (!stopping) {
      console.error("\nApp log:");
      // Straight to the screen, because errors are on a stream of their own.
      await run("docker", ["logs", "--tail", "50", appName]);
    }
    throw new Error("Some tests failed");
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    stopping = true;
    child?.kill(signal);
    cleanUp();
    process.exit(1);
  });
}

try {
  await main(postgresImage);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  cleanUp();
}
