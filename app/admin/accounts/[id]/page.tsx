import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { addressId } from "#lib/address-id.ts";
import { findAccount } from "#lib/queries/accounts.ts";
import page from "../../../sign-in/sign-in.module.css";
import styles from "../../admin.module.css";
import { requireAdmin } from "../../gate.ts";
import { roleNames } from "../../role-names.ts";
import { AccessForm, ResetLinkForm, RoleForm } from "./forms.tsx";

// Cached for one request, because the page and its title both need the account.
const loadAccount = cache(async (id: string) => {
  await requireAdmin();
  return (await findAccount(addressId(id) ?? notFound())) ?? notFound();
});

export async function generateMetadata({ params }: PageProps<"/admin/accounts/[id]">): Promise<Metadata> {
  return { title: (await loadAccount((await params).id)).displayName };
}

export default async function AccountPage({ params }: PageProps<"/admin/accounts/[id]">) {
  const account = await loadAccount((await params).id);
  return (
    <main className={`book ${page.page} ${styles.page}`}>
      <Link href="/admin/accounts" className={page.back}>
        Back to accounts
      </Link>
      <h1>
        <bdi>{account.displayName}</bdi>
      </h1>
      <p>
        {account.email}
        <br />
        {roleNames[account.role]}
        {account.disabled && ", disabled"}
      </p>

      <h2>What they can do</h2>
      <p>Changing the role signs them out everywhere.</p>
      <RoleForm id={account.id} role={account.role} />

      {!account.disabled && (
        <>
          <h2>If they forgot their password</h2>
          <p>With a reset link they choose a new one. That signs them out everywhere.</p>
          <ResetLinkForm id={account.id} />
        </>
      )}

      <h2>{account.disabled ? "Let them back in" : "Keep them out"}</h2>
      <p>
        {account.disabled
          ? "They cannot sign in until you enable the account."
          : "Disabling signs them out everywhere and stops them signing in. You can undo it."}
      </p>
      <AccessForm id={account.id} disabled={account.disabled} />
    </main>
  );
}
