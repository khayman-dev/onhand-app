"use client";

import type { ComponentProps } from "react";
import { ProjectPatternSizes } from "@/modules/projects/projects/ProjectPatternSizes";
import { FabricMatches } from "./FabricMatches";
import { NotionMatches } from "./NotionMatches";
import type { PatternMatchData } from "./load";

/**
 * A pattern in a project against the stash: the fabric is matched for the
 * sizes suggested from the project's copy of the person's measurements, or
 * the sizes and views saved with the project (MATCH-1, MATCH-8). Changing
 * them here saves them with the project, as on Person and sizes.
 */
export function ProjectPatternMatch({
  sizes,
  match,
  backHref,
}: {
  sizes: Omit<ComponentProps<typeof ProjectPatternSizes>, "after">;
  match: PatternMatchData & { rules: NonNullable<PatternMatchData["rules"]> };
  backHref: string;
}) {
  return (
    <ProjectPatternSizes
      {...sizes}
      after={(selection, views) => (
        <>
        <FabricMatches
          fabrics={match.fabrics}
          advice={match.advice}
          yardage={sizes.pattern.yardageChart}
          sizeOrder={sizes.pattern.sizeOrder}
          rules={match.rules}
          lists={match.lists}
          selection={selection}
          views={views}
          backHref={backHref}
        />
        <NotionMatches
          needs={match.notions}
          items={match.notionItems}
          yardage={sizes.pattern.yardageChart}
          sizeOrder={sizes.pattern.sizeOrder}
          rules={match.rules}
          selection={selection}
          views={views}
          backHref={backHref}
        />
        </>
      )}
    />
  );
}
