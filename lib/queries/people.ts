import { query } from "#lib/db.ts";

export type PersonName = { id: number; name: string };

/** `everyone` includes people without a published recipe. The permissions module says who may see them. */
type Seen = { everyone: boolean };

const isSeen = `($1 OR EXISTS (
  SELECT FROM recipes WHERE person_id = people.id AND status = 'published'
))`;

export function listPeople({ everyone }: Seen): Promise<PersonName[]> {
  return query<PersonName>(`SELECT id, name FROM people WHERE ${isSeen} ORDER BY lower(name), id`, [everyone]);
}

export type Person = PersonName & {
  arabicName: string | null;
  relation: string | null;
  story: string | null;
};

export async function findPerson(id: number, { everyone }: Seen): Promise<Person | undefined> {
  const [person] = await query<Person>(
    `SELECT id, name, arabic_name AS "arabicName", relation, story FROM people WHERE ${isSeen} AND id = $2`,
    [everyone, id],
  );
  return person;
}
