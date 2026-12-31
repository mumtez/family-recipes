"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { asPhotoProblem, PHOTO_BYTES_MAX, photoProblems, type PhotoProblem } from "#lib/photo-rules.ts";
import styles from "./photos.module.css";

type Upload = {
  key: number;
  file: File;
  state: "waiting" | "sending" | "preparing" | "added" | PhotoProblem | "lost";
  percent: number;
};

type Props = {
  /** Where the form is sent. */
  action: string;
  label: string;
  /** How many more photos fit. With 1, only one can be chosen at a time. */
  room: number;
  /** What went wrong when the form was sent before scripts loaded. */
  problem: PhotoProblem | undefined;
};

const inProgress = ["waiting", "sending", "preparing"];
const lost = "The connection was lost. Try again.";
/** Sending it again would only be refused again. */
const isFinal = (state: Upload["state"]) =>
  ["too-large", "not-a-photo", "damaged", "too-many-pixels", "moving", "taken"].includes(state);

const words = { waiting: "Waiting", sending: "Sending", preparing: "Almost done", added: "Added", lost };
function describe({ state, percent }: Upload): string {
  if (state === "sending") return `Sending, ${percent}%`;
  return state in words ? words[state as keyof typeof words] : photoProblems[state as PhotoProblem];
}

const never = () => () => {};

/**
 * Without scripts, a form that sends one photo. With scripts, several can be chosen at once and
 * are sent one after the other, so that one that fails does not take the others with it.
 */
export function UploadForm({ action, label, room, problem }: Props) {
  const hasScripts = useSyncExternalStore(never, () => true, () => false);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef(Promise.resolve());
  const nextKey = useRef(0);
  const router = useRouter();

  const isBusy = uploads.some(({ state }) => inProgress.includes(state));
  const added = uploads.filter(({ state }) => state === "added").length;
  const failed = uploads.filter(({ state }) => state !== "added" && !inProgress.includes(state)).length;

  const change = (key: number, changes: Partial<Upload>) =>
    setUploads((all) => all.map((each) => (each.key === key ? { ...each, ...changes } : each)));

  function send({ key, file }: Upload) {
    change(key, { state: "waiting", percent: 0 });
    queue.current = queue.current.then(async () => {
      change(key, { state: "sending" });
      const state = file.size > PHOTO_BYTES_MAX ? "too-large" : await sendFile(action, file, (percent) =>
        change(key, percent < 100 ? { percent } : { state: "preparing" }),
      );
      change(key, { state });
      if (state === "added") router.refresh();
    });
  }

  function addChosen() {
    const files = [...(input.current?.files ?? [])];
    if (files.length === 0) return;
    // So that choosing the same file again counts as a change.
    if (input.current) input.current.value = "";
    // The ones that worked are among the photos by now, and only the failures are still news.
    const chosen = files.map((file): Upload => ({ key: nextKey.current++, file, state: "waiting", percent: 0 }));
    setUploads((all) => [...all.filter(({ state }) => state !== "added"), ...chosen]);
    for (const upload of chosen) send(upload);
  }

  // Photos can be chosen before the scripts have loaded, and nothing says so afterwards.
  const addEarly = useRef(addChosen);
  useEffect(() => addEarly.current(), []);

  useEffect(() => {
    if (!isBusy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isBusy]);

  return (
    <div className={styles.upload}>
      {problem && uploads.length === 0 && (
        <p role="alert" className={styles.problem}>
          {photoProblems[problem]}
        </p>
      )}
      {room > 0 && (
        <form action={action} method="post" encType="multipart/form-data">
          <label htmlFor="photo">{label}</label>
          <p id="photo-hint" className={styles.hint}>
            {room > 1 ? "JPEG, PNG, WebP or iPhone photos, up to 15 MB each." : "A JPEG, PNG, WebP or iPhone photo, up to 15 MB."}
            {hasScripts && (room > 1 ? " They are added as soon as you choose them." : " It is added as soon as you choose it.")}
          </p>
          <input
            ref={input}
            id="photo"
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
            multiple={hasScripts && room > 1}
            required
            aria-describedby="photo-hint"
            onChange={addChosen}
            className={hasScripts ? styles.emptied : undefined}
          />
          {!hasScripts && <button className={styles.button}>Add photo</button>}
        </form>
      )}
      <ul className={styles.uploads}>
        {uploads.map((upload) => (
          <li key={upload.key}>
            <p>
              <bdi className={styles.fileName}>{upload.file.name}</bdi>
              <span className={styles.state}>{describe(upload)}</span>
            </p>
            {inProgress.includes(upload.state) && (
              <progress
                aria-label={`Sending ${upload.file.name}`}
                max={100}
                value={upload.state === "preparing" ? undefined : upload.percent}
              />
            )}
            {upload.state !== "added" && !inProgress.includes(upload.state) && (
              <div className={styles.choices}>
                {!isFinal(upload.state) && (
                  <button type="button" className={styles.link} onClick={() => send(upload)}>
                    Try again
                  </button>
                )}
                <button
                  type="button"
                  className={styles.link}
                  onClick={() => {
                    setUploads((all) => all.filter(({ key }) => key !== upload.key));
                    // This button is gone, and the keyboard would start again at the top of the page.
                    input.current?.focus();
                  }}
                >
                  Clear
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {/* Read out only when all are done, not at every step. */}
      <p role="status" className={styles.status}>
        {uploads.length > 0 &&
          !isBusy &&
          [added > 0 && `${added} added.`, failed > 0 && `${failed} not added.`].filter(Boolean).join(" ")}
      </p>
    </div>
  );
}

/** With XMLHttpRequest, because fetch cannot say how much has been sent. */
function sendFile(action: string, file: File, onProgress: (percent: number) => void): Promise<Upload["state"]> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open("POST", action);
    request.setRequestHeader("Accept", "application/json");
    request.responseType = "json";
    request.timeout = 5 * 60 * 1000;
    request.upload.onprogress = ({ loaded, total }) => onProgress(Math.floor((loaded / total) * 100));
    request.onload = () =>
      resolve(request.status === 200 ? "added" : (asPhotoProblem(request.response?.problem) ?? "failed"));
    request.onerror = request.ontimeout = () => resolve("lost");
    const form = new FormData();
    form.append("photo", file);
    request.send(form);
  });
}
