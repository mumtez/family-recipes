// Creates .env from .env.example, or adds settings that an older .env lacks.
// A value of "generate" becomes a random secret. Existing values are never changed.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const example = readFileSync(".env.example", "utf8");
const current = existsSync(".env") ? readFileSync(".env", "utf8") : "";
const nameOf = (line: string) => /^([A-Z][A-Z0-9_]*)=/.exec(line)?.[1];
const existing = new Set(current.split("\n").map(nameOf));

const added = example
  .split("\n")
  .filter((line) => {
    const name = nameOf(line);
    return name !== undefined && !existing.has(name);
  })
  .map((line) => line.replace(/=generate$/, () => `=${randomBytes(32).toString("hex")}`));

if (added.length > 0) {
  const separator = current === "" || current.endsWith("\n") ? "" : "\n";
  writeFileSync(".env", `${current}${separator}${added.join("\n")}\n`, { mode: 0o600 });
}
console.log(added.length > 0 ? `Added to .env: ${added.map(nameOf).join(", ")}` : ".env is complete");
