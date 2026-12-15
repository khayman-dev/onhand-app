import type { SupabaseClient } from "@supabase/supabase-js";
import { signedUrls } from "@/core/items/browse";
import { projectPhotoFiles, removePhotoFiles } from "./photos";
import { activeStatuses, type ItemStatusUpdate } from "./statusChange";

/**
 * Projects and what's in them (PROJ-1 to PROJ-4). Part of the Projects and
 * Matching add-on. Projects are private to the account (DATA-4).
 */

/** Project statuses in their order (PROJ-2). */
export const projectStatuses = [
  { value: "draft", label: "Draft" },
  { value: "in_progress", label: "In progress" },
  { value: "on_hold", label: "On hold" },
  { value: "completed", label: "Completed" },
  { value: "abandoned", label: "Abandoned" },
] as const;

export type ProjectStatus = (typeof projectStatuses)[number]["value"];

export function statusLabel(status: string): string {
  return projectStatuses.find((s) => s.value === status)?.label ?? status;
}

export type Project = {
  id: string;
  name: string;
  status: ProjectStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

/** A project in the list, with how many items it has and its first photo. */
export type ProjectSummary = Project & { itemCount: number; thumbnailUrl: string | null };

/** The project form, as typed. */
export type ProjectForm = { name: string; status: ProjectStatus; notes: string };

export type ProjectFormErrors = { name?: string; form?: string };

export const emptyProjectForm: ProjectForm = { name: "", status: "draft", notes: "" };

export function projectForm(project: Project): ProjectForm {
  return { name: project.name, status: project.status, notes: project.notes ?? "" };
}

/** Checks the form. A name is needed; notes are optional. */
export function validateProjectForm(
  form: ProjectForm,
): { ok: true; project: { name: string; status: ProjectStatus; notes: string | null } } | { ok: false; errors: ProjectFormErrors } {
  const name = form.name.trim().replace(/\s+/g, " ");
  if (name === "") return { ok: false, errors: { name: "Enter a name, such as Summer dress." } };
  if (!projectStatuses.some((s) => s.value === form.status)) return { ok: false, errors: { form: "Choose a status." } };
  const notes = form.notes.trim();
  return { ok: true, project: { name, status: form.status, notes: notes || null } };
}

type ProjectRow = { id: string; name: string; status: ProjectStatus; notes: string | null; created_at: string; updated_at: string };
const projectColumns = "id, name, status, notes, created_at, updated_at";
const toProject = (r: ProjectRow): Project => ({ id: r.id, name: r.name, status: r.status, notes: r.notes, createdAt: r.created_at, updatedAt: r.updated_at });

/** The account's projects, most recently changed first, with their item counts. */
export async function listProjects(supabase: SupabaseClient): Promise<ProjectSummary[]> {
  const { data, error } = await supabase
    .from("projects")
    .select(`${projectColumns}, project_items(count), project_photos(thumbnail_path, position)`)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Could not load projects: ${error.message}`);
  const rows = (data ?? []) as (ProjectRow & { project_items: { count: number }[]; project_photos: { thumbnail_path: string; position: number }[] })[];
  // The first photo of each, as its picture in the list.
  const first = (r: (typeof rows)[number]) => [...(r.project_photos ?? [])].sort((a, b) => a.position - b.position)[0]?.thumbnail_path ?? null;
  const urls = await signedUrls(supabase, rows.flatMap((r) => first(r) ?? []));
  return rows.map((r) => ({
    ...toProject(r),
    itemCount: r.project_items?.[0]?.count ?? 0,
    thumbnailUrl: urls.get(first(r) ?? "") ?? null,
  }));
}

const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/** The projects a stash item is in, most recently changed first. */
export async function listProjectsForItem(supabase: SupabaseClient, itemId: string): Promise<Project[]> {
  if (!isId(itemId)) return [];
  const { data, error } = await supabase
    .from("projects")
    .select(`${projectColumns}, project_items!inner(item_id)`)
    .eq("project_items.item_id", itemId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Could not load the item's projects: ${error.message}`);
  return ((data ?? []) as ProjectRow[]).map(toProject);
}

/** One project, or null if there's none with that id in the account. */
export async function getProject(supabase: SupabaseClient, id: string): Promise<Project | null> {
  if (!isId(id)) return null;
  const { data, error } = await supabase.from("projects").select(projectColumns).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load the project: ${error.message}`);
  return data ? toProject(data as ProjectRow) : null;
}

export async function addProject(supabase: SupabaseClient, project: { name: string; status: ProjectStatus; notes: string | null }): Promise<string> {
  const { data, error } = await supabase.from("projects").insert(project).select("id").single();
  if (error) throw new Error(`The project wasn't added: ${error.message}`);
  return (data as { id: string }).id;
}

export async function updateProject(
  supabase: SupabaseClient,
  id: string,
  project: { name: string; status: ProjectStatus; notes: string | null },
): Promise<void> {
  const { error } = await supabase.from("projects").update(project).eq("id", id);
  if (error) throw new Error(`The changes weren't saved: ${error.message}`);
}

/** Deletes a project and what's listed in it. The stash items themselves stay. */
export async function deleteProject(supabase: SupabaseClient, id: string): Promise<void> {
  const { data, error: readError } = await supabase.from("project_items").select("item_id").eq("project_id", id).not("item_id", "is", null);
  if (readError) throw new Error(`The project wasn't deleted: ${readError.message}`);
  const files = await projectPhotoFiles(supabase, id);
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw new Error(`The project wasn't deleted: ${error.message}`);
  // Its photo rows went with it; now their files.
  await removePhotoFiles(supabase, files);
  // Items set aside for it go back to available, unless another project has them.
  await releaseItems(supabase, (data ?? []).map((r) => r.item_id as string));
}

/** Something in a project: a stash item, or a planned one not in the stash yet (PROJ-3, PROJ-4). */
export type ProjectItem =
  | { id: string; kind: "stash"; itemId: string }
  | { id: string; kind: "planned"; name: string; itemTypeId: string | null };

type ItemRow = { id: string; item_id: string | null; planned_name: string | null; planned_item_type_id: string | null };

/** What's in a project, in the order added. */
export async function listProjectItems(supabase: SupabaseClient, projectId: string): Promise<ProjectItem[]> {
  const { data, error } = await supabase
    .from("project_items")
    .select("id, item_id, planned_name, planned_item_type_id")
    .eq("project_id", projectId)
    .order("position")
    .order("created_at");
  if (error) throw new Error(`Could not load the project's items: ${error.message}`);
  return ((data ?? []) as ItemRow[]).map((r) =>
    r.item_id
      ? { id: r.id, kind: "stash", itemId: r.item_id }
      : { id: r.id, kind: "planned", name: r.planned_name ?? "", itemTypeId: r.planned_item_type_id },
  );
}

/** Adds stash items to a project, after what's there. Items already in it are left as they are. */
export async function addStashItems(supabase: SupabaseClient, projectId: string, itemIds: string[], after: number): Promise<void> {
  if (itemIds.length === 0) return;
  const { error } = await supabase.from("project_items").upsert(
    itemIds.map((itemId, i) => ({ project_id: projectId, item_id: itemId, position: after + i })),
    { onConflict: "project_id,item_id", ignoreDuplicates: true },
  );
  if (error) throw new Error(`The items weren't added: ${error.message}`);
}

/** Checks a planned item's name: it can't be blank. */
export function plannedName(typed: string): string | null {
  const name = typed.trim().replace(/\s+/g, " ");
  return name === "" ? null : name;
}

/** Adds planned items, not in the stash yet, such as "Lining, 1 yd" (PROJ-4). */
export async function addPlannedItems(
  supabase: SupabaseClient,
  projectId: string,
  items: { name: string; itemTypeId: string | null }[],
  after: number,
): Promise<void> {
  if (items.length === 0) return;
  const { error } = await supabase.from("project_items").insert(
    items.map((item, i) => ({ project_id: projectId, planned_name: item.name, planned_item_type_id: item.itemTypeId, position: after + i })),
  );
  if (error) throw new Error(`The things to buy weren't added: ${error.message}`);
}

/** Takes an item out of a project. A stash item stays in the stash. */
export async function removeProjectItem(supabase: SupabaseClient, id: string): Promise<void> {
  const { data, error } = await supabase.from("project_items").delete().eq("id", id).select("item_id");
  if (error) throw new Error(`The item wasn't removed from the project: ${error.message}`);
  // A stash item set aside for the project goes back to available, unless another project has it.
  await releaseItems(supabase, (data ?? []).flatMap((r) => (r.item_id ? [r.item_id as string] : [])));
}

/**
 * For each item, the other projects in progress or on hold that have it,
 * by name (INV-6).
 */
export async function otherActiveProjects(supabase: SupabaseClient, projectId: string | null, itemIds: string[]): Promise<Map<string, string[]>> {
  const found = new Map<string, string[]>();
  if (itemIds.length === 0) return found;
  let query = supabase
    .from("project_items")
    .select("item_id, projects!inner(id, name, status)")
    .in("item_id", itemIds)
    .in("projects.status", [...activeStatuses]);
  if (projectId) query = query.neq("project_id", projectId);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load the items' other projects: ${error.message}`);
  for (const row of (data ?? []) as unknown as { item_id: string; projects: { name: string } }[]) {
    found.set(row.item_id, [...(found.get(row.item_id) ?? []), row.projects.name]);
  }
  return found;
}

/** Items that are allocated go back to available, unless a project in progress or on hold has them. */
export async function releaseItems(supabase: SupabaseClient, itemIds: string[]): Promise<void> {
  if (itemIds.length === 0) return;
  const { data, error } = await supabase.from("items").select("id").in("id", itemIds).eq("status", "allocated");
  if (error) throw new Error(`Could not check the items' status: ${error.message}`);
  const allocated = (data ?? []).map((r) => r.id as string);
  const kept = await otherActiveProjects(supabase, null, allocated);
  await setItemStatuses(
    supabase,
    allocated.filter((id) => !kept.has(id)).map((itemId) => ({ itemId, status: "available" })),
  );
}

/** Saves new statuses, and amounts left, to stash items (INV-6, PROJ-6 to PROJ-8). */
export async function setItemStatuses(supabase: SupabaseClient, updates: ItemStatusUpdate[]): Promise<void> {
  for (const u of updates) {
    const { error } = await supabase
      .from("items")
      .update({
        status: u.status,
        ...(u.remaining ? { remaining_amount: u.remaining.amount, remaining_unit: u.remaining.unit, remaining_text: u.remaining.text } : {}),
      })
      .eq("id", u.itemId);
    if (error) throw new Error(`The items weren't updated: ${error.message}`);
  }
}

/** Stash items' saved status and amount left, by id. */
export async function itemStock(
  supabase: SupabaseClient,
  itemIds: string[],
): Promise<Map<string, { status: string; remainingText: string | null; itemTypeId: string }>> {
  const found = new Map<string, { status: string; remainingText: string | null; itemTypeId: string }>();
  if (itemIds.length === 0) return found;
  const { data, error } = await supabase.from("items").select("id, status, remaining_text, item_type_id").in("id", itemIds);
  if (error) throw new Error(`Could not load the items: ${error.message}`);
  for (const r of data ?? []) found.set(r.id, { status: r.status, remainingText: r.remaining_text, itemTypeId: r.item_type_id });
  return found;
}
