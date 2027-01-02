import { addressId } from "#lib/address-id.ts";
import { categories, type Category } from "#lib/categories.ts";

/** What narrows the contents, and their order. It lives in the address, as /?q=lentil&person=2&category=Soups&favorites=yes&sort=rating. */
export type Filters = {
  q?: string | undefined;
  person?: number | undefined;
  category?: Category | undefined;
  /** Only the favorites of whoever is signed in. It means nothing for a visitor. */
  favorites?: "yes" | undefined;
  /** The best rated first. Otherwise the contents are by category. */
  sort?: "rating" | undefined;
};

/** Longer than anything worth searching for, and short enough to be cheap. */
export const longestSearch = 100;

/** Reads the filters from an address or a form. Anything unusable counts as not chosen. */
export function readFilters(values: URLSearchParams): Filters {
  // PostgreSQL text cannot hold a null character.
  const q = (values.get("q") ?? "").replaceAll("\0", "").trim().slice(0, longestSearch);
  return {
    q: q || undefined,
    person: addressId(values.get("person") ?? ""),
    category: categories.find((category) => category === values.get("category")),
    favorites: values.get("favorites") === "yes" ? "yes" : undefined,
    sort: values.get("sort") === "rating" ? "rating" : undefined,
  };
}

/** The filters as the end of an address: "?q=lentil", or "" when nothing is chosen. */
export function filterQuery(filters: Filters): string {
  const chosen = Object.entries(filters).filter(([, value]) => value !== undefined);
  if (chosen.length === 0) return "";
  return `?${new URLSearchParams(chosen.map(([name, value]) => [name, String(value)]))}`;
}
