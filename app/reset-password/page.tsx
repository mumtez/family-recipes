import type { Metadata } from "next";
import { ChoosePassword } from "../choose-password.tsx";
import page from "../sign-in/sign-in.module.css";
import { changeMyPassword, findReset } from "./actions.ts";

export const metadata: Metadata = { title: "New password" };

export default function ResetPasswordPage() {
  return (
    <main className={`book ${page.page}`}>
      <h1>Choose a new password</h1>
      <p>This signs you out everywhere. Then sign in with the new password.</p>
      <ChoosePassword button="Change my password" lookUp={findReset} action={changeMyPassword} />
    </main>
  );
}
