import type { Metadata } from "next";
import Link from "next/link";
import { listAccounts } from "#lib/queries/accounts.ts";
import page from "../../sign-in/sign-in.module.css";
import styles from "../admin.module.css";
import { requireAdmin } from "../gate.ts";
import { roleNames } from "../role-names.ts";
import { InviteForm } from "./invite-form.tsx";

export async function generateMetadata(): Promise<Metadata> {
  await requireAdmin();
  return { title: "Accounts" };
}

export default async function AccountsPage() {
  await requireAdmin();
  const accounts = await listAccounts();
  return (
    <main className={`book ${page.page} ${styles.page}`}>
      <h1>Accounts</h1>

      <h2>Invite someone</h2>
      <InviteForm />

      <h2>Everyone with an account</h2>
      <ul className={styles.accounts}>
        {accounts.map((account) => (
          <li key={account.id}>
            <Link href={`/admin/accounts/${account.id}`} prefetch={false} className={styles.account}>
              <bdi className={styles.name}>{account.displayName}</bdi>
              <span className={styles.detail}>
                {roleNames[account.role]}
                {account.disabled && ", disabled"}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <h2>What people asked for</h2>
      <Link href="/admin/feature-requests" prefetch={false} className={page.back}>
        Feature requests
      </Link>

      <h2>Your own account</h2>
      <Link href="/second-step" prefetch={false} className={page.back}>
        Sign-in security
      </Link>
    </main>
  );
}
