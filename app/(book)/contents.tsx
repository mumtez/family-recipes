import Link from "next/link";
import type { ReactNode } from "react";
import { canAddRecipes, canOpenTrash, canRateAndKeepFavorites, canSeeEveryPerson } from "#lib/permissions.ts";
import { listPeople } from "#lib/queries/people.ts";
import { currentViewer } from "#lib/session.ts";
import { ContentsPane } from "./contents-pane.tsx";
import styles from "./contents.module.css";
import { CurrentLink } from "./current-link.tsx";
import { FilterForm } from "./filter-form.tsx";

/** The catalog, set like a book's table of contents. The list itself is the @contents slot. */
export async function Contents({ children }: { children: ReactNode }) {
  const viewer = await currentViewer();
  const people = await listPeople({ everyone: canSeeEveryPerson(viewer) });

  return (
    <ContentsPane>
      {/* Tools for finding a recipe, and links that are not recipes, sit here above the list. */}
      <FilterForm people={people} hasFavorites={canRateAndKeepFavorites(viewer)} />
      {canAddRecipes(viewer) && (
        <p>
          <CurrentLink href="/recipes/new" className={styles.person}>
            Add a recipe
          </CurrentLink>
        </p>
      )}
      {canOpenTrash(viewer) && (
        <p>
          <Link href="/admin/trash" prefetch={false} className={styles.person}>
            Trash
          </Link>
        </p>
      )}
      {people.length > 0 && (
        <ul className={styles.people} aria-label="People">
          {people.map((person) => (
            <li key={person.id}>
              <CurrentLink href={`/people/${person.id}`} className={styles.person}>
                <bdi>{person.name}</bdi>
              </CurrentLink>
            </li>
          ))}
        </ul>
      )}
      {children}
    </ContentsPane>
  );
}
