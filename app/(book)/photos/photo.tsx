import { photoSizes } from "#lib/photo-rules.ts";
import type { Photo } from "#lib/queries/photos.ts";

type Props = {
  photo: Photo;
  /** What it shows, for someone who cannot see it, when it has no caption. */
  name: string;
  /** How wide the page shows it, as in the `sizes` attribute. */
  sizes: string;
  className: string | undefined;
  /** Where the photos of its kind are served. */
  address?: "/photos" | "/photos/meals";
  isLazy?: boolean;
};

/** A photo in the size that suits the screen. */
export function PhotoImage({ photo, name, sizes, className, address = "/photos", isLazy = false }: Props) {
  const { id, width, height } = photo;
  const longest = Math.max(width, height);
  const widthOf = (size: number) => Math.round(width * Math.min(1, size / longest));
  // A small photo is the same in the larger sizes.
  const useful = photoSizes.filter((size, index) => index === 0 || (photoSizes[index - 1] ?? 0) < longest);
  return (
    <img
      src={`${address}/${id}/960`}
      srcSet={useful.map((size) => `${address}/${id}/${size} ${widthOf(size)}w`).join(", ")}
      sizes={sizes}
      width={width}
      height={height}
      alt={photo.caption ?? name}
      loading={isLazy ? "lazy" : undefined}
      className={className}
    />
  );
}
