import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canRequestFeatures } from "#lib/permissions.ts";
import { currentViewer } from "#lib/session.ts";
import page from "../sign-in/sign-in.module.css";
import { RequestForm } from "./form.tsx";

export const metadata: Metadata = { title: "Request a feature" };

export default async function RequestPage() {
  if (!canRequestFeatures(await currentViewer())) notFound();
  return (
    <main className={`book ${page.page}`}>
      <h1>Request a feature</h1>
      <p>What should this site do that it does not do yet? Only an admin sees what you send.</p>
      <RequestForm />
    </main>
  );
}
