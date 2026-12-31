import type { Metadata } from "next";
import { listVersions, type VersionSummary } from "#lib/queries/recipe-versions.ts";
import { BookPage } from "../../../book-page.tsx";
import page from "../../../book-page.module.css";
import { CurrentLink } from "../../../current-link.tsx";
import { ChangeTime } from "../../change-time.tsx";
import { loadRecipeWithVersions } from "./load.ts";
import { partNames } from "./parts.ts";
import styles from "./versions.module.css";

export async function generateMetadata({ params }: PageProps<"/recipes/[id]/versions">): Promise<Metadata> {
  return { title: `Versions of “${(await loadRecipeWithVersions((await params).id)).title}”` };
}

/** Such as "Changed: title, ingredients. Published." */
function whatChanged({ changed, status, statusBefore }: VersionSummary): string {
  if (statusBefore === null) return status === "draft" ? "Entered as a draft." : "Entered.";
  return [
    changed.length > 0 && `Changed: ${changed.map((part) => partNames[part]).join(", ")}.`,
    status !== statusBefore && (status === "draft" ? "Moved back to a draft." : "Published."),
  ]
    .filter((sentence) => sentence !== false)
    .join(" ");
}

export default async function VersionsPage({ params }: PageProps<"/recipes/[id]/versions">) {
  const recipe = await loadRecipeWithVersions((await params).id);
  const versions = await listVersions(recipe.id);
  return (
    <BookPage title="Versions" arabicTitle={null}>
      <p className={page.quiet}>
        Of{" "}
        <CurrentLink href={`/recipes/${recipe.id}`} className={styles.link}>
          <bdi>{recipe.title}</bdi>
        </CurrentLink>
        . Every change keeps what was there before. Open a version to compare it with the recipe now, or to bring it
        back.
      </p>
      <ol className={styles.versions}>
        {versions.map((each, index) => (
          <li key={each.version} className={styles.version}>
            {index === 0 ? (
              <p>Version {each.version}, the recipe now</p>
            ) : (
              <CurrentLink href={`/recipes/${recipe.id}/versions/${each.version}`} className={styles.link}>
                Version {each.version}
              </CurrentLink>
            )}
            <p>{whatChanged(each)}</p>
            <p className={styles.quiet}>
              {each.changedByName && (
                <>
                  <bdi>{each.changedByName}</bdi>,{" "}
                </>
              )}
              <ChangeTime at={each.changedAt.toISOString()} />
            </p>
          </li>
        ))}
      </ol>
    </BookPage>
  );
}
