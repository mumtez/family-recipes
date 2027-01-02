import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AccountControl } from "./account-control.tsx";
import { SiteFooter } from "./site-footer.tsx";
import { siteName } from "./site-name.ts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: siteName.full, template: `%s · ${siteName.full}` },
  // On an iPhone's home screen. The page starts below the status bar.
  appleWebApp: { title: siteName.short, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#fdfefc",
  // The page reaches the edges of the screen, and globals.css keeps what is on it clear of them.
  viewportFit: "cover",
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
