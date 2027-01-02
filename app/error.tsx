"use client";

import { Message } from "./message.tsx";

/** In place of a page that failed. Opened from a home screen there is no browser button to get away with. */
export default function PageFailed({ retry }: { retry: () => void }) {
  return (
    <Message title="Something went wrong">
      <title>Something went wrong</title>
      This page did not open. <button onClick={() => retry()}>Try again</button>{" "}
      {/* Not a Link: loading everything again also gets away from whatever failed. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/">Go to the recipes</a>
    </Message>
  );
}
