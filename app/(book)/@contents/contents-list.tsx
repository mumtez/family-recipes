import { categories } from "#lib/categories.ts";
import { filterQuery, readFilters } from "#lib/filters.ts";
import { canRateAndKeepFavorites, visibleRecipeStatuses } from "#lib/permissions.ts";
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
  const { favorites, ...filters } = readFilters(new URLSearchParams(values));
  const viewer = await currentViewer();
  // Anyone else who opens such an address gets the usual list.
  const favoritesOf = favorites && canRateAndKeepFavorites(viewer) ? viewer.id : undefined;
  const isNarrowed = filterQuery(filters) !== "";
  const isFiltered = isNarrowed || favoritesOf !== undefined;
  const recipes = await listRecipes(visibleRecipeStatuses(viewer), filters, favoritesOf);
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
        {isFiltered && (recipes.length > 0 ? found(recipes.length) : nothingFound(isNarrowed, favoritesOf !== undefined))}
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
  return count === 1 ? "1 recipe matches." : `${count} recipes match.`;
}

function nothingFound(isNarrowed: boolean, onlyFavorites: boolean): string {
  if (!onlyFavorites) return "No recipes match.";
  if (isNarrowed) return "None of your favorites match.";
  return "You have no favorites yet. Open a recipe you like and choose “Add to favorites”.";
}
