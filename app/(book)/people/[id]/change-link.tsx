import { canManagePeople } from "#lib/permissions.ts";
import { currentViewer } from "#lib/session.ts";
import { CurrentLink } from "../../current-link.tsx";
import styles from "./change-link.module.css";

/** The way to edit or delete a person, for those who may. */
export async function ChangeLink({ personId }: { personId: number }) {
  if (!canManagePeople(await currentViewer())) return null;
  return (
    <p>
      <CurrentLink href={`/people/${personId}/edit`} className={styles.link}>
        Edit or delete this person
      </CurrentLink>
    </p>
  );
}
