"use client";

import { useActionState, useEffect, useRef } from "react";
import type { Photo } from "#lib/queries/photos.ts";
import { PhotoImage } from "../../../(book)/photos/photo.tsx";
import styles from "../../../(book)/photos/photos.module.css";
import { removeMealPhoto } from "./actions.ts";

/** A meal's photos, each with a way to remove it. */
export function MealPhotoList({ photos, name }: { photos: Photo[]; name: string }) {
  // For the whole list, because the answer has to outlive the photo it is about.
  const [state, remove, isPending] = useActionState(removeMealPhoto, {});
  const answer = useRef<HTMLParagraphElement>(null);

  // The button that was pressed is gone, and the keyboard would start again at the top of the page.
  useEffect(() => {
    if (state.done || state.problem) answer.current?.focus();
  }, [state]);

  return (
    <>
      <p ref={answer} role="status" tabIndex={-1} className={state.problem ? styles.problem : styles.status}>
        {state.problem ?? state.done}
      </p>
      <ol className={styles.photos}>
        {photos.map((photo, index) => (
          <li key={photo.id} className={styles.card}>
            <PhotoImage
              photo={photo}
              name={`Photo ${index + 1} of ${name}`}
              address="/photos/meals"
              sizes="(min-width: 600px) 12rem, 90vw"
              className={styles.thumbnail}
              isLazy={index > 2}
            />
            <div>
              <h2>Photo {index + 1}</h2>
              {/* Opening this is the first step and the button inside the second, with or without scripts. */}
              <details name="remove-photo" className={styles.remove}>
                <summary>Remove</summary>
                <form action={remove}>
                  <input type="hidden" name="photoId" value={photo.id} />
                  <p>Remove this photo for good?</p>
                  <button disabled={isPending} className={styles.button}>
                    Remove photo
                  </button>
                </form>
              </details>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
