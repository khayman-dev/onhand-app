import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { requireProjectsAddon } from "@/app/people/access";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getItemTypes } from "@/core/capture/itemTypes";
import { loadSearchableProjects } from "@/modules/projects/projects/load";
import { ProjectBrowser } from "@/modules/projects/projects/ProjectBrowser";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Projects · ${brand.displayName}`,
};

/** Your projects, most recently changed first, with search and filters (PROJ-1, PROJ-10). Part of the Projects and Matching add-on. */
export default function ProjectsPage() {
  return (
    <Screen>
      <ScreenHeader
        title="Projects"
        actions={
          <ButtonLink href="/" variant="quiet">
            Home
          </ButtonLink>
        }
      />
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Projects />
      </Suspense>
    </Screen>
  );
}

async function Projects() {
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const [itemTypes, registry] = await Promise.all([getItemTypes(supabase), loadRegistry(supabase)]);
  const projects = await loadSearchableProjects(supabase, itemTypes, (s) => registry.displayStatus(s).value);

  return (
    <>
      {projects.length === 0 ? (
        <p className="text-muted">
          Plan what you&rsquo;ll make, with the patterns, fabrics, and notions from your stash, and what you still need to buy.
        </p>
      ) : (
        <ProjectBrowser projects={projects} />
      )}
      <ButtonLink href="/projects/new" size="large" fullWidth variant={projects.length === 0 ? "primary" : "secondary"}>
        Add a project
      </ButtonLink>
    </>
  );
}
