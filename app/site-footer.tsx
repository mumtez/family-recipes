import Link from "next/link";
import { canRequestFeatures } from "#lib/permissions.ts";
import { currentViewer } from "#lib/session.ts";
import styles from "./site-footer.module.css";

/** The end of every page, for whoever may ask for something new. Others have no footer. */
export async function SiteFooter() {
  if (!canRequestFeatures(await currentViewer())) return null;
  return (
    <footer className={styles.footer}>
      <Link href="/request-a-feature" prefetch={false}>
        Request a feature
      </Link>
    </footer>
  );
}
