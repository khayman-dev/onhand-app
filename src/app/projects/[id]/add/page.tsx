import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { requireProjectsAddon } from "@/app/people/access";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getItemTypes } from "@/core/capture/itemTypes";
import { loadStash } from "@/core/search/loadStash";
import { AddToProject } from "@/modules/projects/projects/AddToProject";
import { getProject, listProjectItems } from "@/modules/projects/projects/projects";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Add to a project · ${brand.displayName}`,
};

/** Add stash items, or something still to buy, to a project (PROJ-3, PROJ-4). */
export default function AddToProjectPage({ params }: PageProps<"/projects/[id]/add">) {
  return (
    <Screen bottomBar>
      <ScreenHeader title="Add to the project" />
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Picker params={params} />
      </Suspense>
    </Screen>
  );
}

async function Picker({ params }: { params: PageProps<"/projects/[id]/add">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const [project, itemTypes, registry] = await Promise.all([getProject(supabase, id), getItemTypes(supabase), loadRegistry(supabase)]);
  if (!project) notFound();
  const [stash, inProject] = await Promise.all([
    loadStash(supabase, itemTypes, (s) => registry.displayStatus(s).value),
    listProjectItems(supabase, project.id),
  ]);
  // Used and removed items aren't candidates for a new project.
  const items = stash.items.filter((i) => i.status !== "used" && i.status !== "removed");

  return (
    <AddToProject
      key={crypto.randomUUID()}
      projectId={project.id}
      projectName={project.name}
      items={items}
      context={stash.context}
      itemTypes={itemTypes.map((t) => ({ id: t.id, label: t.label }))}
      inProject={inProject.flatMap((p) => (p.kind === "stash" ? [p.itemId] : []))}
      count={inProject.length}
    />
  );
}
