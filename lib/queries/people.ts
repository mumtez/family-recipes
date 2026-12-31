import { query, transaction, type Query } from "#lib/db.ts";
import { withTrash } from "#lib/queries/trash.ts";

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
  /** 1 when they were added, and one more with each change. */
  version: number;
};

export async function findPerson(id: number, { everyone }: Seen): Promise<Person | undefined> {
  const [person] = await query<Person>(
    `SELECT id, name, arabic_name AS "arabicName", relation, story, revision AS version FROM people WHERE ${isSeen} AND id = $2`,
    [everyone, id],
  );
  return person;
}

/** What the book says about a person. */
export type NewPerson = Omit<Person, "id" | "version">;

/** Takes the `query` of a transaction, because a person is added together with a recipe. */
export async function addPerson(person: NewPerson, query: Query): Promise<number> {
  const [added] = await query<{ id: number }>(
    "INSERT INTO people (name, arabic_name, relation, story) VALUES ($1, $2, $3, $4) RETURNING id",
    [person.name, person.arabicName, person.relation, person.story],
  );
  if (!added) throw new Error("The person was not added");
  return added.id;
}

/**
 * `startedFrom` is the version that was on the screen. If the person has changed since, nothing
 * is saved and the newest version's number is returned. The same text again is not a change.
 */
export function changePerson(id: number, startedFrom: number, person: NewPerson): Promise<"changed" | "gone" | number> {
  const values = [id, person.name, person.arabicName, person.relation, person.story];
  return transaction(async (query) => {
    const [now] = await query<{ version: number; isSame: boolean }>(
      `SELECT revision AS version, (name, arabic_name, relation, story) IS NOT DISTINCT FROM ($2, $3, $4, $5) AS "isSame"
         FROM people WHERE id = $1 FOR NO KEY UPDATE`,
      values,
    );
    if (!now) return "gone";
    // First, so that pressing the button twice is not a conflict with oneself.
    if (now.isSame) return "changed";
    if (now.version !== startedFrom) return now.version;
    await query(
      `UPDATE people SET name = $2, arabic_name = $3, relation = $4, story = $5, revision = revision + 1 WHERE id = $1`,
      values,
    );
    return "changed";
  });
}

/** The recipes that keep a person from being deleted, drafts and the trash included. */
export type RecipeCounts = { inBook: number; inTrash: number };

async function countWithTrash(query: Query, personId: number): Promise<RecipeCounts> {
  const [counts] = await query<RecipeCounts>(
    `SELECT count(*) FILTER (WHERE deleted_at IS NULL)::integer AS "inBook",
            count(*) FILTER (WHERE deleted_at IS NOT NULL)::integer AS "inTrash"
       FROM recipes WHERE person_id = $1`,
    [personId],
  );
  return counts ?? { inBook: 0, inTrash: 0 };
}

export function countRecipesFrom(personId: number): Promise<RecipeCounts> {
  return withTrash((query) => countWithTrash(query, personId));
}

/** Deletes a person who has no recipes. Otherwise returns how many they have, and changes nothing. */
export function deletePerson(id: number): Promise<"deleted" | "gone" | RecipeCounts> {
  return withTrash(async (query) => {
    // Whatever gives them a recipe holds this row too, so the count stays right until the end.
    const found = await query("SELECT id FROM people WHERE id = $1 FOR UPDATE", [id]);
    if (found.length === 0) return "gone";
    const counts = await countWithTrash(query, id);
    if (counts.inBook + counts.inTrash > 0) return counts;
    await query("DELETE FROM people WHERE id = $1", [id]);
    return "deleted";
  });
}
