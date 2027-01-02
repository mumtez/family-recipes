"use client";

import { useState, useSyncExternalStore } from "react";
import styles from "./share.module.css";

type Outcome = "copied" | "blocked";

const never = () => () => {};

/** Opens the device's share menu, or copies the recipe's address where there is none. */
export function Share({ recipeId, title }: { recipeId: number; title: string }) {
  // The button does nothing before scripts load, so it is not there until then. Its space is.
  const isReady = useSyncExternalStore(never, () => true, () => false);
  const [outcome, setOutcome] = useState<Outcome>();
  // Without the filters in the address of this page.
  const address = () => new URL(`/recipes/${recipeId}`, window.location.origin).href;

  async function share() {
    setOutcome(undefined);
    if (navigator.share) {
      try {
        await navigator.share({ title, url: address() });
        return;
      } catch (error) {
        // Closing the menu, or pressing the button again while it opens, is not a failure.
        if (error instanceof DOMException && ["AbortError", "InvalidStateError"].includes(error.name)) return;
      }
    }
    try {
      await navigator.clipboard.writeText(address());
      setOutcome("copied");
    } catch {
      setOutcome("blocked");
    }
  }

  return (
    <div className={styles.share}>
      {isReady && (
        <button type="button" onClick={share} className={styles.button}>
          Share
        </button>
      )}
      <p role="status" className={styles.status}>
        {outcome === "copied" && "Link copied"}
        {outcome === "blocked" && "The link could not be copied. Select it here:"}
      </p>
      {outcome === "blocked" && (
        <input
          readOnly
          aria-label="Link to this recipe"
          value={address()}
          onFocus={(event) => event.currentTarget.select()}
          className={styles.link}
        />
      )}
    </div>
  );
}
