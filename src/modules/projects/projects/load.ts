import type { SupabaseClient } from "@supabase/supabase-js";
import type { ItemType } from "@/core/capture/itemTypes";
import type { Registry } from "@/core/extensions/registry";
import { itemTitle } from "@/core/items/title";
import { loadStash } from "@/core/search/loadStash";
import { searchText } from "@/core/search/search";
import type { ProjectItemRow } from "./ProjectItems";
import { getProject, itemStock, listProjectItems, listProjects, otherActiveProjects, type Project } from "./projects";
import type { SearchableProject } from "./search";
import { listPeople } from "@/modules/projects/people/people";
import { listProjectPatterns, type SavedSizes } from "./patterns";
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
  /** Collection types the add-on is offered for: their patterns get a person and sizes (PROJ-12). */
  offeredFor: string[] = [],
): Promise<{ project: Project; rows: ProjectItemRow[]; stock: StockItem[] } | null> {
  const project = await getProject(supabase, id);
  if (!project) return null;
  const contents = await listProjectItems(supabase, project.id);
  const itemIds = contents.flatMap((c) => (c.kind === "stash" ? [c.itemId] : []));
  const rowIds = contents.flatMap((c) => (c.kind === "stash" ? [c.id] : []));
  const [stash, saved, others, choices, people] =
    itemIds.length > 0
      ? await Promise.all([
          loadStash(supabase, itemTypes, (s) => registry.displayStatus(s).value),
          itemStock(supabase, itemIds),
          otherActiveProjects(supabase, project.id, itemIds),
          listProjectPatterns(supabase, rowIds),
          listPeople(supabase),
        ])
      : [null, new Map(), new Map<string, string[]>(), new Map(), []];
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
      patternChoices:
        t?.key === "pattern" && offeredFor.includes(t.collectionTypeId)
          ? {
              href: `/projects/${project.id}/patterns/${c.id}`,
              text: choicesText(choices.get(c.id), people),
            }
          : null,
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

/** A pattern's choices in a project, in a few words, such as "For Sample Person · size 14". */
export function choicesText(
  choices: { personId: string | null; sizes: SavedSizes[] } | undefined,
  people: { id: string; name: string }[],
): string {
  const person = people.find((p) => p.id === choices?.personId);
  const sizes = [...new Set((choices?.sizes ?? []).flatMap((g) => g.sizes))];
  const sizeText = sizes.length === 0 ? null : `${sizes.length === 1 ? "size" : "sizes"} ${sizes.join(", ")}`;
  if (!person) return sizeText ? sizeText.charAt(0).toUpperCase() + sizeText.slice(1) : "Choose who it's for and the sizes";
  return [`For ${person.name}`, sizeText ?? (choices?.sizes.length ? "no sizes chosen" : "suggested sizes")].join(" · ");
}

/**
 * Every project, with what's in it and who its patterns are for, for
 * searching and filtering (PROJ-10). Stash items are found by their title
 * and their details, such as fiber and color.
 */
export async function loadSearchableProjects(
  supabase: SupabaseClient,
  itemTypes: ItemType[],
  showStatus: (status: string) => string,
): Promise<SearchableProject[]> {
  const [projects, items, patterns, people] = await Promise.all([
    listProjects(supabase),
    supabase.from("project_items").select("id, project_id, item_id, planned_name"),
    supabase.from("project_patterns").select("project_item_id, person_id"),
    listPeople(supabase),
  ]);
  if (items.error) throw new Error(`Could not load the projects' items: ${items.error.message}`);
  if (patterns.error) throw new Error(`Could not load the projects' patterns: ${patterns.error.message}`);
  const rows = (items.data ?? []) as { id: string; project_id: string; item_id: string | null; planned_name: string | null }[];
  const stash = rows.some((r) => r.item_id) ? await loadStash(supabase, itemTypes, showStatus) : null;
  const stashById = new Map((stash?.items ?? []).map((i) => [i.id, i]));
  const personOf = new Map(((patterns.data ?? []) as { project_item_id: string; person_id: string | null }[]).map((p) => [p.project_item_id, p.person_id]));
  const nameOf = new Map(people.map((p) => [p.id, p.name]));

  return projects.map((project) => {
    const mine = rows.filter((r) => r.project_id === project.id);
    const itemNames: string[] = [];
    const texts: string[] = [];
    const who = new Map<string, string>();
    for (const r of mine) {
      if (r.planned_name) itemNames.push(r.planned_name);
      const item = r.item_id ? stashById.get(r.item_id) : undefined;
      if (item && stash) {
        const label = stash.context.typeLabels[item.itemTypeId] ?? "Item";
        itemNames.push(itemTitle(item, label, stash.context.definitions[item.itemTypeId] ?? [], stash.context.lists));
        texts.push(searchText(item, stash.context));
      }
      const personId = personOf.get(r.id);
      const name = personId ? nameOf.get(personId) : undefined;
      if (personId && name) who.set(personId, name);
    }
    return { ...project, itemNames, itemText: texts.join(" "), people: [...who].map(([id, name]) => ({ id, name })) };
  });
}
