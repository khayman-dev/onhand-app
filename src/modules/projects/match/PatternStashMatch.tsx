"use client";

import type { PersonMeasurement, SizeRules } from "@/modules/projects/rules/size";
import type { PatternSizeProps } from "@/modules/projects/sizes/patternProps";
import { SizeSuggestions, type SizePerson } from "@/modules/projects/sizes/SizeSuggestions";
import { FabricMatches } from "./FabricMatches";
import { NotionMatches } from "./NotionMatches";
import type { PatternMatchData } from "./load";

/**
 * A pattern against the stash: choose a person, and the fabric is matched
 * for the sizes suggested from their current measurements, or the sizes
 * and views chosen instead (MATCH-1, MATCH-8). With no person, it's
 * matched against every size on the chart.
 */
export function PatternStashMatch({
  pattern,
  sizeRules,
  people,
  measurements,
  match,
  backHref,
}: {
  pattern: PatternSizeProps;
  sizeRules: SizeRules | null;
  people: SizePerson[];
  measurements: Record<string, PersonMeasurement[]>;
  match: PatternMatchData & { rules: NonNullable<PatternMatchData["rules"]> };
  backHref: string;
}) {
  const fabric = (selection: Parameters<typeof FabricMatches>[0]["selection"], views: string[]) => (
    <>
    <FabricMatches
      fabrics={match.fabrics}
      advice={match.advice}
      yardage={pattern.yardageChart}
      sizeOrder={pattern.sizeOrder}
      rules={match.rules}
      lists={match.lists}
      selection={selection}
      views={views}
      backHref={backHref}
    />
    <NotionMatches
      needs={match.notions}
      items={match.notionItems}
      yardage={pattern.yardageChart}
      sizeOrder={pattern.sizeOrder}
      rules={match.rules}
      selection={selection}
      views={views}
      backHref={backHref}
    />
    </>
  );
  if (!sizeRules) return fabric(null, []);
  return <SizeSuggestions {...pattern} rules={sizeRules} people={people} measurements={measurements} after={fabric} />;
}
