import { testPassword } from "./accounts.ts";
import { submitForm } from "./forms.ts";

export const noLongerWorks = "This link no longer works. Ask the admin for a new one.";

/** The invite or reset link a page shows the admin. */
export function linkIn(html: string): string {
  return /value="([^"]*#[\w-]+)"/.exec(html)?.[1] ?? "no link found";
}

export function alertIn(html: string): string | undefined {
  return /<p[^>]*role="alert"[^>]*>(.*?)<\/p>/s.exec(html)?.[1];
}

/** Sends the form behind a link. In a browser, a script moves the part after "#" into it. */
function sendLinkForm(link: string, button: string, password: string, passwordAgain: string) {
  const { pathname, hash } = new URL(link);
  return submitForm(pathname, button, { token: hash.slice(1), password, passwordAgain });
}

export const acceptInvite = (link: string, password = testPassword, passwordAgain = password) =>
  sendLinkForm(link, "Create my account", password, passwordAgain);

export const acceptReset = (link: string, password = testPassword, passwordAgain = password) =>
  sendLinkForm(link, "Change my password", password, passwordAgain);
