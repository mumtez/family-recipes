"use client";

import { useSyncExternalStore } from "react";

const neverChanges = () => () => undefined;

function day(at: string, timeZone?: string) {
  return new Date(at).toLocaleDateString("en-US", { dateStyle: "long", timeZone });
}

/** The reader's own date. The server does not know their time zone, so until scripts load it is UTC's. */
export function CommentDate({ at }: { at: string }) {
  const shown = useSyncExternalStore(
    neverChanges,
    () => day(at),
    () => day(at, "UTC"),
  );
  return <time dateTime={at}>{shown}</time>;
}
