import Link from "next/link";
import { canManageAccounts, canOpenSecondStep } from "#lib/permissions.ts";
import { currentViewer } from "#lib/session.ts";
import styles from "./account-control.module.css";

/**
 * The bar at the top of every page: a link to sign in or, for someone signed in, their name and
 * a way out. The admin's own pages are linked before the name.
 */
export async function AccountControl() {
  const viewer = await currentViewer();
  return (
    <header className={styles.bar}>
      {canManageAccounts(viewer) && (
        <Link href="/admin/accounts" prefetch={false} className={styles.plain}>
          Accounts
        </Link>
      )}
      {canOpenSecondStep(viewer) && (
        <Link href="/second-step" className={styles.plain}>
          Second step
        </Link>
      )}
      {viewer ? (
        <form action="/sign-out" method="post">
          <span className={styles.name}>
            <span className={styles.signedInAs}>Signed in as </span>
            <bdi>{viewer.displayName}</bdi>
          </span>
          <button>Sign out</button>
        </form>
      ) : (
        <Link href="/sign-in">Sign in</Link>
      )}
    </header>
  );
}
