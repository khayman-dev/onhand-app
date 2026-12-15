"use client";

import { useState, type ReactNode } from "react";
import { Chip } from "@/components/Chip";
import type { YardageEntry } from "@/core/ai/readPatternSleeve";
import { widthLabel } from "@/core/attributes/chartGrid";
import { viewCaption, type PatternView } from "@/core/attributes/patternViews";
import {
  yardageFor,
  type Selection,
  type YardageAmount,
  type YardageRow,
} from "@/modules/projects/rules/yardage";
import { listText } from "./explain";

/**
 * How much to buy for the selected sizes and views (SIZE-4). Each size's
 * amount is shown as printed, and when they differ, the largest is the one
 * to buy.
 */
export function Yardage({
  chart,
  views,
  sizeOrder,
  selection,
  initialViews,
  onViewsChange,
  after,
}: {
  chart: YardageEntry[];
  views: PatternView[];
  sizeOrder: string[];
  selection: Selection;
  /** In a project, the views saved before (PROJ-12). */
  initialViews?: string[];
  /** In a project, saves the views chosen. */
  onViewsChange?: (views: string[]) => void;
  /** Shown below, given the views chosen, such as the fabric in the stash for them. */
  after?: (views: string[]) => ReactNode;
}) {
  // No view chosen shows every view.
  const [chosen, setChosen] = useState<string[]>(() => (initialViews ?? []).filter((l) => views.some((v) => v.label === l)));
  const anySize = selection.all.some((s) => s.sizes.length > 0);
  const result = yardageFor(chart, selection, chosen, sizeOrder);
  const toggle = (label: string) => {
    const next = chosen.includes(label) ? chosen.filter((x) => x !== label) : [...chosen, label];
    setChosen(next);
    onViewsChange?.(next);
  };

  return (
    <>
    <section className="flex flex-col gap-3 border-t border-line-soft pt-4">
      <h2 className="text-label text-muted">Yardage</h2>
      {chart.length === 0 ? (
        <p className="text-small">This pattern has no yardage chart.</p>
      ) : (
        <>
          {views.length > 1 && (
            <div className="flex flex-col gap-1">
              <p className="text-caption text-subtle">
                Tap the views you&rsquo;re making. With none chosen, every view
                shows.
              </p>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Views"
              >
                {views.map((v) => (
                  <Chip
                    key={v.label}
                    kind="checkbox"
                    selected={chosen.includes(v.label)}
                    onClick={() => toggle(v.label)}
                  >
                    {v.name ? `${v.label}: ${v.name}` : v.label}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          {!anySize ? (
            <p className="text-small">Select a size to see how much to buy.</p>
          ) : (
            <>
              {groups(result.rows).map((g) => (
                <div key={g.key} className="flex flex-col gap-1">
                  <h3 className="text-small font-medium">
                    {[
                      g.material,
                      viewCaption(g.view, views, { maxNameLength: 24 }) ??
                        "All views",
                      g.nap,
                      g.range ? `sizes ${g.range}` : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </h3>
                  <ul className="flex flex-col text-small">
                    {g.rows.map((row) => (
                      <li
                        key={row.width ?? ""}
                        className="flex items-baseline justify-between gap-3 border-t border-line-soft py-1"
                      >
                        <span className="text-muted">
                          {widthLabel(row.width ? { text: row.width } : null)}
                        </span>
                        <span className="text-right">{amountsText(row)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {result.rows.length === 0 && result.missingSizes.length === 0 && (
                <p className="text-small">
                  The yardage chart has nothing for these views.
                </p>
              )}
              {result.missingSizes.length > 0 && (
                <p className="text-small">
                  The yardage chart has no amounts for size{" "}
                  {listText(result.missingSizes)}.
                </p>
              )}
              {result.rows.some((r) => r.largest) && (
                <p className="text-caption text-subtle">
                  When the sizes need different amounts, buy the largest.
                </p>
              )}
            </>
          )}
        </>
      )}
    </section>
    {after?.(chosen)}
    </>
  );
}

/** One size's amount, or each size's and the one to buy. */
function amountsText(row: YardageRow) {
  if (row.amounts.length === 1) return row.amounts[0].text;
  const each = row.amounts
    .map((a: YardageAmount) => `${listText(a.sizes)}: ${a.text}`)
    .join(" · ");
  return (
    <>
      {each}
      {row.largest && (
        <>
          {" "}
          · <strong>Buy {row.largest.text}</strong>
        </>
      )}
    </>
  );
}

/** Rows that share a material, view, nap note, and range, in chart order, so each group lists its widths. */
function groups(rows: YardageRow[]) {
  const out: {
    key: string;
    material: string;
    view: string | null;
    nap: string | null;
    range: string | null;
    rows: YardageRow[];
  }[] = [];
  for (const row of rows) {
    const key = [
      row.material,
      row.view ?? "",
      row.nap ?? "",
      row.range ?? "",
    ].join("|");
    let g = out.find((x) => x.key === key);
    if (!g)
      out.push(
        (g = {
          key,
          material: row.material,
          view: row.view,
          nap: row.nap,
          range: row.range,
          rows: [],
        }),
      );
    g.rows.push(row);
  }
  return out;
}
