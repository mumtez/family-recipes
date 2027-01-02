export type RecipeLink = {
  /** What someone called it, or null. */
  name: string | null;
  url: string;
  /** Where it goes, such as "youtube.com". In plain letters, so that no other alphabet can imitate it. */
  site: string;
};

export const longestLink = 2_000;
export const longestLinkName = 120;
export const mostLinks = 10;

const isAddress = (word: string) => /^https?:\/\//i.test(word);

/**
 * Reads a line with one address and perhaps a name around it. Anything but a plain web address
 * is a problem, so what comes out is safe in a link. The site itself never opens it.
 */
export function readLink(line: string): RecipeLink | { problem: string } {
  const words = line.split(" ");
  const [address, second] = words.filter(isAddress);
  if (address === undefined) return { problem: "needs an address that starts with https:// or http://" };
  if (second !== undefined) return { problem: "has more than one address. Put each on a line of its own" };
  if (!URL.canParse(address)) return { problem: "has an address that does not work. Copy it again" };

  const url = new URL(address);
  if (url.username || url.password) return { problem: "has an address with a username or password in it" };
  if (url.href.length > longestLink) return { problem: "has an address that is too long" };
  const name = words
    .filter((word) => word !== address)
    .join(" ")
    .replace(/\s*[:–—-]$/, "");
  if (name.length > longestLinkName) return { problem: `has a name that is too long. Use at most ${longestLinkName} characters` };
  return { name: name || null, url: url.href, site: url.host.replace(/^www\./, "") };
}

/** A link as its line is stored, with the name first. */
export const linkLine = ({ name, url }: RecipeLink) => (name === null ? url : `${name} ${url}`);
