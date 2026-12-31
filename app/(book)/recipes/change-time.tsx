"use client";

import { useSyncExternalStore } from "react";

const neverChanges = () => () => undefined;

function moment(at: string, timeZone?: string) {
  return new Date(at).toLocaleString("en-US", { dateStyle: "long", timeStyle: "short", timeZone });
}

/** When something changed, by the reader's own clock. The server does not know their time zone, so it says UTC. */
export function ChangeTime({ at }: { at: string }) {
  const shown = useSyncExternalStore(
    neverChanges,
    () => moment(at),
    () => `${moment(at, "UTC")} UTC`,
  );
  // Browsers do not all put the same kind of space before AM and PM.
  return (
    <time dateTime={at} suppressHydrationWarning>
      {shown}
    </time>
  );
}
