"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RECIPES_PER_MEAL } from "#lib/meal-rules.ts";
import type { AccountName } from "#lib/queries/meals.ts";
import type { TypedMeal } from "#lib/validation/meal.ts";
import page from "../(book)/book-page.module.css";
import form from "../(book)/recipes/recipe-form.module.css";
import styles from "./meal-form.module.css";
import type { MealAction } from "./save-meal.ts";

type Props = {
  action: MealAction;
  recipes: { id: number; label: string }[];
  accounts: AccountName[];
  /** What the form holds when it opens. */
  typed: TypedMeal;
  /** The meal being changed, or nothing for a new one. */
  mealId?: number;
};

const never = () => () => {};
const noChoice = { recipe: "", chef: "" };

/** It works before scripts load: then the button that adds a line sends the form, which comes back with one more. */
export function MealForm({ action, recipes, accounts, typed: opened, mealId }: Props) {
  const [state, submit, isPending] = useActionState(action, { typed: opened, problems: {} });
  const hasScripts = useSyncExternalStore(never, () => true, () => false);
  // Counted from the last answer, which has every line that was sent.
  const [added, setAdded] = useState({ since: state, lines: 0 });
  const addedLines = added.since === state ? added.lines : 0;
  const element = useRef<HTMLFormElement>(null);
  const { typed, problems } = state;
  const sentLines = Math.max(typed.recipes.length, 1);
  const lines = Array.from({ length: sentLines + addedLines }, (_, line) => typed.recipes[line] ?? noChoice);

  // The button is at the end of a long page, and the first problem may be out of sight above.
  useEffect(() => {
    element.current?.querySelector<HTMLElement>(state.message ? "[role=alert]" : "[aria-invalid=true]")?.focus();
  }, [state]);

  const problemOf = (id: string, problem: string | undefined) =>
    problem && (
      <p id={`${id}-problem`} className={form.problem}>
        {problem}
      </p>
    );
  const marks = (id: string, problem: string | undefined) => ({
    "aria-invalid": problem ? true : undefined,
    "aria-describedby": problem ? `${id}-problem` : undefined,
  });

  return (
    <form ref={element} action={submit} autoComplete="off" className={form.form}>
      {/* Before scripts load, Enter presses the first button of a form, which must not be the one that adds a line. */}
      {!hasScripts && <button hidden />}
      <p className={page.quiet}>
        {mealId === undefined
          ? "Only the day is needed. You can add photos on the next page. Only people who are signed in can see meals."
          : "Everyone who is signed in sees your changes as soon as you save them."}
      </p>
      {(state.message || Object.keys(problems).length > 0) && (
        <p role="alert" tabIndex={-1} className={form.problem}>
          {state.message ?? "Not saved yet. The fields marked below need a change."}
        </p>
      )}
      {mealId !== undefined && <input type="hidden" name="mealId" value={mealId} />}

      <div className={`${form.field} ${styles.day}`}>
        <label htmlFor="meal-day">Day</label>
        {problemOf("meal-day", problems.eatenOn)}
        <input
          id="meal-day"
          name="eatenOn"
          type="date"
          min="1900-01-01"
          defaultValue={typed.eatenOn}
          aria-required
          {...marks("meal-day", problems.eatenOn)}
        />
      </div>
      <div className={form.field}>
        <label htmlFor="meal-name">Name (optional)</label>
        <p id="meal-name-hint" className={form.hint}>
          Such as “Eid lunch”. Without one, the meal goes by its day.
        </p>
        {problemOf("meal-name", problems.name)}
        <input
          id="meal-name"
          name="name"
          dir="auto"
          defaultValue={typed.name}
          aria-invalid={problems.name ? true : undefined}
          aria-describedby={problems.name ? "meal-name-problem meal-name-hint" : "meal-name-hint"}
        />
      </div>

      <fieldset className={styles.group}>
        <legend>What you ate (optional)</legend>
        {lines.map(({ recipe, chef }, line) => (
          <div key={line} className={styles.line}>
            <div className={form.field}>
              <label htmlFor={`recipe-${line}`}>Recipe {line + 1}</label>
              {problemOf(`recipe-${line}`, problems.recipes?.[line])}
              <select
                // React resets a form after its action, and a select then forgets a new default.
                key={recipe}
                id={`recipe-${line}`}
                name={`recipe-${line}`}
                defaultValue={recipe}
                autoFocus={addedLines > 0 && line === lines.length - 1}
                {...marks(`recipe-${line}`, problems.recipes?.[line])}
              >
                <option value="">None</option>
                {recipes.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className={form.field}>
              <label htmlFor={`chef-${line}`}>Chef of recipe {line + 1}</label>
              <select key={chef} id={`chef-${line}`} name={`chef-${line}`} defaultValue={chef}>
                <option value="">Nobody chosen</option>
                {accounts.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
        {lines.length < RECIPES_PER_MEAL && (
          <div className={form.buttons}>
            <button
              type={hasScripts ? "button" : "submit"}
              name="another"
              value="yes"
              className={form.quiet}
              onClick={hasScripts ? () => setAdded({ since: state, lines: addedLines + 1 }) : undefined}
            >
              Add another recipe
            </button>
          </div>
        )}
      </fieldset>

      <fieldset className={styles.group}>
        <legend>Who was there (optional)</legend>
        {problemOf("meal-tags", problems.tagged)}
        <ul className={styles.names}>
          {accounts.map(({ id, name }) => (
            <li key={id}>
              <label className={styles.tag}>
                <input type="checkbox" name={`tag-${id}`} defaultChecked={typed.tagged.includes(String(id))} />
                <bdi>{name}</bdi>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <div className={form.buttons}>
        <button disabled={isPending}>{mealId === undefined ? "Post meal" : "Save changes"}</button>
      </div>
    </form>
  );
}
