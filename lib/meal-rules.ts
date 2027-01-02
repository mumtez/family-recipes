// What a meal can hold, for the server and the pages alike.

export const RECIPES_PER_MEAL = 20;
export const PHOTOS_PER_MEAL = 10;

/** What a meal is called: its name or, without one, its day. */
export function shownMealName({ name, eatenOn }: { name: string | null; eatenOn: string }): string {
  return name ?? shownDay(eatenOn);
}

/** "Friday, January 1, 2027". A day has no time zone, so it is the same for every reader. */
export function shownDay(eatenOn: string): string {
  return new Date(`${eatenOn}T00:00:00Z`).toLocaleDateString("en-US", { dateStyle: "full", timeZone: "UTC" });
}
