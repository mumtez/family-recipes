import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentViewer } from "#lib/session.ts";
import { SignInForm } from "./form.tsx";
import styles from "./sign-in.module.css";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await currentViewer()) redirect("/");
  return (
    <main className={`book ${styles.page}`}>
      <Link href="/" className={styles.back}>
        Back to contents
      </Link>
      <h1>Sign in</h1>
      <p>Only family members with an account can sign in. Anyone can read the recipes without one.</p>
      <SignInForm />
    </main>
  );
}
