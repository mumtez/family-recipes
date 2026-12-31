"use client";

import { useActionState } from "react";
import styles from "../sign-in.module.css";
import { finishSignIn } from "./actions.ts";
import codeStyles from "./code.module.css";

/** The app's code, or below it a recovery code. */
export function CodeForms() {
  const [state, action, isPending] = useActionState(finishSignIn, { problem: "", usedRecoveryForm: false });
  const problem = state.problem && (
    <p className={styles.problem} role="alert">
      {state.problem}
    </p>
  );
  return (
    <>
      <form action={action} className={styles.form}>
        {!state.usedRecoveryForm && problem}
        <label htmlFor="code">6-digit code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} required />
        <button disabled={isPending}>Sign in</button>
      </form>
      <details className={codeStyles.recovery} open={state.usedRecoveryForm}>
        <summary>I do not have my phone</summary>
        <form action={action} className={styles.form}>
          {state.usedRecoveryForm && problem}
          <label htmlFor="recoveryCode">Recovery code</label>
          <input
            id="recoveryCode"
            name="recoveryCode"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={100}
            required
          />
          <button disabled={isPending}>Use recovery code</button>
        </form>
      </details>
    </>
  );
}
