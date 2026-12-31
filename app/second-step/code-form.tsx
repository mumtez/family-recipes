"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import formStyles from "../sign-in/sign-in.module.css";
import { giveCode } from "./actions.ts";
import styles from "./second-step.module.css";

export function CodeForm({ button, children }: { button: string; children: ReactNode }) {
  const [state, action, isPending] = useActionState(giveCode, { problem: "" });

  if (state.recoveryCodes) {
    return (
      <>
        <h2>Save your recovery codes</h2>
        <p role="alert" className={formStyles.problem}>
          These codes will not be shown again.
        </p>
        <p>
          The second step is on. If you lose your phone, sign in with one of these instead of a code from
          the app. Each works once. Keep them somewhere safe, away from your phone.
        </p>
        <ul className={styles.recoveryCodes}>
          {state.recoveryCodes.map((code) => (
            <li key={code}>
              <code>{code}</code>
            </li>
          ))}
        </ul>
        <Link href="/" className={formStyles.back}>
          I have saved them
        </Link>
      </>
    );
  }

  return (
    <>
      {children}
      <form action={action} className={formStyles.form}>
        {state.problem && (
          <p className={formStyles.problem} role="alert">
            {state.problem}
          </p>
        )}
        <label htmlFor="code">6-digit code</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} required />
        <button disabled={isPending}>{button}</button>
      </form>
    </>
  );
}
