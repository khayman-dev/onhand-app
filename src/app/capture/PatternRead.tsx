"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { ErrorText } from "@/components/Field";
import { PatternCharts } from "@/components/PatternCharts";
import type { ListValue } from "@/core/attributes/types";
import { readFound } from "@/core/capture/patternRead";
import { startPatternRead, type PatternRead as PatternReadResult, type PatternReadFailure } from "@/core/capture/readPattern";
import { keepScreenOn } from "@/core/capture/wakeLock";
import { startPhotoReview, type Review } from "@/core/voice/review";
import type { ChartKey, SpotCheck } from "@/core/capture/spotCheck";
import { RetakeTips } from "./RetakeTips";
import { ReviewPanel } from "./ReviewPanel";
import { SpotCheckPanel } from "./SpotCheckPanel";
import { WebsiteFinder } from "./WebsiteFinder";

/**
 * Reads a pattern from its photos on Add an item (CAP-4). The short details
 * are reviewed before saving, like voice entry (CAP-6), and the app looks
 * for the pattern's website to confirm as its Pattern link (CAP-11), then
 * reads it to fill in what the photos didn't have (CAP-5). The views, fabric
 * recommendations, notions, and charts are shown as read, and the charts are
 * saved marked "not checked yet" until the spot check arrives (decision 0014).
 *
 * The read finishes on the server even if the phone sleeps, and the screen
 * is kept on while it runs where the phone allows.
 */
export function PatternRead({
  photos,
  photoPreviews,
  spotCheck,
  onSpotCheck,
  read,
  onRead,
  onChartsCorrected,
  review,
  onReview,
  onAddOwn,
  onWorking,
  onWebsiteRead,
  websiteCharts,
  disabled,
}: {
  photos: Blob[];
  /** Preview addresses of the same photos, to compare with in the spot check. */
  photoPreviews: string[];
  spotCheck: SpotCheck | null;
  onSpotCheck: (check: SpotCheck) => void;
  read: PatternReadResult | null;
  /** A new read. */
  onRead: (read: PatternReadResult | null) => void;
  /** A chart entry corrected in the spot check. */
  onChartsCorrected: (charts: PatternReadResult["proposal"]["charts"]) => void;
  review: Review | null;
  onReview: (review: Review | null) => void;
  onAddOwn: (listKey: string, label: string) => Promise<ListValue>;
  /** What the read is doing, which saving waits for. */
  onWorking: (working: PatternWork) => void;
  /** The confirmed website's read, to combine with the photo read. Returns what it added, in words. */
  onWebsiteRead: (read: PatternReadResult) => string;
  /** Charts that came from the website, which the spot check compares with the website. */
  websiteCharts: ChartKey[];
  disabled: boolean;
}) {
  const [reading, setReading] = useState(false);
  const [failure, setFailure] = useState<PatternReadFailure | null>(null);
  // The photos the read was from, so swapping one for a retake offers a new read.
  const [readPhotos, setReadPhotos] = useState<Blob[]>([]);
  // Charts aren't checked or edited here yet, so they start folded away.
  const [showCharts, setShowCharts] = useState(false);
  // Counts reads, so each new read starts its own website search. A chart
  // correction in the spot check changes the read but isn't a new one.
  const [readNumber, setReadNumber] = useState(0);

  // Finding and reading the website after the read, which saving also waits for (CAP-11).
  const [website, setWebsite] = useState<"searching" | "website" | null>(null);
  useEffect(() => onWorking(reading ? "reading" : website), [reading, website, onWorking]);

  // Keeps the screen on while reading. The phone drops the lock when the
  // screen is hidden, so it's asked for again on coming back.
  const releaseLock = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!reading) return;
    const take = () => {
      if (document.visibilityState !== "visible") return;
      void keepScreenOn().then((release) => {
        releaseLock.current?.();
        releaseLock.current = release;
      });
    };
    take();
    document.addEventListener("visibilitychange", take);
    return () => {
      document.removeEventListener("visibilitychange", take);
      releaseLock.current?.();
      releaseLock.current = null;
    };
  }, [reading]);

  async function readPattern() {
    setReading(true);
    setFailure(null);
    const outcome = await startPatternRead(photos);
    setReading(false);
    if (outcome.ok && readFound(outcome.read.proposal) === "nothing") {
      // Nothing found is a photo that couldn't be read: ask for new photos (CAP-7).
      onRead(null);
      onReview(null);
      setFailure({ kind: "unreadable", message: "Nothing could be read from these photos." });
    } else if (outcome.ok) {
      setReadPhotos(photos);
      setReadNumber((n) => n + 1);
      onRead(outcome.read);
      onReview(startPhotoReview(outcome.read));
    } else {
      // The photos stay either way, so the item can still be saved (CAP-7).
      setFailure(outcome.failure);
    }
  }

  // Details the photos and the spoken description disagree on are chosen
  // between on Add an item, near Save (VOICE-7).
  const toCheck = read?.proposal.toCheck ?? [];

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {!read || readPhotos.length !== photos.length || photos.some((p, i) => p !== readPhotos[i]) ? (
        <>
          {/* The main button until there's a read, so Save isn't the obvious next step. */}
          <Button variant={read ? "secondary" : "primary"} size="large" fullWidth onClick={readPattern} disabled={disabled || reading}>
            {reading ? "Reading the pattern…" : read ? "Read again with these photos" : "Read the pattern"}
          </Button>
          <p className="text-small text-subtle" role={reading ? "status" : undefined}>
            {reading
              ? "This can take a minute. It keeps going even if your phone sleeps."
              : "Fills in the details and charts from the sleeve and instruction photos, up to six."}
          </p>
        </>
      ) : null}
      {failure?.kind === "unreadable" ? (
        // Retaking the photos is the way forward: charts aren't typed in by hand (CAP-7).
        <div className="flex flex-col gap-2 rounded-xl border border-line p-4" role="alert">
          <h3 className="text-body font-medium">Retake the photos</h3>
          <p className="text-small">
            {failure.message} Remove the photos that didn&apos;t work with ×, add new ones, then tap Read the pattern.
          </p>
          <RetakeTips />
          <p className="text-small text-subtle">Or save the photos now, and type the short details on the item later.</p>
        </div>
      ) : (
        failure && <ErrorText>{`${failure.message} You can still save the photos now.`}</ErrorText>
      )}

      {read && review && (
        <>
          {toCheck.length > 0 && (
            <div className="rounded-xl border border-line p-4">
              <h3 className="text-body font-medium">Needs checking</h3>
              <ul className="mt-1 list-disc pl-5 text-small">
                {toCheck.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          <ReviewPanel review={review} onChange={onReview} onAddOwn={onAddOwn} disabled={disabled} />
          {/* A new search for each read (CAP-11). */}
          <WebsiteFinder
            key={readNumber}
            review={review}
            onReview={onReview}
            onWorking={setWebsite}
            onWebsiteRead={onWebsiteRead}
            charts={read.proposal.charts}
            disabled={disabled}
          />
          {spotCheck && (
            <SpotCheckPanel
              check={spotCheck}
              onCheck={onSpotCheck}
              charts={read.proposal.charts}
              onCharts={onChartsCorrected}
              lists={read.lists}
              photos={photoPreviews}
              websiteCharts={websiteCharts}
              websiteLink={typeof review.values.pattern_link === "string" ? review.values.pattern_link : null}
              disabled={disabled}
            />
          )}
          {/* Not while the website may still have the charts. */}
          {readFound(read.proposal) === "no_charts" && website === null && (
            <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
              <h3 className="text-body font-medium">No charts found</h3>
              <p className="text-small">
                If the yardage or measurement charts are in these photos, retaking them may help. Remove those photos
                with ×, add new ones, then read again.
              </p>
              <RetakeTips />
            </div>
          )}
          {/* Fabric advice stays in view; the charts fold away until wanted. */}
          <PatternCharts charts={read.proposal.charts} lists={read.lists} headingLevel="h3" parts="lists" />
          {countCharts(read) > 0 && (
            <Button variant="secondary" onClick={() => setShowCharts((v) => !v)} aria-expanded={showCharts}>
              {showCharts ? "Hide charts" : `Show charts (${countCharts(read)})`}
            </Button>
          )}
          {showCharts && (
            <PatternCharts
              charts={read.proposal.charts}
              lists={read.lists}
              headingLevel="h3"
              parts="charts"
              chartNote="Charts you spot-check above are saved as spot-checked. You can check and edit whole charts on a computer later."
            />
          )}
        </>
      )}
    </div>
  );
}

/** What a pattern read is doing: reading the photos, finding the website, or reading it. */
export type PatternWork = "reading" | "searching" | "website" | null;

/** How many of the three charts have entries. */
function countCharts(read: PatternReadResult): number {
  const c = read.proposal.charts;
  return [c.yardage_chart, c.body_measurement_chart, c.finished_measurements].filter((e) => e.length > 0).length;
}
