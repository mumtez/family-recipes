import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AccountControl } from "./account-control.tsx";
import { SiteFooter } from "./site-footer.tsx";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Our Aburustum family recipes", template: "%s · Our Aburustum family recipes" },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Every page is made per request: the script nonce and the data must be fresh.
  await connection();
  return (
    <html lang="en">
      <body>
        <AccountControl />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
