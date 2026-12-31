import { accessSync, constants } from "node:fs";
import path from "node:path";

const PHOTO_STORAGE_MB = 5000;

/**
 * The site's settings, checked once at startup.
 * A new one needs a line here, in .env.example, compose.yaml and scripts/test.ts.
 */
const checks: Record<string, (value: string) => boolean> = {
  DATABASE_URL: (value) => value !== "",
  // The address people type, with no path or final slash: https://recipes.example.com
  APP_ORIGIN: (value) => URL.canParse(value) && new URL(value).origin === value,
  // Encrypts the secrets that must be readable again. 32 random bytes, as hexadecimal.
  SECRETS_KEY: (value) => /^[0-9a-f]{64}$/i.test(value),
  // Optional: the header in which the proxy in front of the site puts the visitor's address.
  // Set it only if the proxy always overwrites or adds to it, or visitors could forge it.
  CLIENT_ADDRESS_HEADER: (value) => /^[A-Za-z0-9-]*$/.test(value),
  // The folder for photos. The app image sets it. A volume there must belong to the site's own user.
  PHOTOS_DIR: (value) => path.isAbsolute(value) && canWriteTo(value),
  // Optional: how much room all photos together may take, in megabytes.
  PHOTO_STORAGE_MB: (value) => /^([1-9]\d{0,8})?$/.test(value),
};

function canWriteTo(folder: string): boolean {
  try {
    accessSync(/* turbopackIgnore: true */ folder, constants.W_OK | constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function photoStorageBytes(): number {
  return Number(process.env.PHOTO_STORAGE_MB || PHOTO_STORAGE_MB) * 1_000_000;
}

/** The names of settings that are missing or unusable. Values are never reported. */
export function unusableSettings(): string[] {
  return Object.entries(checks)
    .filter(([name, isUsable]) => !isUsable(process.env[name] ?? ""))
    .map(([name]) => name);
}
