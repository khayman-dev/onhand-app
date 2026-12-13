"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { ErrorText, Field, TextInput } from "@/components/Field";
import { startWebsiteRead, waitForPatternRead, websiteEndpoint, type PatternReadOutcome } from "@/core/capture/readPattern";
import { ReadResult, type Result } from "../ReadResult";

// The read in progress, so a page the phone reloaded after sleeping picks it up again.
const JOB_KEY = "stash-website-test-job";
const remember = (job: string | null) => {
  try {
    if (job) sessionStorage.setItem(JOB_KEY, job);
    else sessionStorage.removeItem(JOB_KEY);
  } catch {}
};

/** A pattern's web address in, everything read out. Nothing is saved. */
export function WebsiteTest() {
  const [url, setUrl] = useState("");
  const [state, setState] = useState<"idle" | "reading">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  function finish(outcome: PatternReadOutcome) {
    remember(null);
    if (outcome.ok) setResult(outcome.read);
    else setMessage(outcome.failure.message);
    setState("idle");
  }

  // An address from the website search test (/test/find), ready to read.
  useEffect(() => {
    const given = new URLSearchParams(window.location.search).get("url");
    if (given) queueMicrotask(() => setUrl(given));
  }, []);

  // A read started before the phone reloaded the page is picked up again.
  useEffect(() => {
    let job: string | null = null;
    try {
      job = sessionStorage.getItem(JOB_KEY);
    } catch {}
    if (!job) return;
    let cancelled = false;
    queueMicrotask(() => !cancelled && setState("reading"));
    void waitForPatternRead(job, { endpoint: websiteEndpoint }).then((outcome) => !cancelled && finish(outcome));
    return () => {
      cancelled = true;
    };
  }, []);

  async function read() {
    setState("reading");
    setMessage(null);
    setResult(null);
    finish(await startWebsiteRead(url.trim(), { onStarted: remember }));
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <section className="flex flex-col gap-3">
        <Field label="Pattern web address" htmlFor="pattern-url">
          <TextInput
            id="pattern-url"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="https://"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </Field>
        <Button onClick={read} disabled={url.trim() === "" || state === "reading"}>
          {state === "reading" ? "Reading… this can take a minute" : "Read the website"}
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
