import { query } from "#lib/db.ts";

export type PersonName = { id: number; name: string };

export function listPeople(): Promise<PersonName[]> {
  return query<PersonName>("SELECT id, name FROM people ORDER BY lower(name), id");
}

export type Person = PersonName & {
  arabicName: string | null;
  relation: string | null;
  story: string | null;
};

export async function findPerson(id: number): Promise<Person | undefined> {
  const [person] = await query<Person>(
    `SELECT id, name, arabic_name AS "arabicName", relation, story FROM people WHERE id = $1`,
    [id],
  );
  return person;
}
