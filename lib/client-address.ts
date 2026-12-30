import { isIP } from "node:net";

/**
 * The visitor's address for rate limits, or undefined when it cannot be known.
 * It is read only from the header named in CLIENT_ADDRESS_HEADER, because a visitor can
 * send any other header with any address in it.
 */
export function clientAddress(headers: Headers): string | undefined {
  const name = process.env.CLIENT_ADDRESS_HEADER;
  if (!name) return undefined;
  // In a list, the last address is the one our own proxy added.
  const address = headers.get(name)?.split(",").at(-1)?.trim() ?? "";
  if (isIP(address) === 6) return ipv6Network(address);
  return isIP(address) === 4 ? address : undefined;
}

/** One home or phone has a whole /64 network of IPv6 addresses, so the network is what counts. */
function ipv6Network(address: string): string {
  const embedded = /^::ffff:([\d.]+)$/i.exec(address)?.[1];
  if (embedded) return embedded;
  const [start = "", end] = (address.split("%")[0] ?? "").split("::");
  const groups = (text: string) => (text === "" ? [] : text.split(":"));
  const parts = groups(start);
  if (end !== undefined) {
    // "::" stands for as many zeros as it takes to make eight groups.
    const zeros = 8 - parts.length - groups(end).length;
    parts.push(...Array<string>(zeros).fill("0"), ...groups(end));
  }
  return parts
    .slice(0, 4)
    .map((part) => parseInt(part, 16).toString(16))
    .join(":");
}
