"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ErrorText } from "@/components/Field";
import { shownDate } from "@/modules/projects/people/measurements";
import type { SizeRules } from "@/modules/projects/rules/size";
import type { PatternSizeProps } from "@/modules/projects/sizes/patternProps";
import { SizeSuggestions, type SizePerson } from "@/modules/projects/sizes/SizeSuggestions";
import { createClient } from "@/lib/supabase/client";
import { choosePerson, saveSizes, saveViews, snapshotForSizes, type ProjectPattern, type SavedSizes } from "./patterns";

/**
 * A pattern in a project: who it's for, and the sizes and views to make
 * (PROJ-12 to PROJ-14). Choosing a person copies their current measurements
 * into the project, and sizes are suggested from that copy. Every choice
 * saves straight away.
 */
export function ProjectPatternSizes({
  projectItemId,
  people,
  saved,
  rules,
  pattern,
}: {
  projectItemId: string;
  people: SizePerson[];
  saved: ProjectPattern | null;
  rules: SizeRules;
  pattern: PatternSizeProps;
}) {
  const router = useRouter();
  const [copying, setCopying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  // Saves run one after another, so a quick second tap can't be overwritten by the first.
  const queue = useRef<Promise<void>>(Promise.resolve());

  const personId = saved?.personId ?? null;
  const person = people.find((p) => p.id === personId) ?? null;

  function save(work: () => Promise<void>) {
    setError(null);
    setStatus("Saving…");
    queue.current = queue.current
      .then(work)
      .then(() => setStatus("Saved"))
      .catch((e) => {
        setStatus(null);
        setError(e instanceof Error ? e.message : "That wasn't saved. Try again.");
      });
  }

  async function onPersonChange(id: string) {
    if (id === personId || copying) return;
    const name = people.find((p) => p.id === id)?.name ?? "their";
    setError(null);
    setStatus(null);
    setCopying(name);
    try {
      await queue.current;
      await choosePerson(createClient(), projectItemId, id);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The person wasn't saved. Try again.");
    }
    setCopying(null);
  }

  const taken = saved?.snapshotTakenAt ? shownDate(saved.snapshotTakenAt.slice(0, 10)) : null;

  return (
    <div className="flex flex-col gap-3">
      {copying && (
        <p className="text-small text-muted" role="status">
          Copying {copying}&rsquo;s measurements into the project…
        </p>
      )}
      {person && !copying && (
        <p className="text-small text-muted">
          {saved && saved.snapshot.length > 0
            ? `${person.name}’s measurements were copied into this project on ${taken}. They stay as they are when ${person.name}’s measurements change.`
            : `${person.name} had no measurements recorded when chosen.`}
        </p>
      )}
      <SizeSuggestions
        {...pattern}
        rules={rules}
        people={people}
        measurements={personId && saved ? { [personId]: snapshotForSizes(saved.snapshot) } : {}}
        saving={{
          personId,
          onPersonChange: (id) => void onPersonChange(id),
          measurementsFrom: `the measurements copied into this project${taken ? ` on ${taken}` : ""}`,
          sizes: saved?.sizes ?? [],
          onSizesChange: (sizes: SavedSizes[]) => save(() => saveSizes(createClient(), projectItemId, sizes)),
          views: saved?.views ?? [],
          onViewsChange: (views: string[]) => save(() => saveViews(createClient(), projectItemId, views)),
        }}
      />
      <p className="text-caption text-subtle" role="status" aria-live="polite">
        {status}
      </p>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
