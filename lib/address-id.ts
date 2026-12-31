/** The number of a row in an address such as /recipes/12, or undefined if it cannot be one of ours. */
export function addressId(text: string): number | undefined {
  // Up to nine digits always fits a PostgreSQL integer.
  return /^[1-9]\d{0,8}$/.test(text) ? Number(text) : undefined;
}
