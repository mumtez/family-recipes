"use client";

import { useActionState, useEffect, useState, useSyncExternalStore } from "react";
import { noLongerWorks } from "./no-longer-works.ts";
import styles from "./sign-in/sign-in.module.css";

export type ChoosePasswordState = { problem?: string | undefined };

type Props = {
  button: string;
  /** Finds whose link this is without using it up. */
  lookUp: (token: string) => Promise<string | undefined>;
  action: (previous: ChoosePasswordState, formData: FormData) => Promise<ChoosePasswordState>;
};

function onHashChange(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/** The form behind an invite or reset link. The link's token is after "#", so only a script can read it. */
export function ChoosePassword({ button, lookUp, action }: Props) {
  const token = useSyncExternalStore(
    onHashChange,
    () => window.location.hash.slice(1),
    () => undefined,
  );
  const [found, setFound] = useState<{ token: string; email: string | undefined }>();
  const [state, submit, isPending] = useActionState(action, {});

  useEffect(() => {
    if (!token) return;
    let isCurrent = true;
    lookUp(token).then(
      (email) => isCurrent && setFound({ token, email }),
      // Without an answer the form stays, and sending it says whether the link works.
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [token, lookUp]);

  if (token === "") return <p role="alert">This link is not complete. Copy the whole link and open it again.</p>;
  const isFound = found !== undefined && found.token === token;
  if (isFound && !found.email) return <p role="alert">{noLongerWorks}</p>;

  return (
    <form action={submit} className={styles.form}>
      <noscript>
        <p className={styles.problem}>Turn on JavaScript to use this link.</p>
      </noscript>
      {state.problem && (
        <p className={styles.problem} role="alert">
          {state.problem}
        </p>
      )}
      <input type="hidden" name="token" value={token ?? ""} />
      <label htmlFor="email">You sign in with this email</label>
      <input
        id="email"
        type="email"
        autoComplete="username"
        value={(isFound && found.email) || ""}
        placeholder="Opening your link…"
        readOnly
      />
      <label htmlFor="password">New password, at least 12 characters</label>
      <input id="password" name="password" type="password" autoComplete="new-password" required />
      <label htmlFor="passwordAgain">New password again</label>
      <input id="passwordAgain" name="passwordAgain" type="password" autoComplete="new-password" required />
      <button disabled={isPending}>{button}</button>
    </form>
  );
}
