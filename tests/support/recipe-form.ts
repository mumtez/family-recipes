import { decode, submitForm } from "./forms.ts";
import { request } from "./http.ts";

type Send = {
  headers: Record<string, string>;
  changeHeaders?: Record<string, string>;
  beforeSending?: () => Promise<unknown>;
};

export const addRecipe = (button: "Publish" | "Save as draft", fields: Record<string, string>, options: Send) =>
  submitForm("/recipes/new", button, fields, options);

/** The buttons say what they do to the recipe as it is: a draft, a published one, or one that has moved on. */
type EditButton =
  | "Publish"
  | "Save as draft"
  | "Save changes"
  | "Hide from visitors and save as a draft"
  | "Save mine instead";

export const editRecipe = (address: string, button: EditButton, fields: Record<string, string>, options: Send) => submitForm(`${address}/edit`, button, fields, options);

/** The address of the recipe that sending the form led to. */
export function savedAddress(response: Response): string {
  const address = response.headers.get("Location") ?? "";
  if (response.status !== 303 || !/^\/recipes\/\d+$/.test(address)) {
    throw new Error(`Nothing was saved: ${response.status} ${address}`);
  }
  return address;
}

/** The open page, without the contents beside it. */
export async function readPage(path: string, headers: Record<string, string> = {}) {
  const html = await (await request(path, { headers })).text();
  return pageIn(html);
}

export const pageIn = (html: string) => /<main id="page".*?<\/main>/s.exec(html)?.[0] ?? "no page found";

/** What the form holds, by field name, as text. */
export function typedIn(html: string): Record<string, string> {
  const page = pageIn(html);
  const typed: Record<string, string> = {};
  for (const [tag] of page.matchAll(/<input\b(?![^>]*type="hidden")[^>]*>/g)) {
    typed[/\sname="([^"]*)"/.exec(tag)?.[1] ?? ""] = decode(/\svalue="([^"]*)"/.exec(tag)?.[1] ?? "");
  }
  for (const [, tag = "", text = ""] of page.matchAll(/<textarea\b([^>]*)>(.*?)<\/textarea>/gs)) {
    // Browsers drop one line break right after the tag.
    typed[/\sname="([^"]*)"/.exec(tag)?.[1] ?? ""] = decode(text.replace(/^\n/, ""));
  }
  for (const [, tag = "", options = ""] of page.matchAll(/<select\b([^>]*)>(.*?)<\/select>/gs)) {
    const chosen = /<option\b[^>]*\sselected[^>]*>/.exec(options)?.[0] ?? "";
    typed[/\sname="([^"]*)"/.exec(tag)?.[1] ?? ""] = decode(/\svalue="([^"]*)"/.exec(chosen)?.[1] ?? "");
  }
  return typed;
}

/** The problems shown on the form, by the name of the field each one belongs to. */
export function problemsIn(html: string): Record<string, string> {
  const page = pageIn(html);
  const problems: Record<string, string> = {};
  for (const [tag] of page.matchAll(/<(?:input|select|textarea)\b[^>]*aria-invalid="true"[^>]*>/g)) {
    const name = /\sname="([^"]*)"/.exec(tag)?.[1] ?? "";
    const ids = (/aria-describedby="([^"]*)"/.exec(tag)?.[1] ?? "").split(" ");
    const id = ids.find((each) => each.endsWith("-problem"));
    problems[name] = decode(new RegExp(`id="${id}"[^>]*>(.*?)</`, "s").exec(page)?.[1] ?? "no problem found");
  }
  return problems;
}
