import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { requireProjectsAddon } from "@/app/people/access";
import { Screen } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getItemTypes } from "@/core/capture/itemTypes";
import { loadProject } from "@/modules/projects/projects/load";
import { StatusOfferForm } from "@/modules/projects/projects/StatusOfferForm";
import { statusOffer } from "@/modules/projects/projects/statusChange";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Project status · ${brand.displayName}`,
};

/**
 * After a project's status changes: what it means for the stash items in it
 * (PROJ-6 to PROJ-9, INV-6). With nothing to ask, it goes on to the project.
 */
export default function ProjectStatusPage({ params }: PageProps<"/projects/[id]/status">) {
  return (
    <Screen>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <StatusView params={params} />
      </Suspense>
    </Screen>
  );
}

async function StatusView({ params }: { params: PageProps<"/projects/[id]/status">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const [itemTypes, registry] = await Promise.all([getItemTypes(supabase), loadRegistry(supabase)]);
  const loaded = await loadProject(supabase, id, itemTypes, registry);
  if (!loaded) notFound();
  const offer = statusOffer(loaded.project.status, loaded.stock);
  if (!offer) redirect(`/projects/${id}`);
  return <StatusOfferForm projectId={id} projectName={loaded.project.name} offer={offer} />;
}
