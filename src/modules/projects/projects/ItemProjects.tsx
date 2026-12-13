import Link from "next/link";
import { listProjectsForItem, statusLabel } from "./projects";

/** On an item's page: the projects it's in, each linking to the project (PROJ-4). */
export async function ItemProjects({ itemId }: { itemId: string }) {
  // Loaded here, not at the top, so registering the add-on doesn't need the server's settings.
  const { createClient } = await import("@/lib/supabase/server");
  const projects = await listProjectsForItem(await createClient(), itemId);
  if (projects.length === 0) return null;
  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-label text-muted">{projects.length === 1 ? "In a project" : `In ${projects.length} projects`}</h2>
      <ul className="flex flex-col">
        {projects.map((p) => (
          <li key={p.id}>
            <Link href={`/projects/${p.id}`} className="flex min-h-tap items-center justify-between gap-3 underline-offset-2">
              <span className="underline">{p.name}</span>
              <span className="text-small text-muted">{statusLabel(p.status)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
