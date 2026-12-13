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
import { itemTitle } from "@/core/items/title";
import { loadStash } from "@/core/search/loadStash";
import { ProjectItems, type ProjectItemRow } from "@/modules/projects/projects/ProjectItems";
import { getProject, listProjectItems, statusLabel } from "@/modules/projects/projects/projects";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Project · ${brand.displayName}`,
};

/** A project: its status, notes, and what's in it (PROJ-1 to PROJ-4). */
export default function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <Screen>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <ProjectView params={params} />
      </Suspense>
    </Screen>
  );
}

async function ProjectView({ params }: { params: PageProps<"/projects/[id]">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const [project, itemTypes, registry] = await Promise.all([getProject(supabase, id), getItemTypes(supabase), loadRegistry(supabase)]);
  if (!project) notFound();
  const contents = await listProjectItems(supabase, project.id);
  const stash = contents.some((c) => c.kind === "stash")
    ? await loadStash(supabase, itemTypes, (s) => registry.displayStatus(s).value)
    : null;
  const typeLabel = (typeId: string | null) => itemTypes.find((t) => t.id === typeId)?.label ?? null;
  const statusText = (value: string) => registry.statuses().find((s) => s.value === value)?.label ?? value;

  const rows: ProjectItemRow[] = contents.flatMap((c): ProjectItemRow[] => {
    if (c.kind === "planned") return [{ id: c.id, kind: "planned", title: c.name, typeLabel: typeLabel(c.itemTypeId) }];
    const item = stash?.items.find((i) => i.id === c.itemId);
    if (!item || !stash) return [];
    const type = typeLabel(item.itemTypeId) ?? "item";
    return [
      {
        id: c.id,
        kind: "stash",
        itemId: item.id,
        href: `/items/${item.id}?from=${encodeURIComponent(`/projects/${project.id}`)}`,
        title: itemTitle(item, type, stash.context.definitions[item.itemTypeId] ?? [], stash.context.lists),
        typeLabel: type,
        status: statusText(item.status),
        thumbnailUrl: item.thumbnailUrl,
      },
    ];
  });

  return (
    <>
      <ScreenHeader
        leading={
          <ButtonLink href="/projects" variant="quiet" className="-ml-2">
            ‹ Projects
          </ButtonLink>
        }
        actions={
          <ButtonLink href={`/projects/${project.id}/edit`} variant="quiet">
            Edit
          </ButtonLink>
        }
      />
      <div>
        <h1 className="text-title">{project.name}</h1>
        <p className="text-small text-muted">{statusLabel(project.status)}</p>
        {project.notes && <p className="mt-2 whitespace-pre-line text-small">{project.notes}</p>}
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-label text-muted">In this project</h2>
        {rows.length === 0 ? (
          <p className="text-small text-muted">Nothing yet. Add patterns, fabrics, and notions from your stash, or what you still need to buy.</p>
        ) : (
          <ProjectItems rows={rows} />
        )}
      </section>

      <ButtonLink href={`/projects/${project.id}/add`} size="large" fullWidth variant={rows.length === 0 ? "primary" : "secondary"}>
        Add to the project
      </ButtonLink>
    </>
  );
}
