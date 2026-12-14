import type { SupabaseClient } from "@supabase/supabase-js";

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
  updatedAt: string;
};

/** A project in the list, with how many items it has. */
export type ProjectSummary = Project & { itemCount: number };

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

type ProjectRow = { id: string; name: string; status: ProjectStatus; notes: string | null; updated_at: string };
const projectColumns = "id, name, status, notes, updated_at";
const toProject = (r: ProjectRow): Project => ({ id: r.id, name: r.name, status: r.status, notes: r.notes, updatedAt: r.updated_at });

/** The account's projects, most recently changed first, with their item counts. */
export async function listProjects(supabase: SupabaseClient): Promise<ProjectSummary[]> {
  const { data, error } = await supabase
    .from("projects")
    .select(`${projectColumns}, project_items(count)`)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Could not load projects: ${error.message}`);
  return ((data ?? []) as (ProjectRow & { project_items: { count: number }[] })[]).map((r) => ({
    ...toProject(r),
    itemCount: r.project_items?.[0]?.count ?? 0,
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
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) throw new Error(`The project wasn't deleted: ${error.message}`);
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
  const { error } = await supabase.from("project_items").delete().eq("id", id);
  if (error) throw new Error(`The item wasn't removed from the project: ${error.message}`);
}
