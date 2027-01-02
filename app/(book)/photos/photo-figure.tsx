import type { Photo } from "#lib/queries/photos.ts";
import { PhotoImage } from "./photo.tsx";
import styles from "./photos.module.css";

type Props = { photo: Photo; name: string; address?: "/photos" | "/photos/meals"; isLazy?: boolean };

/** A photo on a page, with its caption if it has one. */
export function PhotoFigure({ photo, name, address, isLazy }: Props) {
  return (
    <figure className={styles.figure}>
      <PhotoImage
        photo={photo}
        name={name}
        address={address}
        sizes="(min-width: 640px) 37rem, 90vw"
        className={styles.photo}
        isLazy={isLazy}
      />
      {photo.caption && <figcaption dir="auto">{photo.caption}</figcaption>}
    </figure>
  );
}
