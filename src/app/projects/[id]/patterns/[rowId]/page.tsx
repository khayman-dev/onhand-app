import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireProjectsAddon } from "@/app/people/access";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { listCurrentMeasurements } from "@/modules/projects/people/measurements";
import { listPeople } from "@/modules/projects/people/people";
import { getProjectPattern } from "@/modules/projects/projects/patterns";
import { ProjectPatternSizes } from "@/modules/projects/projects/ProjectPatternSizes";
import { getProject, listProjectItems } from "@/modules/projects/projects/projects";
import { loadPatternSizes } from "@/modules/projects/sizes/patternProps";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Person and sizes · ${brand.displayName}`,
};

/**
 * A pattern in a project: who it's for, and the sizes and views to make,
 * kept for this project alone (PROJ-12 to PROJ-14).
 */
export default function ProjectPatternPage({ params }: PageProps<"/projects/[id]/patterns/[rowId]">) {
  return (
    <Screen>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <ProjectPattern params={params} />
      </Suspense>
    </Screen>
  );
}

async function ProjectPattern({ params }: { params: PageProps<"/projects/[id]/patterns/[rowId]">["params"] }) {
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
  const [people, saved] = await Promise.all([listPeople(supabase), getProjectPattern(supabase, row.id)]);
  const latest = saved?.personId ? await listCurrentMeasurements(supabase, saved.personId) : [];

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
        <h1 className="text-title">Person and sizes</h1>
        <p className="text-small text-muted">
          {pattern.title}, for {project.name}. These choices are kept for this project alone.
        </p>
      </div>
      {pattern.rules ? (
        <ProjectPatternSizes
          projectItemId={row.id}
          people={people.map((p) => ({ id: p.id, name: p.name }))}
          saved={saved}
          rules={pattern.rules}
          pattern={pattern.props}
          latest={latest.map((m) => ({ measurementType: m.measurementType, originalText: m.originalText, measuredOn: m.measuredOn }))}
        />
      ) : (
        <p>Size suggestions aren&rsquo;t set up for this kind of pattern.</p>
      )}
    </>
  );
}
