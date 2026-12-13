import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The people you sew for, yourself included (MEAS-1). Part of the Projects
 * and Matching add-on. People are private to the account (DATA-4) and never
 * sent to an AI provider (DATA-3): only these functions read the table.
 */

export type Person = {
  id: string;
  name: string;
  /** A value from the relationship list, such as "self" or "child". */
  relationship: string | null;
  notes: string | null;
};

/** The person form, as typed. */
export type PersonForm = { name: string; relationship: string; notes: string };

export type PersonFormErrors = { name?: string; form?: string };

/** The relationship list's key in list_values. */
export const relationshipListKey = "relationship";

export const emptyPersonForm: PersonForm = { name: "", relationship: "", notes: "" };

export function personForm(person: Person): PersonForm {
  return { name: person.name, relationship: person.relationship ?? "", notes: person.notes ?? "" };
}

/** Checks the form. A name is needed; relationship and notes are optional. */
export function validatePersonForm(
  form: PersonForm,
): { ok: true; person: Omit<Person, "id"> } | { ok: false; errors: PersonFormErrors } {
  const name = form.name.trim();
  if (name === "") return { ok: false, errors: { name: "Enter a name." } };
  const relationship = form.relationship.trim();
  const notes = form.notes.trim();
  return { ok: true, person: { name, relationship: relationship || null, notes: notes || null } };
}

const columns = "id, name, relationship, notes";

/** The account's people, by name. */
export async function listPeople(supabase: SupabaseClient): Promise<Person[]> {
  const { data, error } = await supabase.from("people").select(columns).order("name");
  if (error) throw new Error(`Could not load people: ${error.message}`);
  return (data ?? []) as Person[];
}

/** One person, or null if there's none with that id in the account. */
export async function getPerson(supabase: SupabaseClient, id: string): Promise<Person | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase.from("people").select(columns).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load the person: ${error.message}`);
  return (data as Person | null) ?? null;
}

export async function addPerson(supabase: SupabaseClient, person: Omit<Person, "id">): Promise<string> {
  const { data, error } = await supabase.from("people").insert(person).select("id").single();
  if (error) throw new Error(`The person wasn't added: ${error.message}`);
  return (data as { id: string }).id;
}

export async function updatePerson(supabase: SupabaseClient, id: string, person: Omit<Person, "id">): Promise<void> {
  const { error } = await supabase.from("people").update(person).eq("id", id);
  if (error) throw new Error(`The changes weren't saved: ${error.message}`);
}

/** Deletes a person and, with them, their measurements. */
export async function deletePerson(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("people").delete().eq("id", id);
  if (error) throw new Error(`The person wasn't deleted: ${error.message}`);
}
