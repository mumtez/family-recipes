import { redirect } from "next/navigation";
import { visibleRecipeStatuses } from "#lib/permissions.ts";
import { findNewestRecipeId } from "#lib/queries/recipes.ts";
import { Message } from "./message.tsx";

export default async function HomePage() {
  const id = await findNewestRecipeId(visibleRecipeStatuses());
  if (id !== undefined) redirect(`/recipes/${id}`);
  return <Message title="Our family’s recipes">No recipes have been added yet.</Message>;
}
