"use client";

import { useActionState, useEffect, useRef } from "react";
import type { Photo, PhotoMove } from "#lib/queries/photos.ts";
import { PhotoImage } from "../../../photos/photo.tsx";
import styles from "../../../photos/photos.module.css";
import { captionPhoto, placePhoto, removePhoto, type PhotoState } from "./actions.ts";

/** What a recipe's photos are, with buttons to change them. It works before scripts load. */
export function PhotoList({ photos, title }: { photos: Photo[]; title: string }) {
  // For the whole list, because the answer has to outlive the photo it is about.
  const [state, remove, isPending] = useActionState(removePhoto, {});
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
          <PhotoCard
            key={photo.id}
            photo={photo}
            title={title}
            place={index + 1}
            count={photos.length}
            remove={remove}
            isRemoving={isPending}
          />
        ))}
      </ol>
    </>
  );
}

type CardProps = {
  photo: Photo;
  title: string;
  place: number;
  count: number;
  remove: (formData: FormData) => void;
  isRemoving: boolean;
};

function PhotoCard({ photo, title, place, count, remove, isRemoving }: CardProps) {
  const [placed, move, isMoving] = useActionState(placePhoto, {});
  const [captioned, saveCaption, isSaving] = useActionState(captionPhoto, {});
  const moves = useRef<HTMLFormElement>(null);

  // Moving takes the photo to another place on the page, and at either end takes a button away.
  useEffect(() => {
    if (!placed.move || !moves.current) return;
    const button =
      moves.current.querySelector<HTMLElement>(`button[value="${placed.move}"]`) ??
      moves.current.querySelector<HTMLElement>("button");
    button?.focus();
  }, [placed]);

  const name = place === 1 ? "Main photo" : `Photo ${place}`;
  const moveButton = (value: PhotoMove, text: string) => (
    <button
      name="move"
      value={value}
      aria-label={`${text}: ${name.toLowerCase()}`}
      disabled={isMoving}
      className={styles.link}
    >
      {text}
    </button>
  );

  return (
    <li className={styles.card}>
      <PhotoImage photo={photo} name={title} sizes="(min-width: 600px) 12rem, 90vw" className={styles.thumbnail} isLazy />
      <div>
        <h2>{name}</h2>
        {count > 1 && (
          <form ref={moves} action={move} className={styles.choices}>
            <input type="hidden" name="photoId" value={photo.id} />
            {place > 1 && moveButton("main", "Make main photo")}
            {place > 1 && moveButton("earlier", "Move earlier")}
            {place < count && moveButton("later", "Move later")}
          </form>
        )}
        <Answer state={placed} />
        <form action={saveCaption} className={styles.caption}>
          <input type="hidden" name="photoId" value={photo.id} />
          <label htmlFor={`caption-${photo.id}`}>Caption (optional)</label>
          <input
            id={`caption-${photo.id}`}
            name="caption"
            dir="auto"
            autoComplete="off"
            defaultValue={captioned.caption ?? photo.caption ?? ""}
            aria-invalid={captioned.problem ? true : undefined}
            aria-describedby={`caption-${photo.id}-answer`}
            // Before scripts load the answer is a new page, and this can be far down it.
            autoFocus={captioned.problem !== undefined}
          />
          <button disabled={isSaving} className={styles.link}>
            Save caption
          </button>
        </form>
        <Answer state={captioned} id={`caption-${photo.id}-answer`} />
        {/* Opening this is the first step and the button inside the second, with or without scripts. */}
        <details className={styles.remove}>
          <summary>Remove</summary>
          <form action={remove}>
            <input type="hidden" name="photoId" value={photo.id} />
            <p>Remove this photo for good?</p>
            <button disabled={isRemoving} className={styles.button}>
              Remove photo
            </button>
          </form>
        </details>
      </div>
    </li>
  );
}

function Answer({ state, id }: { state: PhotoState; id?: string }) {
  return (
    <p id={id} role="status" className={state.problem ? styles.problem : styles.status}>
      {state.problem ?? state.done}
    </p>
  );
}
