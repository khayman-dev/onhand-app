"use client";

import { useEffect, useRef, useState } from "react";
import { RetakeTips } from "@/app/capture/RetakeTips";
import { Button } from "@/components/Button";
import { ErrorText } from "@/components/Field";
import { maxSleevePhotos } from "@/core/ai/readPatternSleeve";
import { readFound } from "@/core/capture/patternRead";
import { startPatternRead, type PatternRead } from "@/core/capture/readPattern";
import { keepScreenOn } from "@/core/capture/wakeLock";
import { downloadPhotos } from "@/core/items/photos";
import { createClient } from "@/lib/supabase/client";

/**
 * "Read again with these photos" on a saved pattern's edit screen, offered
 * once a photo is added (CAP-12, decision 0023). Reads all the pattern's
 * photos, up to six, and hands the read to the form, which keeps what's
 * saved and shows what the read adds or gives differently.
 */
export function RereadPattern({
  storagePaths,
  onRead,
  onReading,
  disabled,
}: {
  /** The pattern's photos, in order. */
  storagePaths: string[];
  onRead: (read: PatternRead) => void;
  /** Whether a read is running, which Save waits for. */
  onReading: (reading: boolean) => void;
  disabled: boolean;
}) {
  const [reading, setReading] = useState(false);
  const [failure, setFailure] = useState<{ unreadable: boolean; message: string } | null>(null);
  useEffect(() => onReading(reading), [reading, onReading]);
  // Save isn't held back if this leaves the screen mid-read, such as when a photo is removed.
  useEffect(() => () => onReading(false), [onReading]);
  const tooMany = storagePaths.length > maxSleevePhotos;

  // Keeps the screen on while reading, as on Add an item.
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

  async function read() {
    setReading(true);
    setFailure(null);
    try {
      const photos = await downloadPhotos(createClient(), storagePaths);
      const outcome = await startPatternRead(photos);
      if (!outcome.ok) setFailure({ unreadable: false, message: outcome.failure.message });
      else if (readFound(outcome.read.proposal) === "nothing") {
        setFailure({ unreadable: true, message: "Nothing could be read from these photos." });
      } else onRead(outcome.read);
    } catch (error) {
      setFailure({ unreadable: false, message: error instanceof Error ? error.message : "Something went wrong. Try again." });
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Button variant="secondary" size="large" fullWidth onClick={read} disabled={disabled || reading || tooMany}>
        {reading ? "Reading the pattern…" : "Read again with these photos"}
      </Button>
      <p className="text-small text-subtle" role={reading ? "status" : undefined}>
        {reading
          ? "This can take a minute. It keeps going even if your phone sleeps."
          : tooMany
            ? `The read takes up to ${maxSleevePhotos} photos. Remove one to read again.`
            : "Fills in what the pattern doesn't have yet. What's saved stays unless you choose otherwise."}
      </p>
      {failure?.unreadable ? (
        <div className="flex flex-col gap-2 rounded-xl border border-line p-4" role="alert">
          <h3 className="text-body font-medium">Retake the photos</h3>
          <p className="text-small">
            {failure.message} Remove the photos that didn&apos;t work with ×, add new ones, then read again.
          </p>
          <RetakeTips />
        </div>
      ) : (
        failure && <ErrorText>{failure.message}</ErrorText>
      )}
    </div>
  );
}
