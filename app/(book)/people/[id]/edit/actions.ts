"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { addressId } from "#lib/address-id.ts";
import { canManagePeople } from "#lib/permissions.ts";
import { changePerson, deletePerson, type RecipeCounts } from "#lib/queries/people.ts";
import { removeLoosePhotoFiles } from "#lib/remove-photo-files.ts";
import { currentViewer } from "#lib/session.ts";
import { personForm, type PersonProblems, type TypedPerson } from "#lib/validation/person.ts";
import { signedOut } from "../../../recipes/save-recipe.ts";

export type PersonFormState = { typed: TypedPerson; problems: PersonProblems; message?: string };
/** `recipes` says why someone was not deleted. */
export type DeleteState = { recipes?: RecipeCounts; message?: string };

const personIn = (formData: FormData) => addressId(String(formData.get("personId"))) ?? notFound();

function readTyped(formData: FormData): TypedPerson {
  const text = (name: string) => {
    const value = formData.get(name);
    // Browsers send every line break as two characters.
    return typeof value === "string" ? value.replace(/\r\n?/g, "\n") : "";
  };
  return { name: text("name"), arabicName: text("arabicName"), relation: text("relation"), story: text("story") };
}

export async function editPerson(_previous: PersonFormState, formData: FormData): Promise<PersonFormState> {
  const viewer = await currentViewer();
  const typed = readTyped(formData);
  if (!viewer) return { typed, problems: {}, message: signedOut };
  if (!canManagePeople(viewer)) notFound();

  const id = personIn(formData);
  const form = personForm.safeParse(typed);
  if (!form.success) {
    const problems: PersonProblems = {};
    for (const { path, message } of form.error.issues) problems[path[0] as keyof TypedPerson] ??= message;
    return { typed, problems };
  }

  if (!(await changePerson(id, form.data))) notFound();
  revalidatePath("/", "layout");
  redirect(`/people/${id}`);
}

export async function removePerson(_previous: DeleteState, formData: FormData): Promise<DeleteState> {
  const viewer = await currentViewer();
  if (!viewer) return { message: "Not deleted: you are signed out. Sign in and try again." };
  if (!canManagePeople(viewer)) notFound();

  const result = await deletePerson(personIn(formData));
  if (result === "gone") notFound();
  if (result !== "deleted") return { recipes: result };
  await removeLoosePhotoFiles();
  revalidatePath("/", "layout");
  redirect("/");
}
