"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import type { PatternDetails, WebsiteLink, WebsiteSearchProposal } from "@/core/ai/findPatternWebsite";
import { findWebsite } from "@/core/capture/findWebsite";
import { startWebsiteRead, type PatternRead } from "@/core/capture/readPattern";
import { searchDetails, searchOnItsOwn, shouldFindWebsite, withPatternLink } from "@/core/capture/websiteLink";
import type { Review } from "@/core/voice/review";

type State =
  | { status: "off" }
  | { status: "offered" }
  | { status: "searching" }
  | { status: "found"; proposal: WebsiteSearchProposal }
  | { status: "none"; searchedFor: string }
  | { status: "failed"; message: string }
  | { status: "reading"; url: string }
  | { status: "read"; url: string; summary: string }
  | { status: "unread"; url: string; message: string }
  | { status: "dismissed" };

/**
 * After a photo read, looks for the pattern's website from its brand, name,
 * and number, and asks the user to confirm the page (CAP-11, decision 0018).
 * The confirmed page becomes the Pattern link in the review (CAP-5), and is
 * then read so the screen can fill in what the photos didn't have. If it
 * can't be read, the link stays and the photo read carries on (CAP-7). One
 * per read: the screen gives it a new key for each read. When the photos
 * already have the yardage and body measurement charts, it doesn't search
 * on its own but offers a button instead.
 */
export function WebsiteFinder({
  review,
  onReview,
  onWorking,
  onWebsiteRead,
  charts,
  disabled,
}: {
  review: Review;
  /** The photo read's charts, to decide whether to search on its own. */
  charts: PatternRead["proposal"]["charts"];
  onReview: (review: Review) => void;
  /** Told while a search or read runs, so saving waits for it. */
  onWorking: (working: "searching" | "website" | null) => void;
  /** The confirmed page's read. Returns what it added, in words, to show here. */
  onWebsiteRead: (read: PatternRead) => string;
  disabled: boolean;
}) {
  // Searched once, as soon as the read is in, with the details it found,
  // unless the photos already have the charts.
  const [first] = useState<PatternDetails | null>(() => (searchOnItsOwn(review, charts) ? searchDetails(review) : null));
  const [state, setState] = useState<State>(() =>
    first ? { status: "searching" } : shouldFindWebsite(review) ? { status: "offered" } : { status: "off" },
  );

  async function search(details: PatternDetails) {
    setState({ status: "searching" });
    await run(details);
  }

  async function run(details: PatternDetails) {
    const outcome = await findWebsite(details);
    if (!outcome.ok) setState({ status: "failed", message: outcome.failure.message });
    else if (outcome.search.proposal.link) setState({ status: "found", proposal: outcome.search.proposal });
    else setState({ status: "none", searchedFor: outcome.search.proposal.searchedFor });
  }

  useEffect(() => {
    if (first) void run(first);
  }, [first]);

  const working = state.status === "searching" ? "searching" : state.status === "reading" ? "website" : null;
  useEffect(() => {
    onWorking(working);
    return () => onWorking(null);
  }, [working, onWorking]);

  function choose(link: WebsiteLink) {
    const next = withPatternLink(review, link.url);
    onReview(next);
    void readWebsite(String(next.values.pattern_link ?? link.url));
  }

  // Reads the confirmed page (CAP-5). The link stays whatever happens.
  async function readWebsite(url: string) {
    setState({ status: "reading", url });
    const outcome = await startWebsiteRead(url);
    if (outcome.ok) setState({ status: "read", url, summary: onWebsiteRead(outcome.read) });
    else setState({ status: "unread", url, message: outcome.failure.message });
  }

  // The details as they are now, for searching again after a correction.
  const now = searchDetails(review);
  const searchAgain = now && (
    <Button variant="quiet" size="small" onClick={() => search(now)} disabled={disabled}>
      Search again
    </Button>
  );

  switch (state.status) {
    case "off":
    case "dismissed":
      return null;
    case "offered":
      // The photos have the charts, so finding the website is up to the user.
      return now ? (
        <div className="flex flex-col items-start gap-1">
          <Button variant="secondary" size="small" onClick={() => search(now)} disabled={disabled}>
            Find the pattern&apos;s website
          </Button>
          <p className="text-small text-subtle">
            The photos have the charts. Find the website only if you want it saved as the Pattern link.
          </p>
        </div>
      ) : null;
    case "searching":
      return <Waiting title="Looking for the pattern's website…" note="This can take up to a minute. Save waits until it's done." />;
    case "reading":
      return (
        <Waiting
          title="Reading the pattern's website…"
          note="This can take a minute or two, and keeps going even if your phone sleeps. Save waits until it's done."
        />
      );
    case "read":
      return (
        <div className="flex flex-col gap-1 rounded-xl border border-line p-4" role="status">
          <h3 className="text-body font-medium">Website read</h3>
          <p className="text-small">{state.summary}</p>
          <p className="text-small text-subtle">It&apos;s saved as the Pattern link above. You can change it there.</p>
        </div>
      );
    case "unread":
      return (
        <div className="flex flex-col items-start gap-1">
          <p className="text-small text-subtle">
            {state.message} The website is still saved as the Pattern link, and the details from the photos are kept.
          </p>
          <Button variant="quiet" size="small" onClick={() => readWebsite(state.url)} disabled={disabled}>
            Read the website again
          </Button>
        </div>
      );
    case "none":
      return (
        <div className="flex flex-col items-start gap-1">
          <p className="text-small text-subtle">No website was found for {state.searchedFor}. Check the brand, name, and number above.</p>
          {searchAgain}
        </div>
      );
    case "failed":
      return (
        <div className="flex flex-col items-start gap-1">
          <p className="text-small text-subtle">{state.message}</p>
          {searchAgain}
        </div>
      );
    case "found": {
      const { link, others } = state.proposal;
      return (
        <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line p-4" aria-label="The pattern's website">
          <h3 className="text-body font-medium">Is this the pattern&apos;s website?</h3>
          <LinkChoice link={link!} label="Yes, this is it" onChoose={choose} disabled={disabled} primary />
          {others.length > 0 && (
            <>
              <p className="text-small text-muted">Or one of these:</p>
              {others.map((l) => (
                <LinkChoice key={l.url} link={l} label="Use this page" onChoose={choose} disabled={disabled} />
              ))}
            </>
          )}
          <Button variant="quiet" size="small" onClick={() => setState({ status: "dismissed" })} disabled={disabled}>
            {others.length > 0 ? "None of these" : "No, it isn't"}
          </Button>
        </section>
      );
    }
  }
}

/** Easy to see, so it's clear there's something to wait for. */
function Waiting({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-line p-4" role="status" aria-live="polite">
      <p className="flex items-center gap-2 text-body font-medium">
        <span aria-hidden className="size-3 shrink-0 animate-pulse rounded-full bg-primary" />
        {title}
      </p>
      <p className="text-small text-muted">{note}</p>
    </div>
  );
}

function LinkChoice({
  link,
  label,
  onChoose,
  disabled,
  primary = false,
}: {
  link: WebsiteLink;
  label: string;
  onChoose: (link: WebsiteLink) => void;
  disabled: boolean;
  primary?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {link.title && <p className={primary ? "font-medium" : "text-small font-medium"}>{link.title}</p>}
      <a href={link.url} target="_blank" rel="noreferrer" className="break-all text-small text-muted underline">
        {link.url}
      </a>
      <div>
        <Button variant={primary ? "primary" : "secondary"} size="small" onClick={() => onChoose(link)} disabled={disabled}>
          {label}
        </Button>
      </div>
    </div>
  );
}
