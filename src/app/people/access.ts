import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAddonEnabled } from "@/core/addons/enabled";
import { projectsConfig } from "@/modules/projects/config";

/**
 * People screens belong to the Projects and Matching add-on. With the add-on
 * off, they aren't there, even by address (architecture Section 4, MOD-2).
 */
export async function requireProjectsAddon(supabase: SupabaseClient): Promise<void> {
  if (!(await isAddonEnabled(supabase, projectsConfig.key))) notFound();
}
