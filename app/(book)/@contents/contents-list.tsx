import { categories } from "#lib/categories.ts";
import { filterQuery, readFilters } from "#lib/filters.ts";
import { visibleRecipeStatuses } from "#lib/permissions.ts";
import { listRecipes } from "#lib/queries/recipes.ts";
import { currentViewer } from "#lib/session.ts";
import { RecipeLine } from "../recipe-line.tsx";
import styles from "./contents-list.module.css";
import { ShowAllLink } from "./show-all-link.tsx";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * The recipes in the contents, by category, narrowed by the filters in the address.
 * It is a page in a slot of its own because a layout cannot read the filters.
 */
export async function ContentsList({ searchParams }: Props) {
  const values = Object.entries(await searchParams).map(([name, value]) => [name, [value].flat()[0] ?? ""]);
  const filters = readFilters(new URLSearchParams(values));
  const isFiltered = filterQuery(filters) !== "";
  const recipes = await listRecipes(visibleRecipeStatuses(await currentViewer()), filters);
  const sections = [...categories, null]
    .map((category) => ({
      heading: category ?? "More recipes",
      recipes: recipes.filter((recipe) => recipe.category === category),
    }))
    .filter((section) => section.recipes.length > 0);

  return (
    <div className={styles.list}>
      {/* Always here, so that screen readers announce it when the filters change. */}
      <p role="status" className={styles.count}>
        {isFiltered && found(recipes.length)}
        {!isFiltered && recipes.length === 0 && "No recipes have been added yet."}
      </p>
      {isFiltered && <ShowAllLink className={styles.showAll} />}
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
    </div>
  );
}

function found(count: number): string {
  if (count === 0) return "No recipes match.";
  return count === 1 ? "1 recipe matches." : `${count} recipes match.`;
}
