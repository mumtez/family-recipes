import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { canManagePeople, canSeeEveryPerson } from "#lib/permissions.ts";
import { countRecipesFrom, findPerson } from "#lib/queries/people.ts";
import { currentViewer } from "#lib/session.ts";
import { BookPage } from "../../../book-page.tsx";
import { DeletePerson } from "./delete-person.tsx";
import { PersonForm } from "./person-form.tsx";

// Cached for one request, because the page and its title both need the person.
const loadPerson = cache(async (id: string) => {
  const viewer = await currentViewer();
  if (!canManagePeople(viewer)) notFound();
  return (await findPerson(addressId(id) ?? notFound(), { everyone: canSeeEveryPerson(viewer) })) ?? notFound();
});

export async function generateMetadata({ params }: PageProps<"/people/[id]/edit">): Promise<Metadata> {
  return { title: `Edit ${(await loadPerson((await params).id)).name}` };
}

export default async function EditPersonPage({ params }: PageProps<"/people/[id]/edit">) {
  const { id, name, arabicName, relation, story, version } = await loadPerson((await params).id);
  const typed = { name, arabicName: arabicName ?? "", relation: relation ?? "", story: story ?? "" };
  return (
    <BookPage title="Edit this person" arabicTitle={null}>
      <PersonForm id={id} typed={typed} version={version} />
      <h2>
        Delete <bdi>{name}</bdi>
      </h2>
      <DeletePerson id={id} name={name} recipes={await countRecipesFrom(id)} />
    </BookPage>
  );
}
