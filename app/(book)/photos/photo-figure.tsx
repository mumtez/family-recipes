import type { Photo } from "#lib/queries/photos.ts";
import { PhotoImage } from "./photo.tsx";
import styles from "./photos.module.css";

/** A photo on a page of the book, with its caption if it has one. */
export function PhotoFigure({ photo, name, isLazy }: { photo: Photo; name: string; isLazy?: boolean }) {
  return (
    <figure className={styles.figure}>
      <PhotoImage photo={photo} name={name} sizes="(min-width: 640px) 37rem, 90vw" className={styles.photo} isLazy={isLazy} />
      {photo.caption && <figcaption dir="auto">{photo.caption}</figcaption>}
    </figure>
  );
}
