import { query } from "#lib/db.ts";

export type PersonName = { id: number; name: string };

export function listPeople(): Promise<PersonName[]> {
  return query<PersonName>("SELECT id, name FROM people ORDER BY lower(name), id");
}
