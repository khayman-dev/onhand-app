import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAddonEnabled } from "@/core/addons/enabled";
import { loadProjectsAvailability } from "@/modules/projects/availability";
import { projectsConfig } from "@/modules/projects/config";

/**
 * Add-on screens, such as People and Sizes for a person, belong to the
 * Projects and Matching add-on. With the add-on off, or offered for no
 * collection type, they aren't there, even by address (architecture
 * Section 4, MOD-2, MOD-3). Returns the collection types it's offered for.
 */
export async function requireProjectsAddon(supabase: SupabaseClient): Promise<string[]> {
  if (!(await isAddonEnabled(supabase, projectsConfig.key))) notFound();
  const { collectionTypeIds } = await loadProjectsAvailability(supabase);
  if (collectionTypeIds.length === 0) notFound();
  return collectionTypeIds;
}
