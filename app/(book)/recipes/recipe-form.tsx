"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { categories } from "#lib/categories.ts";
import type { RecipeStatus } from "#lib/permissions.ts";
import type { PersonName } from "#lib/queries/people.ts";
import type { TypedRecipe, RecipeField } from "#lib/validation/recipe.ts";
import page from "../book-page.module.css";
import styles from "./recipe-form.module.css";
import { NewerNotice } from "./newer-notice.tsx";
import type { RecipeFormState } from "./save-recipe.ts";

type Props = {
  action: (previous: RecipeFormState, formData: FormData) => Promise<RecipeFormState>;
  people: PersonName[];
  /** What the form holds when it opens. */
  typed: TypedRecipe;
  /** The recipe being changed, or nothing for a new one. */
  recipeId?: number;
  version?: number;
  status?: RecipeStatus;
};

/** One page of fields in the order of the recipe page. It works before scripts load. */
export function RecipeForm({ action, people, typed, recipeId, version, status: openedAs = "draft" }: Props) {
  const [state, submit, isPending] = useActionState(action, {
    typed,
    problems: {},
    version,
    status: openedAs,
  });
  const { newer } = state;
  const status = newer?.status ?? state.status ?? openedAs;
  const form = useRef<HTMLFormElement>(null);
  const hasProblems = Object.keys(state.problems).length > 0;

  // The buttons are at the end of a long page, and the first problem may be out of sight above.
  useEffect(() => {
    form.current?.querySelector<HTMLElement>(state.message || state.newer ? "[role=alert]" : "[aria-invalid=true]")?.focus();
  }, [state]);

  /** What every control has in common. React puts `defaultValue` back after each answer. */
  const control = (name: RecipeField, hasHint = false) => ({
    id: `recipe-${name}`,
    name,
    defaultValue: state.typed[name],
    "aria-invalid": state.problems[name] ? true : undefined,
    "aria-describedby":
      [state.problems[name] && `recipe-${name}-problem`, hasHint && `recipe-${name}-hint`].filter(Boolean).join(" ") ||
      undefined,
  });

  const field = (name: RecipeField, label: string, input: ReactNode, hint?: string) => (
    <div className={styles.field}>
      <label htmlFor={`recipe-${name}`}>{label}</label>
      {hint && (
        <p id={`recipe-${name}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {state.problems[name] && (
        <p id={`recipe-${name}-problem`} className={styles.problem}>
          {state.problems[name]}
        </p>
      )}
      {input}
    </div>
  );

  return (
    <form ref={form} action={submit} autoComplete="off" className={styles.form}>
      <p className={page.quiet}>
        {status === "draft"
          ? "A title and a person are enough for a draft. To publish, add the ingredients and the method too."
          : "Everyone who reads this recipe sees your changes as soon as you save them."}
      </p>
      {newer && <NewerNotice newer={newer} recipeId={recipeId} isOtherStatus={newer.status !== state.status} />}
      {(state.message || hasProblems) && (
        <p role="alert" tabIndex={-1} className={styles.problem}>
          {state.message ?? "Not saved yet. The fields marked below need a change."}
        </p>
      )}
      {recipeId !== undefined && <input type="hidden" name="recipeId" value={recipeId} />}
      {state.version !== undefined && <input type="hidden" name="version" value={state.version} />}

      {field("title", "Title", <input {...control("title")} dir="auto" aria-required />)}
      {field("arabicTitle", "Arabic title (optional)", <input {...control("arabicTitle")} lang="ar" dir="rtl" />)}

      {field(
        "person",
        "From",
        // React resets a form after its action, and a select then forgets a new default.
        <select key={state.typed.person} {...control("person")} aria-required>
          <option value="">Choose a person</option>
          <option value="new">Someone new…</option>
          {people.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>,
      )}
      {/* The stylesheet shows this only while "Someone new" is chosen, so it needs no script. */}
      <fieldset className={styles.newPerson}>
        <legend>Someone new</legend>
        {field(
          "newName",
          "Their name",
          <input {...control("newName", true)} dir="auto" />,
          "What the family calls them, without a surname. Anyone can read this once the recipe is published.",
        )}
        {field("newArabicName", "Their name in Arabic (optional)", <input {...control("newArabicName")} lang="ar" dir="rtl" />)}
        {field(
          "newRelation",
          "How they are related (optional)",
          <input {...control("newRelation", true)} dir="auto" />,
          "Such as “Grandma” or “Aunt, father’s side”.",
        )}
        {field("newStory", "Their story (optional)", <textarea {...control("newStory")} dir="auto" rows={4} />)}
      </fieldset>

      {field(
        "category",
        "Category (optional)",
        <select key={state.typed.category} {...control("category")}>
          <option value="">None</option>
          {categories.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>,
      )}
      {field(
        "description",
        "Description or story (optional)",
        <textarea {...control("description")} dir="auto" rows={4} />,
      )}
      {field(
        "links",
        "Links (optional)",
        <textarea {...control("links", true)} dir="auto" rows={3} />,
        "Such as a video of you making it. One on each line, with a name before it if you like: “Shaping the dough https://…”.",
      )}
      <div className={styles.numbers}>
        {field("servings", "Serves", <input {...control("servings")} inputMode="numeric" />)}
        {field("prepMinutes", "Prep minutes", <input {...control("prepMinutes")} inputMode="numeric" />)}
        {field("cookMinutes", "Cook minutes", <input {...control("cookMinutes")} inputMode="numeric" />)}
      </div>
      {field(
        "ingredients",
        "Ingredients",
        <textarea {...control("ingredients", true)} dir="auto" rows={8} />,
        "One on each line, in your own words, such as “a handful of parsley”.",
      )}
      {field(
        "steps",
        "Method",
        <textarea {...control("steps", true)} dir="auto" rows={8} />,
        "One step on each line. The page numbers them for you.",
      )}
      {field("notes", "Notes (optional)", <textarea {...control("notes")} dir="auto" rows={3} />)}

      {/* The first button is the one that Enter presses, so it is the one that is easy to undo. */}
      <div className={styles.buttons}>
        {status === "draft" ? (
          <>
            <button name="status" value="draft" disabled={isPending} className={styles.quiet}>
              {newer ? "Save mine as a draft instead" : "Save as draft"}
            </button>
            <button name="status" value="published" disabled={isPending}>
              {newer ? "Publish mine instead" : "Publish"}
            </button>
          </>
        ) : (
          <>
            <button name="status" value="published" disabled={isPending}>
              {newer ? "Save mine instead" : "Save changes"}
            </button>
            <button name="status" value="draft" disabled={isPending} className={styles.quiet}>
              Hide from visitors and save as a draft
            </button>
          </>
        )}
      </div>
      <p className={styles.hint}>Only people who are signed in can see a draft. Anyone can read a published recipe.</p>
    </form>
  );
}
