import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canOpenSecondStep, mustSetUpSecondStep } from "#lib/permissions.ts";
import { findSecondStep } from "#lib/queries/second-steps.ts";
import { setUpDetails } from "#lib/second-step.ts";
import { currentSessionHash, currentViewer } from "#lib/session.ts";
import formStyles from "../sign-in/sign-in.module.css";
import { start } from "./actions.ts";
import { CodeForm } from "./code-form.tsx";
import { QrCode } from "./qr-code.tsx";
import styles from "./second-step.module.css";

export const metadata: Metadata = { title: "Second step" };

export default async function SecondStepPage() {
  const viewer = await currentViewer();
  const sessionHash = await currentSessionHash();
  if (!viewer || !sessionHash || !canOpenSecondStep(viewer)) notFound();

  const isSettingUp = mustSetUpSecondStep(viewer);
  const details = isSettingUp ? await setUpDetails(sessionHash, viewer.id, viewer.displayName) : undefined;
  const codesLeft = isSettingUp ? 0 : ((await findSecondStep(viewer.id))?.recoveryCodesLeft ?? 0);

  return (
    <main className={`book ${formStyles.page} ${styles.page}`}>
      <Link href="/" className={formStyles.back}>
        Back to contents
      </Link>
      <h1>Second step</h1>
      {isSettingUp && !details ? (
        <>
          <p>
            The admin signs in with a password and a code from an authenticator app on a phone. Until you
            set this up, everything only an admin can do stays closed.
          </p>
          <p>You need an authenticator app, such as the one your password manager may already have.</p>
          <form action={start} className={formStyles.form}>
            <button>Start</button>
          </form>
        </>
      ) : (
        // One form for both, so it can still show the new codes when the page around it changes.
        <CodeForm button={isSettingUp ? "Finish" : "Make new codes"}>
          {details ? (
            <>
              <p>Scan this with your authenticator app.</p>
              <QrCode text={details.address} />
              <p>If you cannot scan it, type this key into the app instead:</p>
              <p className={styles.secret}>
                <code>{details.secret.replace(/(.{4})(?=.)/g, "$1 ")}</code>
              </p>
              <p>Then type the 6-digit code the app shows.</p>
            </>
          ) : (
            <>
              <p>The second step is on. You need a code from your authenticator app each time you sign in.</p>
              <h2>Recovery codes</h2>
              <p>
                {codesLeft === 1 ? "1 recovery code is" : `${codesLeft} recovery codes are`} left. Each one
                signs you in once without your phone. To get ten new ones, type a code from the app. The old
                ones then stop working.
              </p>
            </>
          )}
        </CodeForm>
      )}
    </main>
  );
}
