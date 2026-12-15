import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { requireProjectsAddon } from "@/app/people/access";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getItemTypes } from "@/core/capture/itemTypes";
import { loadPatternMatch } from "@/modules/projects/match/load";
import { ProjectPatternMatch } from "@/modules/projects/match/ProjectPatternMatch";
import { listCurrentMeasurements } from "@/modules/projects/people/measurements";
import { listPeople } from "@/modules/projects/people/people";
import { getProjectPattern } from "@/modules/projects/projects/patterns";
import { getProject, listProjectItems } from "@/modules/projects/projects/projects";
import { loadPatternSizes } from "@/modules/projects/sizes/patternProps";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `From your stash · ${brand.displayName}`,
};

/**
 * The fabric in the stash for a pattern in a project, for the project's
 * person, snapshot, sizes, and views (MATCH-1, MATCH-5 to MATCH-8).
 */
export default function ProjectPatternMatchPage({ params }: PageProps<"/projects/[id]/patterns/[rowId]/match">) {
  return (
    <Screen>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Match params={params} />
      </Suspense>
    </Screen>
  );
}

async function Match({ params }: { params: PageProps<"/projects/[id]/patterns/[rowId]/match">["params"] }) {
  const { id, rowId } = await params;
  await connection();
  const supabase = await createClient();
  const offeredFor = await requireProjectsAddon(supabase);
  const project = await getProject(supabase, id);
  if (!project) notFound();
  const row = (await listProjectItems(supabase, project.id)).find((r) => r.id === rowId);
  if (row?.kind !== "stash") notFound();
  // Only for patterns in collection types with matching and size rules (MOD-3).
  const pattern = await loadPatternSizes(supabase, row.itemId, offeredFor);
  if (!pattern) notFound();
  const [people, saved, itemTypes, registry] = await Promise.all([
    listPeople(supabase),
    getProjectPattern(supabase, row.id),
    getItemTypes(supabase),
    loadRegistry(supabase),
  ]);
  const [latest, match] = await Promise.all([
    saved?.personId ? listCurrentMeasurements(supabase, saved.personId) : Promise.resolve([]),
    loadPatternMatch(supabase, pattern.item, itemTypes, (s) => registry.displayStatus(s).value),
  ]);
  const rules = match.rules;

  return (
    <>
      <ScreenHeader
        leading={
          <ButtonLink href={`/projects/${project.id}`} variant="quiet" className="-ml-2">
            ‹ {project.name}
          </ButtonLink>
        }
      />
      <div>
        <h1 className="text-title">From your stash</h1>
        <p className="text-small text-muted">
          {pattern.title}, for {project.name}. Sizes and views chosen here are kept with the project.
        </p>
      </div>
      {rules && pattern.rules ? (
        <ProjectPatternMatch
          sizes={{
            projectItemId: row.id,
            people: people.map((p) => ({ id: p.id, name: p.name })),
            saved,
            rules: pattern.rules,
            pattern: pattern.props,
            latest: latest.map((m) => ({ measurementType: m.measurementType, originalText: m.originalText, measuredOn: m.measuredOn })),
          }}
          match={{ ...match, rules }}
          backHref={`/projects/${project.id}/patterns/${row.id}/match`}
        />
      ) : (
        <p>Matching isn&rsquo;t set up for this kind of pattern.</p>
      )}
    </>
  );
}
