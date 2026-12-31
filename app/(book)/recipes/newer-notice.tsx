"use client";

import { CurrentLink } from "../current-link.tsx";
import { ChangeTime } from "./change-time.tsx";
import styles from "./recipe-form.module.css";
import type { Newer } from "./save-recipe.ts";

type Props = { newer: Newer; recipeId: number | undefined; isOtherStatus: boolean };

/** For someone who saves a recipe that was changed while they were writing. */
export function NewerNotice({ newer, recipeId, isOtherStatus }: Props) {
  return (
    <div role="alert" tabIndex={-1} className={styles.problem}>
      <p>
        Not saved. <bdi>{newer.changedBy}</bdi> changed this recipe on <ChangeTime at={newer.changedAt} />, while this
        page was open.
        {isOtherStatus && (newer.status === "draft" ? " It is a draft now." : " It is published now.")}
      </p>
      <p>
        <CurrentLink href={`/recipes/${recipeId}`} className={styles.inText} newTab>
          See the recipe as it is now (opens a new tab)
        </CurrentLink>
      </p>
      <p>
        Everything you typed is still below. To use yours in its place, go to the buttons at the end of the page. The
        admin can still bring the other one back.
      </p>
    </div>
  );
}
