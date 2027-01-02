import Link from "next/link";
import { canManageAccounts, mustSetUpSecondStep } from "#lib/permissions.ts";
import { currentViewer } from "#lib/session.ts";
import styles from "./account-control.module.css";
import { HomeLink } from "./home-link.tsx";

/**
 * The bar at the top of every page: a link to sign in or, for someone signed in, their name and
 * a way out. Before the name an admin gets a link to the accounts or, until the second step is
 * set up, to that.
 */
export async function AccountControl() {
  const viewer = await currentViewer();
  return (
    <header className={styles.bar}>
      <HomeLink />
      {canManageAccounts(viewer) && (
        <Link href="/admin/accounts" prefetch={false} className={styles.plain}>
          Accounts
        </Link>
      )}
      {mustSetUpSecondStep(viewer) && (
        <Link href="/second-step" className={`${styles.plain} ${styles.setUp}`}>
          Finish sign-in setup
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
