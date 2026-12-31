import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { asPhotoProblem } from "#lib/photo-rules.ts";
import { findPersonPhoto } from "#lib/queries/photos.ts";
import { currentViewer } from "#lib/session.ts";
import { BookPage } from "../../../book-page.tsx";
import page from "../../../book-page.module.css";
import { CurrentLink } from "../../../current-link.tsx";
import { PhotoFigure } from "../../../photos/photo-figure.tsx";
import styles from "../../../photos/photos.module.css";
import { UploadForm } from "../../../photos/upload-form.tsx";
import { findChangeablePerson } from "./find-changeable-person.ts";
import { RemovePersonPhoto } from "./remove-person-photo.tsx";

// Cached for one request, because the page and its title both need the person.
const loadPerson = cache(
  async (id: string) => (await findChangeablePerson(await currentViewer(), addressId(id) ?? notFound())) ?? notFound(),
);

export async function generateMetadata({ params }: PageProps<"/people/[id]/photo">): Promise<Metadata> {
  return { title: `Photo of ${(await loadPerson((await params).id)).name}` };
}

export default async function PersonPhotoPage({ params, searchParams }: PageProps<"/people/[id]/photo">) {
  const person = await loadPerson((await params).id);
  const photo = await findPersonPhoto(person.id);

  return (
    <BookPage title="Photo" arabicTitle={null}>
      <p className={page.quiet}>
        Of{" "}
        <CurrentLink href={`/people/${person.id}`} className={styles.back}>
          <bdi>{person.name}</bdi>
        </CurrentLink>
      </p>
      <p className={page.quiet}>Anyone can see it once a recipe of theirs is published.</p>
      <UploadForm
        action={`/people/${person.id}/photo/upload`}
        label={photo ? "Choose another photo" : "Add a photo"}
        room={1}
        problem={asPhotoProblem((await searchParams).problem)}
      />
      {photo && <PhotoFigure photo={photo} name={person.name} />}
      <RemovePersonPhoto personId={person.id} hasPhoto={photo !== undefined} />
    </BookPage>
  );
}
