import type { Metadata } from "next";
import Link from "next/link";
import { canOpenTrash } from "#lib/permissions.ts";
import { listTrash } from "#lib/queries/trash.ts";
import { shownTitle } from "#lib/recipe-title.ts";
import { DAYS_IN_TRASH } from "#lib/trash-rules.ts";
import page from "../../sign-in/sign-in.module.css";
import styles from "../admin.module.css";
import { requireAdmin } from "../gate.ts";
import { TrashList } from "./trash-list.tsx";

export async function generateMetadata(): Promise<Metadata> {
  await requireAdmin(canOpenTrash);
  return { title: "Trash" };
}

export default async function TrashPage() {
  await requireAdmin(canOpenTrash);
  const recipes = await listTrash();
  return (
    <main className={`book ${page.page} ${styles.page}`}>
      <Link href="/" className={page.back}>
        Back to contents
      </Link>
      <h1>Trash</h1>
      <p>
        Deleted recipes stay here for {DAYS_IN_TRASH} days, then they are removed for good. Restoring one brings back
        its comments, ratings and favorites too.
      </p>
      <TrashList
        recipes={recipes.map(({ status, deletedAt, ...recipe }) => ({
          ...recipe,
          title: shownTitle({ title: recipe.title, status }),
          deletedAt: deletedAt.toISOString(),
        }))}
      />
    </main>
  );
}
