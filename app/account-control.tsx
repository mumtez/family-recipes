import Link from "next/link";
import { currentViewer } from "#lib/session.ts";
import styles from "./account-control.module.css";

/** The bar at the top of every page: a link to sign in or, for someone signed in, their name and a way out. */
export async function AccountControl() {
  const viewer = await currentViewer();
  return (
    <header className={styles.bar}>
      {viewer ? (
        <form action="/sign-out" method="post">
          <span className={styles.name}>
            Signed in as <bdi>{viewer.displayName}</bdi>
          </span>
          <button>Sign out</button>
        </form>
      ) : (
        <Link href="/sign-in">Sign in</Link>
      )}
    </header>
  );
}
