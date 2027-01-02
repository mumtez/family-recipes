"use client";

import { useActionState } from "react";
import comments from "../(book)/recipes/[id]/comments/comments.module.css";
import form from "../sign-in/sign-in.module.css";
import { sendRequest } from "./actions.ts";

export function RequestForm() {
  const [state, action, isPending] = useActionState(sendRequest, {});
  return (
    <form action={action} className={`${form.form} ${comments.form}`}>
      {state.problem && (
        <p className={form.problem} role="alert">
          {state.problem}
        </p>
      )}
      <label htmlFor="text">Your request</label>
      <textarea id="text" name="text" rows={5} dir="auto" defaultValue={state.text} required />
      <button disabled={isPending}>Send request</button>
      <p role="status">{state.done}</p>
    </form>
  );
}
