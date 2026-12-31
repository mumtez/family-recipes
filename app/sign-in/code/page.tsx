import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { pendingSignIn } from "#lib/pending-sign-in.ts";
import styles from "../sign-in.module.css";
import { CodeForms } from "./forms.tsx";

export const metadata: Metadata = { title: "Sign in" };

export default async function CodePage() {
  if (!(await pendingSignIn())) redirect("/sign-in");
  return (
    <main className={`book ${styles.page}`}>
      <Link href="/sign-in" className={styles.back}>
        Start again
      </Link>
      <h1>One more step</h1>
      <p>Type the 6-digit code that your authenticator app shows now.</p>
      <CodeForms />
    </main>
  );
}
