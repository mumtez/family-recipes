"use client";

import { useActionState } from "react";
import form from "../../sign-in/sign-in.module.css";
import styles from "../admin.module.css";
import { OneTimeLink } from "../one-time-link.tsx";
import { invite } from "./actions.ts";

export function InviteForm() {
  const [state, action, isPending] = useActionState(invite, { displayName: "", email: "", role: "member" });
  return (
    <>
      {state.created && (
        <OneTimeLink
          key={state.created.link}
          link={state.created.link}
          label={`Invite link for ${state.created.name}`}
          note="Copy it now and send it to them. It is not shown again. It works once, for 7 days."
        />
      )}
      <form action={action} className={form.form}>
        {state.problem && (
          <p className={form.problem} role="alert">
            {state.problem}
          </p>
        )}
        <label htmlFor="displayName">Name shown on the site</label>
        <input
          id="displayName"
          name="displayName"
          dir="auto"
          autoComplete="off"
          defaultValue={state.displayName}
          required
        />
        <label htmlFor="email">Email they will sign in with</label>
        <input id="email" name="email" type="email" autoComplete="off" defaultValue={state.email} required />
        <label htmlFor="role">What they can do</label>
        {/* React resets a form after its action, and a select then forgets a new default. */}
        <select key={state.role} id="role" name="role" className={styles.field} defaultValue={state.role}>
          <option value="member">Member: comments and ratings</option>
          <option value="contributor">Contributor: also adds recipes</option>
        </select>
        <button disabled={isPending}>Create invite link</button>
      </form>
    </>
  );
}
