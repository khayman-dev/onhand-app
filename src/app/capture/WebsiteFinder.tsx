"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import type { PatternDetails, WebsiteLink, WebsiteSearchProposal } from "@/core/ai/findPatternWebsite";
import { findWebsite } from "@/core/capture/findWebsite";
import { searchDetails, shouldFindWebsite, withPatternLink } from "@/core/capture/websiteLink";
import type { Review } from "@/core/voice/review";

type State =
  | { status: "off" }
  | { status: "searching" }
  | { status: "found"; proposal: WebsiteSearchProposal }
  | { status: "none"; searchedFor: string }
  | { status: "failed"; message: string }
  | { status: "chosen"; url: string }
  | { status: "dismissed" };

/**
 * After a photo read, looks for the pattern's website from its brand, name,
 * and number, and asks the user to confirm the page (CAP-11, decision 0018).
 * The confirmed page becomes the Pattern link in the review (CAP-5). One per
 * read: the screen gives it a new key for each read.
 */
export function WebsiteFinder({
  review,
  onReview,
  onSearching,
  disabled,
}: {
  review: Review;
  onReview: (review: Review) => void;
  /** Told while a search runs, so saving waits for it. */
  onSearching: (searching: boolean) => void;
  disabled: boolean;
}) {
  // Searched once, as soon as the read is in, with the details it found.
  const [first] = useState<PatternDetails | null>(() => (shouldFindWebsite(review) ? searchDetails(review) : null));
  const [state, setState] = useState<State>(first ? { status: "searching" } : { status: "off" });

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

  const searching = state.status === "searching";
  useEffect(() => {
    onSearching(searching);
    return () => onSearching(false);
  }, [searching, onSearching]);

  function choose(link: WebsiteLink) {
    onReview(withPatternLink(review, link.url));
    setState({ status: "chosen", url: link.url });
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
    case "searching":
      // Easy to see, so it's clear there's something to wait for.
      return (
        <div className="flex flex-col gap-1 rounded-xl border border-line p-4" role="status" aria-live="polite">
          <p className="flex items-center gap-2 text-body font-medium">
            <span aria-hidden className="size-3 shrink-0 animate-pulse rounded-full bg-primary" />
            Looking for the pattern&apos;s website…
          </p>
          <p className="text-small text-muted">This can take up to a minute. Save waits until it&apos;s done.</p>
        </div>
      );
    case "chosen":
      return (
        <p className="text-small text-subtle">
          The pattern&apos;s website is set as its Pattern link above. You can change it there.
        </p>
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
