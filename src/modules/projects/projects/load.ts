import type { SupabaseClient } from "@supabase/supabase-js";
import type { ItemType } from "@/core/capture/itemTypes";
import type { Registry } from "@/core/extensions/registry";
import { itemTitle } from "@/core/items/title";
import { loadStash } from "@/core/search/loadStash";
import type { ProjectItemRow } from "./ProjectItems";
import { getProject, itemStock, listProjectItems, otherActiveProjects, type Project } from "./projects";
import type { StockItem } from "./statusChange";

/**
 * A project with what's in it: rows for its page, and its stash items with
 * their saved statuses for the status offers (PROJ-6 to PROJ-9).
 */
export async function loadProject(
  supabase: SupabaseClient,
  id: string,
  itemTypes: ItemType[],
  registry: Registry,
): Promise<{ project: Project; rows: ProjectItemRow[]; stock: StockItem[] } | null> {
  const project = await getProject(supabase, id);
  if (!project) return null;
  const contents = await listProjectItems(supabase, project.id);
  const itemIds = contents.flatMap((c) => (c.kind === "stash" ? [c.itemId] : []));
  const [stash, saved, others] =
    itemIds.length > 0
      ? await Promise.all([
          loadStash(supabase, itemTypes, (s) => registry.displayStatus(s).value),
          itemStock(supabase, itemIds),
          otherActiveProjects(supabase, project.id, itemIds),
        ])
      : [null, new Map(), new Map<string, string[]>()];
  const type = (typeId: string | null) => itemTypes.find((t) => t.id === typeId);
  const statusText = (value: string) => registry.displayStatus(value).label;

  const rows: ProjectItemRow[] = [];
  const stock: StockItem[] = [];
  for (const c of contents) {
    if (c.kind === "planned") {
      rows.push({ id: c.id, kind: "planned", title: c.name, typeLabel: type(c.itemTypeId)?.label ?? null });
      continue;
    }
    const item = stash?.items.find((i) => i.id === c.itemId);
    if (!item || !stash) continue;
    const t = type(item.itemTypeId);
    const typeLabel = t?.label ?? "item";
    const title = itemTitle(item, typeLabel, stash.context.definitions[item.itemTypeId] ?? [], stash.context.lists);
    const status = saved.get(item.id)?.status ?? item.status;
    rows.push({
      id: c.id,
      kind: "stash",
      itemId: item.id,
      href: `/items/${item.id}?from=${encodeURIComponent(`/projects/${project.id}`)}`,
      title,
      typeLabel,
      status: statusText(status),
      thumbnailUrl: item.thumbnailUrl,
    });
    stock.push({
      itemId: item.id,
      title,
      typeLabel,
      status,
      isConsumable: t?.isConsumable ?? true,
      remainingText: saved.get(item.id)?.remainingText ?? null,
      otherActive: others.get(item.id) ?? [],
    });
  }
  return { project, rows, stock };
}
