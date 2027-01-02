import type { Metadata } from "next";
import Link from "next/link";
import { addressId } from "#lib/address-id.ts";
import { shownDay, shownMealName } from "#lib/meal-rules.ts";
import { visibleRecipeStatuses } from "#lib/permissions.ts";
import { listMeals } from "#lib/queries/meals.ts";
import page from "../(book)/book-page.module.css";
import { PhotoImage } from "../(book)/photos/photo.tsx";
import { requireReader } from "./load.ts";
import { MealPage } from "./meal-page.tsx";
import styles from "./meals.module.css";

const MEALS_PER_PAGE = 24;

export async function generateMetadata(): Promise<Metadata> {
  await requireReader();
  return { title: "Meals" };
}

export default async function MealsPage({ searchParams }: PageProps<"/meals">) {
  const viewer = await requireReader();
  const asked = (await searchParams).page;
  const place = (typeof asked === "string" && addressId(asked)) || 1;
  const { meals, hasMore } = await listMeals(visibleRecipeStatuses(viewer), {
    count: MEALS_PER_PAGE,
    skip: (place - 1) * MEALS_PER_PAGE,
  });

  return (
    <MealPage title="Meals">
      <p className={page.quiet}>What we ate together, and who was there. Only people who are signed in can see this.</p>
      <p>
        <Link href="/meals/new" prefetch={false} className={styles.add}>
          Add a meal
        </Link>
      </p>
      {meals.length === 0 && <p className={page.quiet}>{place === 1 ? "No meals yet." : "No earlier meals."}</p>}
      <ol className={styles.meals}>
        {meals.map((meal, index) => (
          <li key={meal.id} className={styles.meal}>
            {/* The link is the heading, and its area covers the card, so the photo is not a second one. */}
            {meal.photo ? (
              <PhotoImage
                photo={meal.photo}
                name=""
                address="/photos/meals"
                sizes="(min-width: 900px) 20rem, (min-width: 600px) 45vw, 90vw"
                className={styles.cover}
                isLazy={index > 2}
              />
            ) : (
              <div className={styles.noCover} />
            )}
            <h2>
              <Link href={`/meals/${meal.id}`} prefetch={false} className={styles.open} dir="auto">
                {shownMealName(meal)}
              </Link>
            </h2>
            {meal.name && <p className={styles.detail}>{shownDay(meal.eatenOn)}</p>}
            {meal.recipes.length > 0 && <Names label="Recipes" names={meal.recipes} />}
            {meal.tagged.length > 0 && <Names label="With" names={meal.tagged} />}
          </li>
        ))}
      </ol>
      {(place > 1 || hasMore) && (
        <nav aria-label="More meals" className={styles.more}>
          {place > 1 && (
            <Link href={place === 2 ? "/meals" : `/meals?page=${place - 1}`} prefetch={false}>
              Later meals
            </Link>
          )}
          {hasMore && (
            <Link href={`/meals?page=${place + 1}`} prefetch={false}>
              Earlier meals
            </Link>
          )}
        </nav>
      )}
    </MealPage>
  );
}

/** Each name on its own, so that Arabic and English ones do not run into each other. */
function Names({ label, names }: { label: string; names: string[] }) {
  return (
    <p className={styles.detail}>
      {label}:{" "}
      {names.map((name, index) => (
        <span key={index}>
          {index > 0 && ", "}
          <bdi>{name}</bdi>
        </span>
      ))}
    </p>
  );
}
