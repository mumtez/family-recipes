/** The fixed list, in the order the contents show it. The database allows only these. */
export const categories = [
  "Breakfast",
  "Mains",
  "Soups",
  "Salads",
  "Sides and dips",
  "Breads",
  "Sweets",
  "Drinks",
] as const;

export type Category = (typeof categories)[number];
