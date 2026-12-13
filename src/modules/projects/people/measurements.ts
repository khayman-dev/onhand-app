import type { SupabaseClient } from "@supabase/supabase-js";
import { parseMeasurement } from "@/core/units/parse";

/**
 * A person's dated body measurements (MEAS-2, MEAS-3). Recording adds new
 * rows, so earlier ones stay as history, and the newest of each type is the
 * current one. Private to the account (DATA-4) and never sent to an AI
 * provider (DATA-3): only these functions read the tables.
 */

/** The units a body measurement can be in. */
export const bodyUnits = ["in", "cm", "mm", "m"] as const;
export type BodyUnit = (typeof bodyUnits)[number];

/** The list of measurement types in list_values. */
export const measurementTypeListKey = "measurement_type";

/** A person's current measurement of one type. */
export type CurrentMeasurement = {
  /** The record's id, to change or delete it. */
  id: string;
  measurementType: string;
  amount: number;
  unit: string;
  /** As typed, such as "35 1/2 in". What the app shows (UNIT-1). */
  originalText: string;
  /** The day it was measured, as YYYY-MM-DD. */
  measuredOn: string;
};

/** A new record, ready to save. */
export type NewMeasurement = {
  measurement_type: string;
  amount: number;
  unit: BodyUnit;
  original_text: string;
  measured_on: string;
};

/** Today in the phone's own time zone, as YYYY-MM-DD. */
export function today(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text);
}

/**
 * Reads the measurement form: one date for the whole set, and any of the
 * types filled in. An amount without a unit, such as "35 1/2", takes the
 * unit chosen on the form. Blank types are left out. The text is kept as
 * typed, with the unit added when it was left off.
 */
export function readMeasurementForm(
  values: Record<string, string>,
  unit: BodyUnit,
  measuredOn: string,
  todayIs: string = today(),
): { ok: true; records: NewMeasurement[] } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const records: NewMeasurement[] = [];
  if (!isDate(measuredOn)) errors.date = "Enter the date they were measured.";
  else if (measuredOn > todayIs) errors.date = "The date can't be in the future.";

  for (const [type, raw] of Object.entries(values)) {
    const typed = raw.trim();
    if (typed === "") continue;
    const parsed = parseMeasurement(typed, bodyUnits);
    if (!parsed.ok) {
      errors[type] = parsed.error;
      continue;
    }
    if (!parsed.value) continue;
    const found = parsed.value.unit;
    if (found !== null && !(bodyUnits as readonly string[]).includes(found)) {
      errors[type] = "Use in, cm, mm, or m.";
      continue;
    }
    if (parsed.value.amount <= 0) {
      errors[type] = "Enter an amount above 0.";
      continue;
    }
    records.push({
      measurement_type: type,
      amount: parsed.value.amount,
      unit: (found ?? unit) as BodyUnit,
      original_text: found ? typed : `${typed} ${unit}`,
      measured_on: measuredOn,
    });
  }

  if (records.length === 0 && Object.keys(errors).length === 0) errors.form = "Fill in at least one measurement.";
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, records };
}

/**
 * A new measurement's name as typed, with any value typed after it split
 * off: "Crotch length back 20.5" → name "Crotch length back", value "20.5".
 */
export function splitNameAndValue(typed: string): { name: string; value: string } {
  const text = typed.trim().replace(/\s+/g, " ");
  const match = /^(.*?[^\d\s])\s+(\d[\d\s.,/½¼¾⅛⅜⅝⅞-]*(?:\s*(?:in|inch|inches|cm|mm|m|"|”))?)$/i.exec(text);
  if (!match) return { name: text, value: "" };
  return { name: match[1].trim(), value: match[2].trim() };
}

/** The unit most of a person's current measurements are in, for the form to start with. */
export function usualUnit(current: CurrentMeasurement[]): BodyUnit {
  const cm = current.filter((m) => m.unit === "cm" || m.unit === "mm").length;
  return cm > current.length / 2 ? "cm" : "in";
}

/** A person's current measurements: the newest of each type (MEAS-3). */
export async function listCurrentMeasurements(supabase: SupabaseClient, personId: string): Promise<CurrentMeasurement[]> {
  const { data, error } = await supabase
    .from("current_measurements")
    .select("id, measurement_type, amount, unit, original_text, measured_on")
    .eq("person_id", personId);
  if (error) throw new Error(`Could not load measurements: ${error.message}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    measurementType: row.measurement_type,
    amount: Number(row.amount),
    unit: row.unit,
    originalText: row.original_text,
    measuredOn: row.measured_on,
  }));
}

/** Saves a set of measurements for a person, each as a new record. */
export async function addMeasurements(supabase: SupabaseClient, personId: string, records: NewMeasurement[]): Promise<void> {
  if (records.length === 0) return;
  const { error } = await supabase.from("measurement_records").insert(records.map((r) => ({ ...r, person_id: personId })));
  if (error) throw new Error(`The measurements weren't saved: ${error.message}`);
}

/** One of a person's measurement records, or null if there's none with that id. */
export async function getMeasurement(
  supabase: SupabaseClient,
  personId: string,
  id: string,
): Promise<CurrentMeasurement | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase
    .from("measurement_records")
    .select("id, measurement_type, amount, unit, original_text, measured_on")
    .eq("person_id", personId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the measurement: ${error.message}`);
  if (!data) return null;
  return {
    id: data.id,
    measurementType: data.measurement_type,
    amount: Number(data.amount),
    unit: data.unit,
    originalText: data.original_text,
    measuredOn: data.measured_on,
  };
}

/** Corrects a record's value or date. A correction changes the record; it doesn't add one. */
export async function updateMeasurement(
  supabase: SupabaseClient,
  id: string,
  record: Pick<NewMeasurement, "amount" | "unit" | "original_text" | "measured_on">,
): Promise<void> {
  const { error } = await supabase.from("measurement_records").update(record).eq("id", id);
  if (error) throw new Error(`The changes weren't saved: ${error.message}`);
}

/** Deletes one record. The one before it, if any, becomes current. */
export async function deleteMeasurement(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("measurement_records").delete().eq("id", id);
  if (error) throw new Error(`The measurement wasn't deleted: ${error.message}`);
}

/** "2026-02-12" → "Feb 12, 2026". */
export function shownDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
