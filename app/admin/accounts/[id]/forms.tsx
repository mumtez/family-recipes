"use client";

import { useActionState } from "react";
import type { Role } from "#lib/permissions.ts";
import form from "../../../sign-in/sign-in.module.css";
import styles from "../../admin.module.css";
import { OneTimeLink } from "../../one-time-link.tsx";
import { roleNames } from "../../role-names.ts";
import { changeAccess, changeRole, makeResetLink, type ChangeState } from "./actions.ts";

function Outcome({ problem, done }: ChangeState) {
  return (
    <>
      {problem && (
        <p className={form.problem} role="alert">
          {problem}
        </p>
      )}
      <p role="status">{done}</p>
    </>
  );
}

export function RoleForm({ id, role }: { id: number; role: Role }) {
  const [state, action, isPending] = useActionState(changeRole, {});
  const chosen = state.role ?? role;
  return (
    <form action={action} className={form.form}>
      <Outcome {...state} />
      <input type="hidden" name="accountId" value={id} />
      <label htmlFor="role">Role</label>
      {/* React resets a form after its action, and a select then forgets a new default. */}
      <select key={chosen} id="role" name="role" className={styles.field} defaultValue={chosen}>
        {Object.entries(roleNames).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      <button disabled={isPending}>Change role</button>
    </form>
  );
}

export function ResetLinkForm({ id }: { id: number }) {
  const [state, action, isPending] = useActionState(makeResetLink, {});
  return (
    <>
      {state.link && (
        <OneTimeLink
          key={state.link}
          link={state.link}
          label="Reset link"
          note="Copy it now and send it to them. It is not shown again. It works once, for 1 hour."
        />
      )}
      <form action={action} className={form.form}>
        {state.problem && (
          <p className={form.problem} role="alert">
            {state.problem}
          </p>
        )}
        <input type="hidden" name="accountId" value={id} />
        <button disabled={isPending}>Create reset link</button>
      </form>
    </>
  );
}

export function AccessForm({ id, disabled }: { id: number; disabled: boolean }) {
  const [state, action, isPending] = useActionState(changeAccess, {});
  return (
    <form action={action} className={form.form}>
      <Outcome {...state} />
      <input type="hidden" name="accountId" value={id} />
      <input type="hidden" name="disabled" value={disabled ? "no" : "yes"} />
      <button disabled={isPending} className={styles.quiet}>
        {disabled ? "Enable account" : "Disable account"}
      </button>
    </form>
  );
}
