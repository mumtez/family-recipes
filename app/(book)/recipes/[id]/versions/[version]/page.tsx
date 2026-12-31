import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { addressId } from "#lib/address-id.ts";
import { markChangedLines, type Line } from "#lib/changed-lines.ts";
import { afterRestoring, findEarlierVersion, recipeParts, type RecipePart } from "#lib/queries/recipe-versions.ts";
import { BookPage } from "../../../../book-page.tsx";
import page from "../../../../book-page.module.css";
import { CurrentLink } from "../../../../current-link.tsx";
import { ChangeTime } from "../../../change-time.tsx";
import { loadRecipeWithVersions } from "../load.ts";
import { linesOf, partNames } from "../parts.ts";
import styles from "../versions.module.css";
import { RestoreForm } from "./form.tsx";

export async function generateMetadata({ params }: PageProps<"/recipes/[id]/versions/[version]">): Promise<Metadata> {
  const { id, version } = await params;
  const recipe = await loadRecipeWithVersions(id);
  return { title: `Version ${addressId(version) ?? notFound()} of “${recipe.title}”` };
}

function Lines({ part, lines }: { part: RecipePart; lines: Line[] }) {
  if (lines.length === 0) return <p className={styles.line}>Nothing</p>;
  const language = part === "arabicTitle" ? { lang: "ar", dir: "rtl" } : { dir: "auto" };
  return lines.map(({ text, isChanged }, index) => (
    <p key={index} {...language} className={isChanged ? `${styles.line} ${styles.changed}` : styles.line}>
      {isChanged ? <mark>{text}</mark> : text}
    </p>
  ));
}

export default async function VersionPage({ params }: PageProps<"/recipes/[id]/versions/[version]">) {
  const { id, version } = await params;
  const now = await loadRecipeWithVersions(id);
  const earlier = (await findEarlierVersion(now.id, addressId(version) ?? notFound())) ?? notFound();
  const { personId, status } = afterRestoring(earlier, now);

  // What restoring it would change, so not the name of someone who is gone.
  const result = earlier.personId === null ? { ...earlier, personName: now.personName } : earlier;
  const parts = recipeParts.map((part) => {
    const [before, after] = [linesOf(result, part), linesOf(now, part)];
    // Two people can have the same name.
    const isSame = part === "person" ? personId === now.personId : before.join("\n") === after.join("\n");
    return { part, isSame, ...markChangedLines(before, after) };
  });
  const [different, same] = [parts.filter(({ isSame }) => !isSame), parts.filter(({ isSame }) => isSame)];

  return (
    <BookPage title={`Version ${earlier.version}`} arabicTitle={null}>
      <p className={page.quiet}>
        Of{" "}
        <CurrentLink href={`/recipes/${now.id}`} className={styles.link}>
          <bdi>{now.title}</bdi>
        </CurrentLink>
        , saved {earlier.changedByName && <>by <bdi>{earlier.changedByName}</bdi> </>}on{" "}
        <ChangeTime at={earlier.changedAt.toISOString()} />
        {earlier.status === "draft" && ", as a draft"}.
      </p>
      <p>
        <CurrentLink href={`/recipes/${now.id}/versions`} className={styles.link}>
          All versions
        </CurrentLink>
      </p>

      {earlier.personId === null && (
        <p className={page.quiet}>
          This version was from <bdi>{earlier.personName}</bdi>. <bdi>{earlier.personName}</bdi> is no longer on the
          site, so the recipe stays from <bdi>{now.personName}</bdi>.
        </p>
      )}

      {different.length === 0 ? (
        <p className={page.quiet}>The text is the same as in the recipe now, so there is nothing to restore.</p>
      ) : (
        <>
          <h2>What is different</h2>
          {different.map(({ part, before, after }) => (
            <section key={part} className={styles.part}>
              <h3>{partNames[part]}</h3>
              <div className={styles.sides}>
                <div>
                  <h4>In this version</h4>
                  <Lines part={part} lines={before} />
                </div>
                <div>
                  <h4>In the recipe now</h4>
                  <Lines part={part} lines={after} />
                </div>
              </div>
            </section>
          ))}
        </>
      )}

      <details className={styles.rest}>
        <summary>Everything that is the same</summary>
        {same
          .filter(({ before }) => before.length > 0)
          .map(({ part, before }) => (
            <section key={part} className={styles.part}>
              <h3>{partNames[part]}</h3>
              <Lines part={part} lines={before} />
            </section>
          ))}
      </details>

      {different.length > 0 && (
        <>
          <h2>Restore it</h2>
          <p className={page.quiet}>
            The recipe gets the text of this version. The text it has now is kept, as version {now.version}.{" "}
            {now.status === "draft"
              ? "It stays a draft until someone publishes it."
              : status === "draft" &&
                "This version has no ingredients or no method, so the recipe becomes a draft and visitors no longer see it."}
          </p>
          <RestoreForm recipeId={now.id} version={earlier.version} newest={now.version} />
        </>
      )}
    </BookPage>
  );
}
