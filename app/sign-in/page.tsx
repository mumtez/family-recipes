import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentViewer } from "#lib/session.ts";
import { SignInForm } from "./form.tsx";
import styles from "./sign-in.module.css";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  if (await currentViewer()) redirect("/");
  // Choosing a new password leads here.
  const isPasswordChanged = (await searchParams).password === "changed";
  return (
    <main className={`book ${styles.page}`}>
      <Link href="/" className={styles.back}>
        Back to contents
      </Link>
      <h1>Sign in</h1>
      {isPasswordChanged ? (
        <p role="status">Your password is changed. Sign in with the new one.</p>
      ) : (
        <p>Only family members with an account can sign in. Anyone can read the recipes without one.</p>
      )}
      <SignInForm />
    </main>
  );
}
