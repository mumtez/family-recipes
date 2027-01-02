"use client";

import PageFailed from "./error.tsx";
import "./globals.css";

/** In place of everything, when even the bar at the top failed. */
export default function SiteFailed({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <PageFailed retry={retry} />
      </body>
    </html>
  );
}
