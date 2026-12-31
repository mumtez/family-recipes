"use client";

import { useState } from "react";
import form from "../sign-in/sign-in.module.css";
import styles from "./admin.module.css";

/** A new link, shown once: only its hash is kept, so it cannot be shown again. */
export function OneTimeLink({ link, label, note }: { link: string; label: string; note: string }) {
  const [message, setMessage] = useState("");
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => setMessage("Copied."),
      () => setMessage("Copying did not work. Select the link and copy it."),
    );
  return (
    <div className={`${form.form} ${styles.link}`}>
      <label htmlFor="new-link">{label}</label>
      <input id="new-link" value={link} readOnly onFocus={(event) => event.target.select()} />
      <p>{note}</p>
      <button type="button" onClick={copy}>
        Copy link
      </button>
      <p role="status">{message}</p>
    </div>
  );
}
