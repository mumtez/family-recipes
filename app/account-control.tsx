import Link from "next/link";
import { currentViewer } from "#lib/session.ts";
import styles from "./account-control.module.css";

/** A link to sign in or, for someone signed in, their name and a way out. */
export async function AccountControl() {
  const viewer = await currentViewer();
  return (
    <footer className={styles.control}>
      {viewer ? (
        <form action="/sign-out" method="post">
          <span>
            Signed in as <bdi>{viewer.displayName}</bdi>
          </span>
          <button>Sign out</button>
        </form>
      ) : (
        <Link href="/sign-in">Sign in</Link>
      )}
    </footer>
  );
}
