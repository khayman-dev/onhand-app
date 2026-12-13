"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ActionBar } from "@/components/ActionBar";
import { Button, ButtonLink } from "@/components/Button";
import { ErrorText, Field, TextInput } from "@/components/Field";
import { Segmented } from "@/components/Segmented";
import type { ListValue } from "@/core/attributes/types";
import { addOwnListValue } from "@/core/attributes/ownValues";
import { createClient } from "@/lib/supabase/client";
import {
  addMeasurements,
  measurementTypeListKey,
  readMeasurementForm,
  shownDate,
  splitNameAndValue,
  today,
  type BodyUnit,
  type CurrentMeasurement,
} from "./measurements";

/**
 * Recording a set of measurements taken on one day (MEAS-2, MEAS-3). Every
 * type is listed, most common first, with how to take it and the current
 * value. Only the ones filled in are saved, each as a new record, so the
 * earlier ones stay as history.
 */
export function MeasurementForm({
  personId,
  personName,
  types: initialTypes,
  current,
  initialUnit,
}: {
  personId: string;
  personName: string;
  types: ListValue[];
  current: CurrentMeasurement[];
  initialUnit: BodyUnit;
}) {
  const router = useRouter();
  const [types, setTypes] = useState(initialTypes);
  const [values, setValues] = useState<Record<string, string>>({});
  const [unit, setUnit] = useState<BodyUnit>(initialUnit);
  const [date, setDate] = useState(today());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [newType, setNewType] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  // The type just added, whose value box gets the cursor.
  const [justAdded, setJustAdded] = useState<string | null>(null);
  useEffect(() => {
    if (!justAdded) return;
    const box = document.getElementById(`m-${justAdded}`);
    box?.scrollIntoView({ block: "center", behavior: "smooth" });
    box?.focus();
  }, [justAdded]);

  const currentOf = (type: string) => current.find((m) => m.measurementType === type);

  async function addType() {
    setAdding(true);
    setAddError(null);
    try {
      // A value typed after the name goes in the new type's box, not its name.
      const { name, value } = splitNameAndValue(newType);
      const added = await addOwnListValue(createClient(), measurementTypeListKey, name, null, types);
      setTypes((list) => (list.some((t) => t.id === added.id) ? list : [...list, added]));
      if (value) setValues((v) => ({ ...v, [added.value]: value }));
      setNewType("");
      setJustAdded(added.value);
    } catch (error) {
      setAddError(error instanceof Error ? error.message : "The measurement wasn't added.");
    }
    setAdding(false);
  }

  async function onSave(event: FormEvent) {
    event.preventDefault();
    const result = readMeasurementForm(values, unit, date);
    if (!result.ok) {
      setErrors({ ...result.errors, form: result.errors.form ?? "Check the measurements marked above." });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await addMeasurements(createClient(), personId, result.records);
      router.replace(`/people/${personId}`);
      router.refresh();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "The measurements weren't saved." });
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSave} className="flex flex-1 flex-col gap-5" noValidate>
      <p className="text-small text-muted">
        Fill in the ones you took. Each is added to {personName}&rsquo;s history, and the newest of each becomes current.
      </p>

      <Field label="Date measured" htmlFor="measured-on" error={errors.date}>
        <TextInput id="measured-on" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
      </Field>

      <div className="flex flex-col gap-1.5">
        <p className="text-label text-muted">Unit, when you leave it off</p>
        <Segmented
          label="Unit"
          options={[
            { value: "in", label: "Inches" },
            { value: "cm", label: "Centimeters" },
          ]}
          value={unit === "cm" || unit === "mm" || unit === "m" ? "cm" : "in"}
          onChange={setUnit}
        />
        <p className="text-small text-muted">
          Type a number, such as {unit === "cm" ? "90 or 90.5" : "35 1/2 or 35.5"}. Add a unit to use a different one.
        </p>
      </div>

      <ul className="flex flex-col gap-4">
        {types.map((t) => {
          const now = currentOf(t.value);
          const id = `m-${t.value}`;
          return (
            <li key={t.id}>
              <Field
                label={t.label}
                htmlFor={id}
                hint={
                  <>
                    {t.description}
                    {now && (
                      <span className="block text-muted">
                        Now {now.originalText}, from {shownDate(now.measuredOn)}
                      </span>
                    )}
                  </>
                }
                error={errors[t.value]}
              >
                <TextInput
                  id={id}
                  inputMode="decimal"
                  autoComplete="off"
                  value={values[t.value] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [t.value]: e.target.value }))}
                  aria-invalid={errors[t.value] ? true : undefined}
                />
              </Field>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col gap-2 border-t border-line-soft pt-4">
        <Field
          label="Add your own measurement"
          htmlFor="new-type"
          hint="Type its name, then Add. It's added to the list above, where you fill in its value."
          error={addError}
        >
          <div className="flex gap-2">
            <TextInput id="new-type" value={newType} onChange={(e) => setNewType(e.target.value)} placeholder="Name, such as Back crotch length" aria-label="New measurement name" />
            <Button variant="secondary" onClick={addType} disabled={adding || newType.trim() === ""}>
              {adding ? "Adding…" : "Add"}
            </Button>
          </div>
        </Field>
      </div>

      <ErrorText>{errors.form}</ErrorText>

      <ActionBar>
        <ButtonLink href={`/people/${personId}`} variant="secondary" size="large">
          Cancel
        </ButtonLink>
        <Button type="submit" size="large" className="flex-1" disabled={saving}>
          {saving ? "Saving…" : "Save measurements"}
        </Button>
      </ActionBar>
    </form>
  );
}
