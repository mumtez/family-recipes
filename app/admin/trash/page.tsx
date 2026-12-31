import type { Metadata } from "next";
import Link from "next/link";
import { listTrash } from "#lib/queries/trash.ts";
import { shownTitle } from "#lib/recipe-title.ts";
import page from "../../sign-in/sign-in.module.css";
import styles from "../admin.module.css";
import { requireAdmin } from "../gate.ts";
import { TrashList } from "./trash-list.tsx";

export async function generateMetadata(): Promise<Metadata> {
  await requireAdmin();
  return { title: "Trash" };
}

export default async function TrashPage() {
  await requireAdmin();
  const recipes = await listTrash();
  return (
    <main className={`book ${page.page} ${styles.page}`}>
      <Link href="/" className={page.back}>
        Back to contents
      </Link>
      <h1>Trash</h1>
      <p>
        Deleted recipes stay here for 30 days, then they are removed for good. Restoring one brings back its comments,
        ratings and favorites too.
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
