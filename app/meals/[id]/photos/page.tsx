import type { Metadata } from "next";
import Link from "next/link";
import { PHOTOS_PER_MEAL, shownMealName } from "#lib/meal-rules.ts";
import { asPhotoProblem } from "#lib/photo-rules.ts";
import { listMealPhotos } from "#lib/queries/meal-photos.ts";
import page from "../../../(book)/book-page.module.css";
import styles from "../../../(book)/photos/photos.module.css";
import { UploadForm } from "../../../(book)/photos/upload-form.tsx";
import { openMealToChange } from "../../load.ts";
import { MealPage } from "../../meal-page.tsx";
import { MealPhotoList } from "./photo-list.tsx";

export async function generateMetadata({ params }: PageProps<"/meals/[id]/photos">): Promise<Metadata> {
  return { title: `Photos of “${shownMealName((await openMealToChange((await params).id)).meal)}”` };
}

export default async function MealPhotosPage({ params, searchParams }: PageProps<"/meals/[id]/photos">) {
  const { meal } = await openMealToChange((await params).id);
  const photos = await listMealPhotos(meal.id);
  const room = PHOTOS_PER_MEAL - photos.length;
  const name = shownMealName(meal);

  return (
    <MealPage title="Photos">
      <p className={page.quiet}>
        Of{" "}
        <Link href={`/meals/${meal.id}`} prefetch={false} className={styles.back}>
          <bdi>{name}</bdi>
        </Link>
      </p>
      <p className={page.quiet}>
        {room === 0
          ? `This meal has ${PHOTOS_PER_MEAL} photos, which is the most it can have.`
          : `The meal is saved. It can have up to ${PHOTOS_PER_MEAL} photos, and the first one stands for it in the list of meals.`}
      </p>
      <UploadForm
        action={`/meals/${meal.id}/photos/upload`}
        label="Add photos"
        room={room}
        problem={asPhotoProblem((await searchParams).problem)}
      />
      <MealPhotoList photos={photos} name={name} />
      <p className={page.quiet}>
        <Link href={`/meals/${meal.id}`} prefetch={false} className={styles.back}>
          See the meal
        </Link>
      </p>
    </MealPage>
  );
}
