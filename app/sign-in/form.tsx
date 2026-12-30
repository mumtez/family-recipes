"use client";

import { useActionState } from "react";
import { signIn } from "./actions.ts";
import styles from "./sign-in.module.css";

export function SignInForm() {
  const [state, action, isPending] = useActionState(signIn, { email: "", problem: "" });
  return (
    <form action={action} className={styles.form}>
      {state.problem && (
        <p className={styles.problem} role="alert">
          {state.problem}
        </p>
      )}
      <label htmlFor="email">Email</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="username"
        defaultValue={state.email}
        required
      />
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required />
      <button disabled={isPending}>Sign in</button>
    </form>
  );
}
