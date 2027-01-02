import type { Metadata } from "next";
import Link from "next/link";
import { canManageFeatureRequests } from "#lib/permissions.ts";
import { listFeatureRequests } from "#lib/queries/feature-requests.ts";
import page from "../../sign-in/sign-in.module.css";
import styles from "../admin.module.css";
import { requireAdmin } from "../gate.ts";
import { RequestList } from "./request-list.tsx";

export async function generateMetadata(): Promise<Metadata> {
  await requireAdmin(canManageFeatureRequests);
  return { title: "Feature requests" };
}

export default async function FeatureRequestsPage() {
  await requireAdmin(canManageFeatureRequests);
  const requests = await listFeatureRequests();
  return (
    <main className={`book ${page.page} ${styles.page}`}>
      <Link href="/admin/accounts" className={page.back}>
        Back to accounts
      </Link>
      <h1>Feature requests</h1>
      <RequestList
        requests={requests.map(({ createdAt, ...request }) => ({ ...request, createdAt: createdAt.toISOString() }))}
      />
    </main>
  );
}
