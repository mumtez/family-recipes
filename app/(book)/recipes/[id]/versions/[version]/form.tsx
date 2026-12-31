"use client";

import { useActionState } from "react";
import form from "../../../../../sign-in/sign-in.module.css";
import { ChangeTime } from "../../../change-time.tsx";
import { bringBack } from "./actions.ts";

type Props = { recipeId: number; version: number; newest: number };

export function BringBackForm({ recipeId, version, newest }: Props) {
  const [{ problem, newer }, action, isPending] = useActionState(bringBack, {});
  return (
    <form action={action} className={form.form}>
      {(problem || newer) && (
        <p className={form.problem} role="alert">
          {newer ? (
            <>
              Not brought back. <bdi>{newer.changedBy}</bdi> changed this recipe on <ChangeTime at={newer.changedAt} />,
              while this page was open. The page now shows the newest text. Look again before you go on.
            </>
          ) : (
            problem
          )}
        </p>
      )}
      <input type="hidden" name="recipeId" value={recipeId} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="newest" value={newest} />
      <button disabled={isPending}>Bring back this version</button>
    </form>
  );
}
