import type { Metadata } from "next";
import { ChoosePassword } from "../choose-password.tsx";
import page from "../sign-in/sign-in.module.css";
import { createMyAccount, findInvite } from "./actions.ts";

export const metadata: Metadata = { title: "Join" };

export default function InvitePage() {
  return (
    <main className={`book ${page.page}`}>
      <h1>Welcome to our Aburustum family recipes</h1>
      <p>Choose a password to make your account.</p>
      <ChoosePassword button="Create my account" lookUp={findInvite} action={createMyAccount} />
    </main>
  );
}
