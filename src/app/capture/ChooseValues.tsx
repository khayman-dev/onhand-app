"use client";

import { Chip } from "@/components/Chip";

/** A detail two sources give differently, with each source's value in words. */
export type ShownConflict<C extends string> = { key: string; label: string; values: Record<C, string> };

/**
 * Details two sources give differently, such as sizes 6 to 22 on the sleeve
 * and 6 to 24 said out loud, or on the pattern's website. Both are shown and
 * the user picks one for each before saving (VOICE-7).
 */
export function ChooseValues<C extends string>({
  conflicts,
  sources,
  intro,
  choices,
  onChoose,
  disabled,
}: {
  conflicts: ShownConflict<C>[];
  /** Each source and how it's named, in the order shown. */
  sources: [C, string][];
  /** What gives the details differently, such as "The photos and what you said". */
  intro: string;
  choices: Record<string, C>;
  onChoose: (key: string, choice: C) => void;
  disabled: boolean;
}) {
  return (
    // Styled like the spot check panel, so it stands out the same way.
    <section className="flex flex-col gap-3 rounded-xl bg-surface p-4">
      <div>
        <h2 className="text-body font-medium">Choose one</h2>
        <p className="mt-1 text-small text-muted">
          {intro} give {conflicts.length === 1 ? "this detail" : "these details"} differently. Choose which to keep.
        </p>
      </div>
      {conflicts.map((c) => (
        <div key={c.key} className="flex flex-col gap-2 rounded-lg bg-background p-3" role="radiogroup" aria-label={c.label}>
          <p className="text-small text-muted">{c.label}</p>
          {sources.map(([choice, source]) => (
            <Chip
              key={choice}
              kind="radio"
              size="large"
              selected={choices[c.key] === choice}
              onClick={() => onChoose(c.key, choice)}
              disabled={disabled}
              className="flex-col !items-start py-2 text-left"
            >
              <span className="text-caption opacity-80">{source}</span>
              <span className="break-words">{c.values[choice]}</span>
            </Chip>
          ))}
        </div>
      ))}
    </section>
  );
}
