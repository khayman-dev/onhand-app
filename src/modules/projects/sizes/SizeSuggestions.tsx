"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Chip } from "@/components/Chip";
import type { BodyMeasurementEntry } from "@/core/ai/readPatternSleeve";
import { suggestSizes, type PersonMeasurement, type SizeRules } from "@/modules/projects/rules/size";
import { comparedText, fittingText, listText, noteText } from "./explain";

export type SizePerson = { id: string; name: string };

type Props = {
  people: SizePerson[];
  measurements: Record<string, PersonMeasurement[]>;
  chart: BodyMeasurementEntry[];
  /** Whether the body measurement chart is still saved as read, not checked (decision 0014). */
  chartNotChecked: boolean;
  garmentTypes: string[];
  /** Measurement type values and labels, in the list's order. */
  types: { value: string; label: string }[];
  rules: SizeRules;
  /** The pattern's sizes to choose from when it has no body measurement chart. */
  patternSizes: string[];
};

/**
 * Choose a person and see the sizes suggested from their current
 * measurements, with the reason for each (SIZE-1, SIZE-2). Suggested sizes
 * start selected, and the user can change them (SIZE-3).
 */
export function SizeSuggestions(props: Props) {
  const { people, measurements, chart, rules } = props;
  const [personId, setPersonId] = useState<string | null>(people.length === 1 ? people[0].id : null);
  const person = people.find((p) => p.id === personId) ?? null;

  const label = (type: string) => props.types.find((t) => t.value === type)?.label ?? type;
  const knownTypes = useMemo(() => props.types.map((t) => t.value), [props.types]);

  const suggestion = useMemo(
    () =>
      person
        ? suggestSizes({ chart, garmentTypes: props.garmentTypes, person: measurements[person.id] ?? [], knownTypes, rules })
        : null,
    [person, chart, props.garmentTypes, measurements, knownTypes, rules],
  );

  if (chart.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <p>This pattern has no body measurement chart, so the app can&rsquo;t suggest a size. Choose one yourself.</p>
        <SizePicker key="none" groups={[{ range: null, sizes: props.patternSizes, suggested: [] }]} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {people.length === 0 ? (
        <p>
          Add the person you&rsquo;re sewing for, with their measurements, to see a suggested size.{" "}
          <Link href="/people/new" className="underline">
            Add a person
          </Link>
        </p>
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="text-label text-muted">Who is it for?</h2>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Person">
            {people.map((p) => (
              <Chip key={p.id} kind="radio" size="medium" selected={p.id === personId} onClick={() => setPersonId(p.id)}>
                {p.name}
              </Chip>
            ))}
          </div>
        </section>
      )}

      {props.chartNotChecked && (
        <p className="rounded-xl border border-line bg-surface p-3 text-small">
          This pattern&rsquo;s body measurement chart is saved as read, not checked yet. Spot-check it on the pattern
          before you rely on these sizes.
        </p>
      )}

      {person && suggestion?.result === "suggested" && (
        <>
          {suggestion.measurements.length === 0 ? (
            <p>The chart doesn&rsquo;t give bust or hip, so the app can&rsquo;t suggest a size. Choose one yourself.</p>
          ) : (
            <p className="text-small text-muted">
              Picked by {listText(suggestion.measurements.map((m) => lower(label(m))))}, from {person.name}&rsquo;s current
              measurements. A suggestion is a starting point. It doesn&rsquo;t allow for ease, style, or how you like
              it to fit.
            </p>
          )}

          {suggestion.personMissing.length > 0 && (
            <p className="text-small">
              {person.name} has no {listText(suggestion.personMissing.map((m) => lower(label(m))))} recorded, so{" "}
              {suggestion.personMissing.length === 1 ? "it isn't" : "they aren't"} compared.{" "}
              <Link href={`/people/${person.id}/measure`} className="underline">
                Record measurements
              </Link>
            </p>
          )}

          {suggestion.ranges.map((r) => (
            <section key={r.range ?? ""} className="flex flex-col gap-2">
              {suggestion.ranges.length > 1 && <h2 className="text-label">Sizes {r.range}</h2>}
              <p className="text-body">
                {r.sizes.length === 0 ? (
                  "No size suggested."
                ) : (
                  <>
                    Suggested: <strong>{listText(r.sizes)}</strong>
                  </>
                )}
              </p>
              {(r.compared.length > 0 || r.notes.length > 0) && (
                <ul className="flex list-disc flex-col gap-1 pl-5 text-small">
                  {r.compared.map((c) => (
                    <li key={c.measurementType}>{comparedText(c, label)}</li>
                  ))}
                  {r.notes.map((n) => (
                    <li key={`${n.kind}-${n.measurementType}`}>{noteText(n, label)}</li>
                  ))}
                </ul>
              )}
              {r.fitting.length > 0 && (
                <div className="text-small">
                  <p className="text-muted">To adjust in fitting:</p>
                  <ul className="flex list-disc flex-col gap-1 pl-5">
                    {r.fitting.map((f) => (
                      <li key={f.measurementType}>{fittingText(f, label)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ))}

          {suggestion.unknownNames.length > 0 && (
            <p className="text-small text-muted">
              The chart also lists {listText(suggestion.unknownNames.map((n) => `“${n}”`))}, which the app doesn&rsquo;t
              match to a measurement. Check what the pattern means by{" "}
              {suggestion.unknownNames.length === 1 ? "it" : "them"}.
            </p>
          )}

          <SizePicker
            key={person.id}
            groups={suggestion.ranges.map((r) => ({
              range: suggestion.ranges.length > 1 ? r.range : null,
              sizes: chartSizes(chart, r.range),
              suggested: r.sizes,
            }))}
          />
        </>
      )}
    </div>
  );
}

type Group = { range: string | null; sizes: string[]; suggested: string[] };

/** The sizes to make: the suggested ones start selected, and any can be changed (SIZE-3). */
function SizePicker({ groups }: { groups: Group[] }) {
  const [selected, setSelected] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(groups.map((g) => [g.range ?? "", g.suggested])),
  );
  if (groups.every((g) => g.sizes.length === 0)) return null;
  const toggle = (range: string, size: string) =>
    setSelected((s) => {
      const now = s[range] ?? [];
      return { ...s, [range]: now.includes(size) ? now.filter((x) => x !== size) : [...now, size] };
    });

  return (
    <section className="flex flex-col gap-2 border-t border-line-soft pt-4">
      <h2 className="text-label text-muted">Sizes to make</h2>
      <p className="text-caption text-subtle">
        {groups.some((g) => g.suggested.length > 0) ? "Suggested sizes are selected. " : ""}Tap a size to change.
        Projects will keep your choice; for now it isn&rsquo;t saved.
      </p>
      {groups.map((g) => (
        <div key={g.range ?? ""} className="flex flex-col gap-1">
          {g.range && <p className="text-small text-muted">Sizes {g.range}</p>}
          <div className="flex flex-wrap gap-2" role="group" aria-label={g.range ? `Sizes ${g.range}` : "Sizes"}>
            {g.sizes.map((size) => {
              const range = g.range ?? "";
              return (
                <Chip
                  key={size}
                  kind="checkbox"
                  selected={(selected[range] ?? []).includes(size)}
                  onClick={() => toggle(range, size)}
                >
                  {size}
                </Chip>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}

/** A range's sizes in chart order. */
function chartSizes(chart: BodyMeasurementEntry[], range: string | null): string[] {
  const sizes: string[] = [];
  for (const e of chart) {
    if ((e.size_range || null) === range && !sizes.includes(e.size)) sizes.push(e.size);
  }
  return sizes;
}

function lower(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
