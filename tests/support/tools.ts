import { spawn } from "node:child_process";
import { baseUrl } from "./http.ts";

export type Step = [text: string, answer?: string];

/**
 * Runs a command in the tools image, in a real terminal made by `script`.
 * Each step is something to wait for and, for a question, what to type then.
 */
export function runTool(command: string, steps: Step[]) {
  const child = spawn("docker", [
    ...["run", "--rm", "-i", "--label", process.env.TEST_LABEL ?? "", "--network", process.env.TEST_NETWORK ?? ""],
    ...["-e", `DATABASE_URL=${process.env.TEST_APP_DATABASE_URL}`],
    ...["-e", `APP_ORIGIN=${baseUrl}`],
    process.env.TEST_TOOLS_IMAGE ?? "",
    ...["script", "-qec", command, "/dev/null"],
  ]);
  const waiting = [...steps];
  let screen = "";
  let seen = 0;
  const onOutput = (data: Buffer) => {
    screen += data.toString();
    for (let next = waiting[0]; next; next = waiting[0]) {
      const [text, answer] = next;
      const found = screen.indexOf(text, seen);
      if (found === -1) return;
      seen = found + text.length;
      waiting.shift();
      if (answer !== undefined) child.stdin.write(`${answer}\r`);
    }
  };
  child.stdout.on("data", onOutput);
  child.stderr.on("data", onOutput);
  const timer = setTimeout(() => child.kill(), 20_000);
  return new Promise<{ exitCode: number | null; screen: string }>((resolve) => {
    child.on("close", (exitCode) => {
      clearTimeout(timer);
      resolve({ exitCode, screen });
    });
  });
}
