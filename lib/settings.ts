/**
 * Settings the site cannot run without, checked once at startup.
 * A new secret needs a line here, in .env.example, compose.yaml and scripts/test.ts.
 */
const checks: Record<string, (value: string) => boolean> = {
  DATABASE_URL: (value) => value !== "",
  // The address people type, with no path or final slash: https://recipes.example.com
  APP_ORIGIN: (value) => URL.canParse(value) && new URL(value).origin === value,
};

/** The names of settings that are missing or unusable. Values are never reported. */
export function unusableSettings(): string[] {
  return Object.entries(checks)
    .filter(([name, isUsable]) => !isUsable(process.env[name] ?? ""))
    .map(([name]) => name);
}
