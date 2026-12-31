import { request } from "./http.ts";

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#x27": "'" };
export const decode = (text: string) => text.replace(/&(amp|lt|gt|quot|#x27);/g, (_, name) => entities[name] ?? "");

function attribute(tag: string, name: string): string | undefined {
  const value = new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1];
  return value === undefined ? undefined : decode(value);
}

type Form = { address: string; isMultipart: boolean; values: Map<string, string>; headers: Record<string, string> | undefined };

/**
 * Opens a page and finds the form behind the named button, ready for `sendForm`.
 * `html` is the page when it is already open, such as the answer to a form sent before.
 */
export async function openForm(
  path: string,
  button: string,
  { headers, html }: { headers?: Record<string, string> | undefined; html?: string } = {},
): Promise<Form> {
  html ??= await (await request(path, { headers })).text();
  const form = (html.match(/<form\b.*?<\/form>/gs) ?? []).find((candidate) =>
    [...candidate.matchAll(/<button\b[^>]*>(.*?)<\/button>/gs)].some(([, text]) => text === button),
  );
  if (!form) throw new Error(`${path} has no form with a button "${button}"`);
  const formTag = /<form\b[^>]*>/.exec(form)?.[0] ?? "";

  const values = new Map<string, string>();
  for (const [tag] of form.matchAll(/<input\b[^>]*type="hidden"[^>]*>/g)) {
    values.set(attribute(tag, "name") ?? "", attribute(tag, "value") ?? "");
  }
  // A form with several buttons learns from the button's own name and value which was pressed.
  const pressed = [...form.matchAll(/<button\b[^>]*>(.*?)<\/button>/gs)].find(([, text]) => text === button)?.[0] ?? "";
  const buttonName = attribute(pressed, "name");
  if (buttonName) values.set(buttonName, attribute(pressed, "value") ?? "");
  const isMultipart = attribute(formTag, "enctype") === "multipart/form-data";
  return { address: attribute(formTag, "action") || path, isMultipart, values, headers };
}

/** Sends an open form. It can be sent again, as from a page that was left open. */
export function sendForm(
  { address, isMultipart, values, headers }: Form,
  fields: Record<string, string> = {},
  changeHeaders: Record<string, string> = {},
): Promise<Response> {
  const body = isMultipart ? new FormData() : new URLSearchParams();
  for (const [name, value] of new Map([...values, ...Object.entries(fields)])) body.append(name, value);
  return request(address, { method: "POST", headers: { ...headers, ...changeHeaders }, body });
}

/**
 * Opens a page and sends the form behind the named button, as a browser does before any
 * script has loaded. This works for Server Actions and for forms with an address of their own.
 * `headers` go on both requests; `changeHeaders` only on the one that sends the form.
 * `beforeSending` is for what happens on the site while the page is open.
 */
export async function submitForm(
  path: string,
  button: string,
  fields: Record<string, string> = {},
  options: { headers?: Record<string, string>; changeHeaders?: Record<string, string>; beforeSending?: () => Promise<unknown> } = {},
): Promise<Response> {
  const form = await openForm(path, button, { headers: options.headers });
  await options.beforeSending?.();
  return sendForm(form, fields, options.changeHeaders);
}
