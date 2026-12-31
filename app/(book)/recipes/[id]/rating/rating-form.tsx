"use client";

import { useActionState, useEffect, useRef } from "react";
import { rate } from "./actions.ts";
import styles from "./rating.module.css";
import { Star } from "./star.tsx";

/** Stars are radio buttons, so they need no scripts and work with the arrow keys. */
export function RatingForm({ recipeId, stars }: { recipeId: number; stars: number | undefined }) {
  const [{ problem }, action] = useActionState(rate, {});
  const status = useRef<HTMLParagraphElement>(null);

  // Removing a rating removes the button that was pressed, and the keyboard's place with it.
  const before = useRef(stars);
  useEffect(() => {
    if (before.current !== undefined && stars === undefined && document.activeElement === document.body) {
      status.current?.focus();
    }
    before.current = stars;
  }, [stars]);

  return (
    <>
      <p ref={status} tabIndex={-1} role="status" className={styles.status}>
        {stars === undefined
          ? "You have not rated this recipe."
          : `You gave this recipe ${stars} ${stars === 1 ? "star" : "stars"}.`}
      </p>
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
      <div className={styles.forms}>
        <form action={action} className={styles.form}>
          <input type="hidden" name="recipeId" value={recipeId} />
          {/* React resets a form after its action, so a new rating needs new radio buttons. */}
          <fieldset key={stars} className={styles.stars}>
            <legend className={styles.unseen}>Stars</legend>
            {[1, 2, 3, 4, 5].map((count) => (
              <label key={count} className={styles.star}>
                <input type="radio" name="stars" value={count} defaultChecked={count === stars} required />
                <Star className={styles.shape} />
                <span>
                  {count}
                  <span className={styles.unseen}>{count === 1 ? " star" : " stars"}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <button className={styles.save}>Save my rating</button>
        </form>
        {stars !== undefined && (
          <form action={action}>
            <input type="hidden" name="recipeId" value={recipeId} />
            <input type="hidden" name="stars" value="none" />
            <button className={styles.quiet}>Remove my rating</button>
          </form>
        )}
      </div>
    </>
  );
}
