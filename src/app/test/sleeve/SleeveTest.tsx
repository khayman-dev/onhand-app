"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/Button";
import { ErrorText } from "@/components/Field";
import { PhotoTile, RemovePhotoButton } from "@/components/PhotoTile";
import { maxSleevePhotos } from "@/core/ai/readPatternSleeve";
import { preparePhoto } from "@/core/capture/preparePhoto";
import { startPatternRead, waitForPatternRead, type PatternReadOutcome } from "@/core/capture/readPattern";
import { keepScreenOn } from "@/core/capture/wakeLock";
import { ReadResult, type Result } from "../ReadResult";

// The read in progress, so a page the phone reloaded after sleeping picks it up again.
const JOB_KEY = "stash-sleeve-test-job";
const remember = (job: string | null) => {
  try {
    if (job) sessionStorage.setItem(JOB_KEY, job);
    else sessionStorage.removeItem(JOB_KEY);
  } catch {}
};
type Photo = { key: string; photo: Blob; preview: string };

/** Photos of the sleeve and/or instructions in, everything read out. Nothing is saved. */
export function SleeveTest() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [state, setState] = useState<"idle" | "reading">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function onChosen(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    for (const file of files) {
      try {
        const prepared = await preparePhoto(file);
        const added = { key: crypto.randomUUID(), photo: prepared.photo, preview: URL.createObjectURL(prepared.photo) };
        setPhotos((p) => [...p, added].slice(0, maxSleevePhotos));
      } catch {
        setMessage("A photo couldn't be opened.");
      }
    }
  }

  // Keeps the screen on while reading. The phone drops the lock when the
  // screen is hidden, so it's asked for again on coming back.
  const releaseLock = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (state !== "reading") return;
    const take = () => {
      if (document.visibilityState === "visible") {
        void keepScreenOn().then((release) => {
          releaseLock.current?.();
          releaseLock.current = release;
        });
      }
    };
    take();
    document.addEventListener("visibilitychange", take);
    return () => {
      document.removeEventListener("visibilitychange", take);
      releaseLock.current?.();
      releaseLock.current = null;
    };
  }, [state]);

  function finish(outcome: PatternReadOutcome) {
    remember(null);
    if (outcome.ok) setResult(outcome.read);
    else setMessage(outcome.failure.message);
    setState("idle");
  }

  // A read started before the phone reloaded the page is picked up again.
  useEffect(() => {
    let job: string | null = null;
    try {
      job = sessionStorage.getItem(JOB_KEY);
    } catch {}
    if (!job) return;
    let cancelled = false;
    queueMicrotask(() => !cancelled && setState("reading"));
    void waitForPatternRead(job).then((outcome) => !cancelled && finish(outcome));
    return () => {
      cancelled = true;
    };
  }, []);

  async function read() {
    setState("reading");
    setMessage(null);
    setResult(null);
    finish(await startPatternRead(photos.map((p) => p.photo), { onStarted: remember }));
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={onChosen} />
      <section className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {photos.map((p, i) => (
            <PhotoTile key={p.key} src={p.preview} alt={`Photo ${i + 1}`}>
              <RemovePhotoButton
                onClick={() => setPhotos((all) => all.filter((x) => x.key !== p.key))}
                aria-label={`Remove photo ${i + 1}`}
              />
            </PhotoTile>
          ))}
        </div>
        {photos.length < maxSleevePhotos && (
          <Button variant="secondary" onClick={() => input.current?.click()}>
            {photos.length === 0 ? "Take or choose a photo" : `Add another page (${photos.length} of ${maxSleevePhotos})`}
          </Button>
        )}
        <Button onClick={read} disabled={photos.length === 0 || state === "reading"}>
          {state === "reading" ? "Reading… this can take a minute" : "Read the pattern"}
        </Button>
        {state === "reading" && (
          <p className="text-small text-subtle" role="status">
            The read keeps going even if your phone sleeps. Come back here and it will show up.
          </p>
        )}
        <ErrorText>{message}</ErrorText>
      </section>
      {result && <ReadResult result={result} />}
    </div>
  );
}
