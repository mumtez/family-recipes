import { query, type Query } from "#lib/db.ts";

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

export type NewPerson = Omit<Person, "id">;

/** Takes the `query` of a transaction, because a person is added together with a recipe. */
export async function addPerson(person: NewPerson, query: Query): Promise<number> {
  const [added] = await query<{ id: number }>(
    "INSERT INTO people (name, arabic_name, relation, story) VALUES ($1, $2, $3, $4) RETURNING id",
    [person.name, person.arabicName, person.relation, person.story],
  );
  if (!added) throw new Error("The person was not added");
  return added.id;
}
