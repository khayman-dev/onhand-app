import type { SupabaseClient } from "@supabase/supabase-js";
import { units, type UnitCode } from "@/core/units/units";
import type { PersonMeasurement } from "@/modules/projects/rules/size";

/**
 * A pattern in a project: the person it's for, a copy of their measurements
 * kept with the project, and the sizes and views chosen (PROJ-12 to
 * PROJ-15). Keyed by the pattern's row in project_items.
 */

/** Sizes chosen in one group: for some garments on a wardrobe pattern, in a size range, or for the whole pattern. */
export type SavedSizes = { garments: string[] | null; range: string | null; sizes: string[] };

/** One measurement in the project's copy (PROJ-14). */
export type SnapshotMeasurement = {
  measurementType: string;
  amount: number;
  amountMin: number | null;
  unit: string;
  originalText: string;
  /** The day it was measured, as YYYY-MM-DD, or null when not known. */
  measuredOn: string | null;
  /** When it was changed for this project alone (PROJ-15). */
  editedAt: string | null;
};

export type ProjectPattern = {
  id: string;
  personId: string | null;
  snapshotTakenAt: string | null;
  /** Empty until the user chooses sizes; until then, the suggested ones are used. */
  sizes: SavedSizes[];
  /** View labels. Empty means every view. */
  views: string[];
  snapshot: SnapshotMeasurement[];
};

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Reads saved sizes, leaving out anything that isn't in the expected shape. */
export function readSavedSizes(json: unknown): SavedSizes[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((g): SavedSizes[] => {
    if (!g || typeof g !== "object") return [];
    const o = g as Record<string, unknown>;
    return [
      {
        garments: Array.isArray(o.garments) ? strings(o.garments) : null,
        range: typeof o.range === "string" && o.range !== "" ? o.range : null,
        sizes: strings(o.sizes),
      },
    ];
  });
}

/** Whether a saved group is for these garments and range. Garment order doesn't matter. */
export function sameGroup(a: { garments: string[] | null; range: string | null }, b: { garments: string[] | null; range: string | null }): boolean {
  const key = (g: string[] | null) => (g ? [...g].sort().join("|") : null);
  return (a.range ?? null) === (b.range ?? null) && key(a.garments) === key(b.garments);
}

/** The snapshot in the shape the size module takes. */
export function snapshotForSizes(snapshot: SnapshotMeasurement[]): PersonMeasurement[] {
  return snapshot.map((m) => ({
    measurementType: m.measurementType,
    amount: m.amount,
    unit: Object.hasOwn(units, m.unit) ? (m.unit as UnitCode) : null,
    originalText: m.originalText,
  }));
}

type PatternRow = {
  id: string;
  person_id: string | null;
  snapshot_taken_at: string | null;
  sizes: unknown;
  views: string[] | null;
  project_measurements: {
    measurement_type: string;
    amount: number | string;
    amount_min: number | string | null;
    unit: string;
    original_text: string;
    measured_on: string | null;
    edited_at: string | null;
  }[];
};

/** A pattern's choices in a project, or null when nothing has been chosen yet. */
export async function getProjectPattern(supabase: SupabaseClient, projectItemId: string): Promise<ProjectPattern | null> {
  const { data, error } = await supabase
    .from("project_patterns")
    .select(
      "id, person_id, snapshot_taken_at, sizes, views, project_measurements(measurement_type, amount, amount_min, unit, original_text, measured_on, edited_at)",
    )
    .eq("project_item_id", projectItemId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the pattern's choices: ${error.message}`);
  if (!data) return null;
  const row = data as PatternRow;
  return {
    id: row.id,
    personId: row.person_id,
    snapshotTakenAt: row.snapshot_taken_at,
    sizes: readSavedSizes(row.sizes),
    views: row.views ?? [],
    snapshot: (row.project_measurements ?? []).map((m) => ({
      measurementType: m.measurement_type,
      amount: Number(m.amount),
      amountMin: m.amount_min === null ? null : Number(m.amount_min),
      unit: m.unit,
      originalText: m.original_text,
      measuredOn: m.measured_on,
      editedAt: m.edited_at,
    })),
  };
}

/** The choices for patterns in a project, by project item id, for its page. */
export async function listProjectPatterns(
  supabase: SupabaseClient,
  projectItemIds: string[],
): Promise<Map<string, { personId: string | null; sizes: SavedSizes[] }>> {
  const found = new Map<string, { personId: string | null; sizes: SavedSizes[] }>();
  if (projectItemIds.length === 0) return found;
  const { data, error } = await supabase.from("project_patterns").select("project_item_id, person_id, sizes").in("project_item_id", projectItemIds);
  if (error) throw new Error(`Could not load the patterns' choices: ${error.message}`);
  for (const r of data ?? []) found.set(r.project_item_id, { personId: r.person_id, sizes: readSavedSizes(r.sizes) });
  return found;
}

/** Saves some of a pattern's choices, adding its row the first time. */
async function saveChoices(
  supabase: SupabaseClient,
  projectItemId: string,
  choices: { person_id?: string | null; snapshot_taken_at?: string | null; sizes?: SavedSizes[]; views?: string[] },
): Promise<string> {
  const { data, error } = await supabase
    .from("project_patterns")
    .upsert({ project_item_id: projectItemId, ...choices }, { onConflict: "project_item_id" })
    .select("id")
    .single();
  if (error) throw new Error(`The choices weren't saved: ${error.message}`);
  return data.id as string;
}

/**
 * Chooses who the pattern is for, and copies their current measurements,
 * with their dates, into the project (PROJ-13, PROJ-14). Sizes chosen for
 * someone else are cleared, so the new person's suggestions show. With no
 * person, the copy is cleared too.
 */
export async function choosePerson(supabase: SupabaseClient, projectItemId: string, personId: string | null): Promise<void> {
  const id = await saveChoices(supabase, projectItemId, {
    person_id: personId,
    snapshot_taken_at: personId ? new Date().toISOString() : null,
    sizes: [],
  });
  await copySnapshot(supabase, id, personId);
}

/**
 * Replaces the project's copy with the person's current measurements: on
 * choosing them, or when the user asks to update it (PROJ-15).
 */
export async function copySnapshot(supabase: SupabaseClient, projectPatternId: string, personId: string | null): Promise<void> {
  const { error: clearError } = await supabase.from("project_measurements").delete().eq("project_pattern_id", projectPatternId);
  if (clearError) throw new Error(`The measurements weren't copied: ${clearError.message}`);
  if (!personId) return;
  const { data, error } = await supabase
    .from("current_measurements")
    .select("measurement_type, amount, amount_min, unit, original_text, measured_on")
    .eq("person_id", personId);
  if (error) throw new Error(`The measurements weren't copied: ${error.message}`);
  if (!data || data.length === 0) return;
  const { error: copyError } = await supabase
    .from("project_measurements")
    .insert(data.map((m) => ({ project_pattern_id: projectPatternId, ...m })));
  if (copyError) throw new Error(`The measurements weren't copied: ${copyError.message}`);
}

/** Saves the sizes chosen (PROJ-12, SIZE-3). */
export async function saveSizes(supabase: SupabaseClient, projectItemId: string, sizes: SavedSizes[]): Promise<void> {
  await saveChoices(supabase, projectItemId, { sizes });
}

/** Saves the views chosen. None means every view. */
export async function saveViews(supabase: SupabaseClient, projectItemId: string, views: string[]): Promise<void> {
  await saveChoices(supabase, projectItemId, { views });
}

/** A measurement whose copy in the project differs from the person's latest (PROJ-15). */
export type SnapshotChange = {
  measurementType: string;
  /** As copied, or null when it wasn't in the copy. */
  copied: string | null;
  /** The person's latest, or null when they no longer have one. */
  latest: string | null;
  latestOn: string | null;
  /** Whether the copy was changed for this project alone, so updating would replace that change. */
  edited: boolean;
};

/**
 * What would change if the copy were updated from the person's latest
 * measurements: values or dates that differ, new measurements, and ones
 * the person no longer has.
 */
export function snapshotChanges(
  snapshot: SnapshotMeasurement[],
  latest: { measurementType: string; originalText: string; measuredOn: string | null }[],
): SnapshotChange[] {
  const types = [...new Set([...snapshot.map((m) => m.measurementType), ...latest.map((m) => m.measurementType)])];
  return types.flatMap((type): SnapshotChange[] => {
    const copy = snapshot.find((m) => m.measurementType === type);
    const now = latest.find((m) => m.measurementType === type);
    const same = copy && now && !copy.editedAt && copy.originalText === now.originalText && copy.measuredOn === now.measuredOn;
    if (same) return [];
    return [
      {
        measurementType: type,
        copied: copy?.originalText ?? null,
        latest: now?.originalText ?? null,
        latestOn: now?.measuredOn ?? null,
        edited: Boolean(copy?.editedAt),
      },
    ];
  });
}

/** Replaces the project's copy with the person's latest measurements (PROJ-15). Changes made for the project are replaced too. */
export async function updateSnapshot(supabase: SupabaseClient, projectItemId: string, personId: string): Promise<void> {
  const id = await saveChoices(supabase, projectItemId, { snapshot_taken_at: new Date().toISOString() });
  await copySnapshot(supabase, id, personId);
}

/**
 * Changes one measurement in the project's copy, for this project alone
 * (PROJ-15). The person's own records stay as they are. The text is kept
 * as typed (UNIT-1).
 */
export async function editSnapshotMeasurement(
  supabase: SupabaseClient,
  projectPatternId: string,
  measurementType: string,
  value: { amount: number; unit: string; original_text: string },
): Promise<void> {
  const { error } = await supabase
    .from("project_measurements")
    .update({ ...value, amount_min: null, edited_at: new Date().toISOString() })
    .eq("project_pattern_id", projectPatternId)
    .eq("measurement_type", measurementType);
  if (error) throw new Error(`The measurement wasn't saved: ${error.message}`);
}
