"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { canManagePeople } from "#lib/permissions.ts";
import { changePerson, deletePerson, type RecipeCounts } from "#lib/queries/people.ts";
import { removeLoosePhotoFiles } from "#lib/remove-photo-files.ts";
import { currentViewer } from "#lib/session.ts";
import {
  personChoice,
  personForm,
  personVersion,
  type PersonProblems,
  type TypedPerson,
} from "#lib/validation/person.ts";
import { signedOut } from "../../../recipes/save-recipe.ts";

export type PersonFormState = {
  typed: TypedPerson;
  problems: PersonProblems;
  message?: string;
  /** The version that what was typed started from, or the one its writer was warned about since. */
  version: number;
  /** Someone else changed the person while this form was open. */
  isOlder?: boolean;
};
/** `recipes` says why someone was not deleted. */
export type DeleteState = { recipes?: RecipeCounts; message?: string };

function readTyped(formData: FormData): TypedPerson {
  const text = (name: string) => {
    const value = formData.get(name);
    // Browsers send every line break as two characters.
    return typeof value === "string" ? value.replace(/\r\n?/g, "\n") : "";
  };
  return { name: text("name"), arabicName: text("arabicName"), relation: text("relation"), story: text("story") };
}

export async function editPerson(previous: PersonFormState, formData: FormData): Promise<PersonFormState> {
  const viewer = await currentViewer();
  const typed = readTyped(formData);
  if (!viewer) return { ...previous, typed, problems: {}, message: signedOut };
  if (!canManagePeople(viewer)) notFound();

  const { personId, version } = personVersion.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const form = personForm.safeParse(typed);
  if (!form.success) {
    const problems: PersonProblems = {};
    for (const { path, message } of form.error.issues) problems[path[0] as keyof TypedPerson] ??= message;
    return { typed, problems, version, isOlder: previous.isOlder === true };
  }

  const result = await changePerson(personId, version, form.data);
  if (result === "gone") notFound();
  if (typeof result === "number") return { typed, problems: {}, version: result, isOlder: true };
  revalidatePath("/", "layout");
  redirect(`/people/${personId}`);
}

export async function removePerson(_previous: DeleteState, formData: FormData): Promise<DeleteState> {
  const viewer = await currentViewer();
  if (!viewer) return { message: "Not deleted: you are signed out. Sign in and try again." };
  if (!canManagePeople(viewer)) notFound();

  const { personId } = personChoice.safeParse(Object.fromEntries(formData)).data ?? notFound();
  const result = await deletePerson(personId);
  if (result === "gone") notFound();
  if (result !== "deleted") return { recipes: result };
  await removeLoosePhotoFiles();
  revalidatePath("/", "layout");
  redirect("/");
}
