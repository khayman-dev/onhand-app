import type { SupabaseClient } from "@supabase/supabase-js";
import { getEnabledAddonKeys } from "@/core/addons/enabled";
import { createRegistry, type Addon, type Registry } from "@/core/extensions/registry";
import { projectsAddon } from "@/modules/projects";

/**
 * The app shell's list of add-ons. This is the one place that loads add-on
 * code (architecture Section 4, decision 0008).
 */
const addons: readonly Addon[] = [projectsAddon];

/**
 * A registry with only the add-ons in `enabledKeys` registered. `prepared`
 * holds what each add-on's prepare step read, by add-on key.
 */
export function buildRegistry(enabledKeys: ReadonlySet<string>, prepared: Readonly<Record<string, unknown>> = {}): Registry {
  const registry = createRegistry();
  for (const addon of addons) {
    if (enabledKeys.has(addon.key)) registry.register(addon, prepared[addon.key]);
  }
  return registry;
}

/** The registry for the signed-in account, from its `account_addons` rows. */
export async function loadRegistry(supabase: SupabaseClient): Promise<Registry> {
  const enabled = await getEnabledAddonKeys(supabase);
  const prepared: Record<string, unknown> = {};
  await Promise.all(
    addons
      .filter((a) => enabled.has(a.key) && a.prepare)
      .map(async (a) => {
        prepared[a.key] = await a.prepare!(supabase);
      }),
  );
  return buildRegistry(enabled, prepared);
}
