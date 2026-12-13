"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { ErrorText, TextInput } from "@/components/Field";
import type { BodyMeasurementEntry, FinishedMeasurementEntry, SleeveCharts, YardageEntry } from "@/core/ai/readPatternSleeve";
import { amountOnly, widthLabel } from "@/core/attributes/chartGrid";
import { viewCaption } from "@/core/attributes/patternViews";
import type { Lists } from "@/core/attributes/types";
import { confirmCheck, setCheckText, type ChartKey, type CheckItem, type SpotCheck } from "@/core/capture/spotCheck";

const chartNames = {
  yardage_chart: "Yardage chart",
  body_measurement_chart: "Body measurements",
  finished_measurements: "Finished garment measurements",
} as const;

/**
 * The spot check (CAP-6, decision 0014): one entry the app picked from each
 * chart, plus any entry its consistency checks flagged. The user compares
 * each with the photos and confirms it or types the right amount. A chart is
 * saved marked spot-checked once all its entries here are confirmed. Charts
 * that came from the pattern's website are compared with the website.
 */
export function SpotCheckPanel({
  check,
  onCheck,
  charts,
  onCharts,
  lists,
  photos,
  websiteCharts = [],
  websiteLink = null,
  disabled,
}: {
  check: SpotCheck;
  onCheck: (check: SpotCheck) => void;
  charts: SleeveCharts;
  onCharts: (charts: SleeveCharts) => void;
  lists: Lists;
  /** Preview addresses of the photos, to compare with. */
  photos: string[];
  /** Charts read from the pattern's website rather than the photos. */
  websiteCharts?: ChartKey[];
  /** The website, to compare those charts with. */
  websiteLink?: string | null;
  disabled: boolean;
}) {
  const [bigPhoto, setBigPhoto] = useState<number | null>(null);
  if (check.items.length === 0) return null;
  const done = check.items.filter((i) => i.status === "confirmed").length;

  function confirm(n: number) {
    const result = confirmCheck(check, n, charts);
    onCheck(result.check);
    if (result.charts !== charts) onCharts(result.charts);
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
      <div>
        <h3 className="text-body font-medium">Spot-check the charts</h3>
        <p className="mt-1 text-small text-muted">
          Compare {check.items.length === 1 ? "this entry" : `these ${check.items.length} entries`} with the{" "}
          {check.items.some((i) => websiteCharts.includes(i.chart))
            ? check.items.every((i) => websiteCharts.includes(i.chart))
              ? "website"
              : "photos or website, as marked"
            : "photos"}
          , then
          confirm or correct each. Charts you check are saved as spot-checked; the rest are saved as not checked yet.
          {done > 0 && ` ${done} of ${check.items.length} done.`}
        </p>
      </div>

      {/* The photos, to compare with. Tap one to see it large. */}
      <div className="flex gap-2 overflow-x-auto">
        {photos.map((src, i) => (
          <button
            key={src}
            type="button"
            onClick={() => setBigPhoto(bigPhoto === i ? null : i)}
            className="shrink-0 rounded-lg ring-primary aria-pressed:ring-2"
            aria-pressed={bigPhoto === i}
            aria-label={`Photo ${i + 1}${bigPhoto === i ? ", shown large" : ""}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="h-16 w-16 rounded-lg object-cover" />
          </button>
        ))}
      </div>
      {bigPhoto !== null && photos[bigPhoto] && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photos[bigPhoto]} alt={`Photo ${bigPhoto + 1}`} className="w-full rounded-lg" />
      )}

      <ul className="flex flex-col gap-3">
        {check.items.map((item, n) => (
          <li key={`${item.chart}-${item.index}-${item.reason}`} className="flex flex-col gap-2 rounded-lg bg-background p-3">
            <p className="text-small text-muted">
              {chartNames[item.chart]}
              {websiteCharts.includes(item.chart) &&
                (websiteLink ? (
                  <>
                    {" · "}
                    <a href={websiteLink} target="_blank" rel="noreferrer" className="underline">
                      from the website
                    </a>
                  </>
                ) : (
                  " · from the website"
                ))}
              {item.reason === "flag" && <span className="text-danger"> · {item.why}</span>}
            </p>
            <p className="text-body">{describe(item, charts, lists)}</p>
            {item.status === "confirmed" ? (
              <div className="flex items-center gap-3">
                <p className="flex-1 text-body">
                  <span aria-hidden>✓ </span>
                  {amountWithUnit(item.text)}
                  <span className="sr-only"> confirmed</span>
                </p>
                <Button
                  variant="quiet"
                  size="small"
                  onClick={() => onCheck({ items: check.items.map((it, i) => (i === n ? { ...it, status: "open" } : it)) })}
                  disabled={disabled}
                >
                  Change
                </Button>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <TextInput
                    value={item.text}
                    onChange={(e) => onCheck(setCheckText(check, n, e.target.value))}
                    aria-label={`Amount for ${describe(item, charts, lists)}`}
                    autoComplete="off"
                    disabled={disabled}
                  />
                  <ErrorText>{item.error}</ErrorText>
                </div>
                <Button onClick={() => confirm(n)} disabled={disabled} className="shrink-0">
                  {item.text.trim() === entryOf(item, charts).original_text.trim() ? "Matches" : "Save fix"}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function entryOf(item: CheckItem, charts: SleeveCharts) {
  return (charts[item.chart] as (YardageEntry | BodyMeasurementEntry | FinishedMeasurementEntry)[])[item.index];
}

/**
 * Which entry this is, in words: such as "Fabric, View A (Dress), 45" wide,
 * size 14", or "Bust, size 14 (sizes 12-30)" in a chart with two size ranges.
 */
function describe(item: CheckItem, charts: SleeveCharts, lists: Lists): string {
  const e = entryOf(item, charts);
  const size = `size ${e.size}${e.size_range ? ` (sizes ${e.size_range})` : ""}`;
  if (item.chart === "yardage_chart") {
    const y = e as YardageEntry;
    const width = y.fabric_width ? `${widthLabel(y.fabric_width)} wide` : "no width";
    return [y.material, viewCaption(y.view, charts.views, { maxNameLength: 24 }), width, y.nap, size].filter(Boolean).join(", ");
  }
  if (item.chart === "body_measurement_chart") {
    const b = e as BodyMeasurementEntry;
    const name = (lists.measurement_type ?? []).find((v) => v.value === b.measurement_type)?.label ?? b.measurement_type;
    return `${name}, ${size}`;
  }
  const f = e as FinishedMeasurementEntry;
  return [f.view ? viewCaption(f.view, charts.views, { maxNameLength: 24 }) : null, f.measurement, size].filter(Boolean).join(", ");
}

/** "2 7/8 yd" → "2⅞ yd", like the sleeve. */
function amountWithUnit(text: string): string {
  const unit = /([A-Za-z"”″][A-Za-z.]*)\s*$/.exec(text.trim())?.[1];
  const amount = amountOnly(text);
  return unit ? `${amount} ${unit.toLowerCase()}` : amount;
}
