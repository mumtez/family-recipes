"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { TypedPerson } from "#lib/validation/person.ts";
import page from "../../../book-page.module.css";
import { CurrentLink } from "../../../current-link.tsx";
import styles from "../../../recipes/recipe-form.module.css";
import { editPerson } from "./actions.ts";

export function PersonForm({ id, typed, version }: { id: number; typed: TypedPerson; version: number }) {
  const [state, submit, isPending] = useActionState(editPerson, { typed, problems: {}, version });
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>(state.message || state.isOlder ? "[role=alert]" : "[aria-invalid=true]")?.focus();
  }, [state]);

  const control = (name: keyof TypedPerson) => ({
    id: `person-${name}`,
    name,
    defaultValue: state.typed[name],
    "aria-invalid": state.problems[name] ? true : undefined,
    "aria-describedby": state.problems[name] && `person-${name}-problem`,
  });

  const field = (name: keyof TypedPerson, label: string, input: ReactNode) => (
    <div className={styles.field}>
      <label htmlFor={`person-${name}`}>{label}</label>
      {state.problems[name] && (
        <p id={`person-${name}-problem`} className={styles.problem}>
          {state.problems[name]}
        </p>
      )}
      {input}
    </div>
  );

  return (
    <form ref={form} action={submit} autoComplete="off" className={styles.form}>
      <p className={page.quiet}>Anyone can read this once a recipe of theirs is published. Leave out surnames.</p>
      {state.isOlder && (
        <div role="alert" tabIndex={-1} className={styles.problem}>
          <p>Not saved. Someone changed this person while this page was open, or you did in another tab.</p>
          <p>
            <CurrentLink href={`/people/${id}`} className={styles.inText} newTab>
              See this person as they are now (opens a new tab)
            </CurrentLink>
          </p>
          <p>Everything you typed is still below. If you save yours in its place, the other text is gone for good.</p>
        </div>
      )}
      {(state.message || Object.keys(state.problems).length > 0) && (
        <p role="alert" tabIndex={-1} className={styles.problem}>
          {state.message ?? "Not saved yet. The fields marked below need a change."}
        </p>
      )}
      <input type="hidden" name="personId" value={id} />
      <input type="hidden" name="version" value={state.version} />
      {field("name", "Name", <input {...control("name")} dir="auto" aria-required />)}
      {field("arabicName", "Name in Arabic (optional)", <input {...control("arabicName")} lang="ar" dir="rtl" />)}
      {field("relation", "How they are related (optional)", <input {...control("relation")} dir="auto" />)}
      {field("story", "Their story (optional)", <textarea {...control("story")} dir="auto" rows={6} />)}
      <div className={styles.buttons}>
        <button disabled={isPending}>{state.isOlder ? "Save mine instead" : "Save changes"}</button>
      </div>
    </form>
  );
}
