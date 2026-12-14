import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireProjectsAddon } from "@/app/people/access";
import { ButtonLink } from "@/components/Button";
import { PhotoTile } from "@/components/PhotoTile";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { listProjects, statusLabel } from "@/modules/projects/projects/projects";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Projects · ${brand.displayName}`,
};

/** Your projects, most recently changed first (PROJ-1). Part of the Projects and Matching add-on. */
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
  const projects = await listProjects(supabase);

  return (
    <>
      {projects.length === 0 ? (
        <p className="text-muted">
          Plan what you&rsquo;ll make, with the patterns, fabrics, and notions from your stash, and what you still need to buy.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
          {projects.map((p) => (
            <li key={p.id}>
              <Link href={`/projects/${p.id}`} className="flex min-h-tap items-center gap-3 px-3 py-2">
                <span className="w-12 shrink-0">
                  <PhotoTile src={p.thumbnailUrl} alt="" corners="small" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{p.name}</span>
                  <span className="block text-small text-muted">
                    {p.itemCount === 0 ? "Nothing in it yet" : `${p.itemCount} ${p.itemCount === 1 ? "item" : "items"}`}
                  </span>
                </span>
                <span className="shrink-0 text-small text-muted">{statusLabel(p.status)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ButtonLink href="/projects/new" size="large" fullWidth variant={projects.length === 0 ? "primary" : "secondary"}>
        Add a project
      </ButtonLink>
    </>
  );
}
