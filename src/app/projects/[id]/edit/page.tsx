import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireProjectsAddon } from "@/app/people/access";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { ProjectEditor } from "@/modules/projects/projects/ProjectEditor";
import { getProject, projectForm } from "@/modules/projects/projects/projects";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Edit project · ${brand.displayName}`,
};

/** Change a project's name, status, or notes, or delete it (PROJ-1, PROJ-2). */
export default function EditProjectPage({ params }: PageProps<"/projects/[id]/edit">) {
  return (
    <Screen bottomBar>
      <ScreenHeader title="Edit project" />
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Editor params={params} />
      </Suspense>
    </Screen>
  );
}

async function Editor({ params }: { params: PageProps<"/projects/[id]/edit">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const project = await getProject(supabase, id);
  if (!project) notFound();
  return <ProjectEditor key={crypto.randomUUID()} projectId={project.id} initial={projectForm(project)} />;
}
