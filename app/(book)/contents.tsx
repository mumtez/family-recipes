import { categories } from "#lib/categories.ts";
import { visibleRecipeStatuses } from "#lib/permissions.ts";
import { listPeople } from "#lib/queries/people.ts";
import { listRecipes } from "#lib/queries/recipes.ts";
import { AccountControl } from "./account-control.tsx";
import { ContentsPane } from "./contents-pane.tsx";
import styles from "./contents.module.css";
import { CurrentLink } from "./current-link.tsx";
import { RecipeLine } from "./recipe-line.tsx";

/** The catalog, set like a book's table of contents. */
export async function Contents() {
  const [people, recipes] = await Promise.all([listPeople(), listRecipes(visibleRecipeStatuses())]);
  const sections = [...categories, null]
    .map((category) => ({
      heading: category ?? "More recipes",
      recipes: recipes.filter((recipe) => recipe.category === category),
    }))
    .filter((section) => section.recipes.length > 0);

  return (
    <ContentsPane>
      {/* Tools for finding a recipe, and links that are not recipes, sit here above the list. */}
      <AccountControl />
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

      {sections.length === 0 && <p className={styles.empty}>No recipes have been added yet.</p>}
      {sections.map((section) => (
        <section key={section.heading} className={styles.category}>
          <h2>{section.heading}</h2>
          <ul>
            {section.recipes.map((recipe) => (
              <li key={recipe.id}>
                <RecipeLine recipe={recipe} detail={recipe.personName} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </ContentsPane>
  );
}
