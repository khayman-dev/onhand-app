import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { requireProjectsAddon } from "@/app/people/access";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getItemTypes } from "@/core/capture/itemTypes";
import { loadProject } from "@/modules/projects/projects/load";
import { listProjectPhotos } from "@/modules/projects/projects/photos";
import { ProjectPhotos } from "@/modules/projects/projects/ProjectPhotos";
import { ProjectItems } from "@/modules/projects/projects/ProjectItems";
import { statusLabel } from "@/modules/projects/projects/projects";
import { offerReminder, statusOffer } from "@/modules/projects/projects/statusChange";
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
  const offeredFor = await requireProjectsAddon(supabase);
  const [itemTypes, registry] = await Promise.all([getItemTypes(supabase), loadRegistry(supabase)]);
  const loaded = await loadProject(supabase, id, itemTypes, registry, offeredFor);
  if (!loaded) notFound();
  const photos = await listProjectPhotos(supabase, loaded.project.id);
  const { project, rows, stock } = loaded;
  const offer = statusOffer(project.status, stock);
  const reminder = offer ? offerReminder(offer) : null;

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

      {/* What the status means for the stash, until it's done (PROJ-6 to PROJ-8). */}
      {reminder && (
        <p className="rounded-xl bg-surface px-3 py-2 text-small">
          {reminder.text}{" "}
          <Link href={`/projects/${project.id}/status`} className="underline">
            {reminder.action}
          </Link>
        </p>
      )}

      <ProjectPhotos projectId={project.id} initial={photos} />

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
