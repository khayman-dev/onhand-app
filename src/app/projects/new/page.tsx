import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireProjectsAddon } from "@/app/people/access";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { ProjectEditor } from "@/modules/projects/projects/ProjectEditor";
import { emptyProjectForm } from "@/modules/projects/projects/projects";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Add a project · ${brand.displayName}`,
};

/** Start a project (PROJ-1). */
export default function NewProjectPage() {
  return (
    <Screen bottomBar>
      <ScreenHeader title="Add a project" />
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Editor />
      </Suspense>
    </Screen>
  );
}

async function Editor() {
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  // A new key on every visit gives a fresh form (Next.js keeps screens you leave).
  return <ProjectEditor key={crypto.randomUUID()} initial={emptyProjectForm} />;
}
