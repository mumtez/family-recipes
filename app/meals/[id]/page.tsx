import type { Metadata } from "next";
import Link from "next/link";
import { shownDay, shownMealName } from "#lib/meal-rules.ts";
import { canChangeMeal, visibleRecipeStatuses } from "#lib/permissions.ts";
import { listMealComments } from "#lib/queries/meal-comments.ts";
import { listMealPhotos } from "#lib/queries/meal-photos.ts";
import { listMealRecipes, listTagged } from "#lib/queries/meals.ts";
import { shownTitle } from "#lib/recipe-title.ts";
import page from "../../(book)/book-page.module.css";
import { PhotoFigure } from "../../(book)/photos/photo-figure.tsx";
import { CommentSection } from "../../(book)/recipes/[id]/comments/comment-section.tsx";
import { openMeal } from "../load.ts";
import { MealPage } from "../meal-page.tsx";
import styles from "../meals.module.css";
import { changeMealComment, removeMealComment, writeMealComment } from "./comments/actions.ts";

export async function generateMetadata({ params }: PageProps<"/meals/[id]">): Promise<Metadata> {
  return { title: shownMealName((await openMeal((await params).id)).meal) };
}

export default async function OneMealPage({ params }: PageProps<"/meals/[id]">) {
  const { viewer, meal } = await openMeal((await params).id);
  const [photos, recipes, tagged, comments] = await Promise.all([
    listMealPhotos(meal.id),
    listMealRecipes(meal.id, visibleRecipeStatuses(viewer)),
    listTagged(meal.id),
    listMealComments(meal.id),
  ]);
  const name = shownMealName(meal);

  return (
    <MealPage title={name} back={{ href: "/meals", text: "Back to meals" }}>
      {meal.name && <p className={page.quiet}>{shownDay(meal.eatenOn)}</p>}
      <p className={page.quiet}>
        Posted by <bdi>{meal.postedByName}</bdi>
      </p>
      {canChangeMeal(viewer, meal) && (
        <p className={styles.links}>
          <Link href={`/meals/${meal.id}/edit`} prefetch={false} className={styles.link}>
            Edit this meal
          </Link>
          <Link href={`/meals/${meal.id}/photos`} prefetch={false} className={styles.link}>
            {photos.length > 0 ? "Change photos" : "Add photos"}
          </Link>
        </p>
      )}
      {photos.map((photo, index) => (
        <PhotoFigure
          key={photo.id}
          photo={photo}
          name={`Photo ${index + 1} of ${name}`}
          address="/photos/meals"
          isLazy={index > 0}
        />
      ))}

      {recipes.length > 0 && (
        <section aria-labelledby="recipes">
          <h2 id="recipes">What we ate</h2>
          <ul className={styles.list}>
            {recipes.map((recipe) => (
              <li key={recipe.id}>
                <Link href={`/recipes/${recipe.id}`} prefetch={false} className={styles.link}>
                  <span dir="auto">{shownTitle(recipe)}</span>
                </Link>
                {/* Two people's versions of a dish can have the same title. */}
                <span className={styles.detail}>
                  From <bdi>{recipe.personName}</bdi>
                </span>
                {recipe.chefName && (
                  <span className={styles.detail}>
                    Chef: <bdi>{recipe.chefName}</bdi>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {tagged.length > 0 && (
        <section aria-labelledby="tagged">
          <h2 id="tagged">Who was there</h2>
          <ul className={styles.tagged}>
            {tagged.map((account) => (
              <li key={account.id}>
                <bdi>{account.name}</bdi>
              </li>
            ))}
          </ul>
        </section>
      )}
      <CommentSection
        viewer={viewer}
        comments={comments}
        about={{ name: "mealId", value: meal.id }}
        write={writeMealComment}
        change={changeMealComment}
        remove={removeMealComment}
      />
    </MealPage>
  );
}
