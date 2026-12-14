"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ActionBar } from "@/components/ActionBar";
import { Button, ButtonLink } from "@/components/Button";
import { ErrorText, Field, TextInput } from "@/components/Field";
import type { ListValue } from "@/core/attributes/types";
import { renameOwnListValue } from "@/core/attributes/ownValues";
import { createClient } from "@/lib/supabase/client";
import {
  deleteMeasurement,
  readMeasurementForm,
  today,
  updateMeasurement,
  type BodyUnit,
  type CurrentMeasurement,
} from "./measurements";

/**
 * Correcting one measurement: its value or date, or deleting it (DATA-2).
 * A correction changes the record rather than adding one, since it fixes a
 * mistake. A type the user added can be renamed here too.
 */
export function MeasurementEditor({
  personId,
  record,
  type,
  types,
}: {
  personId: string;
  record: CurrentMeasurement;
  /** The record's type, or null if it's no longer in the list. */
  type: ListValue | null;
  types: ListValue[];
}) {
  const router = useRouter();
  const [value, setValue] = useState(record.originalText);
  const [date, setDate] = useState(record.measuredOn);
  const [name, setName] = useState(type?.label ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"saving" | "deleting" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirmDelete) confirmRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [confirmDelete]);

  const own = type?.isOwn ?? false;
  const back = `/people/${personId}`;

  async function onSave(event: FormEvent) {
    event.preventDefault();
    const read = readMeasurementForm({ [record.measurementType]: value }, record.unit as BodyUnit, date, today());
    if (!read.ok) {
      setErrors({ value: read.errors[record.measurementType] ?? read.errors.form ?? "", date: read.errors.date ?? "" });
      return;
    }
    setErrors({});
    setBusy("saving");
    try {
      const supabase = createClient();
      if (own && type && name.trim() !== type.label) await renameOwnListValue(supabase, type.id, name, types);
      const r = read.records[0];
      if (r.original_text !== record.originalText || r.measured_on !== record.measuredOn) {
        await updateMeasurement(supabase, record.id, r);
      }
      router.replace(back);
      router.refresh();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "The changes weren't saved." });
      setBusy(null);
    }
  }

  async function onDelete() {
    setBusy("deleting");
    try {
      await deleteMeasurement(createClient(), record.id);
      router.replace(back);
      router.refresh();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "The measurement wasn't deleted." });
      setBusy(null);
      setConfirmDelete(false);
    }
  }

  return (
    <form onSubmit={onSave} className="flex flex-1 flex-col gap-5" noValidate>
      {own ? (
        <Field label="Name" htmlFor="name" hint="A measurement you added. Renaming it renames it for everyone you've measured.">
          <TextInput id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </Field>
      ) : (
        <div>
          <h2 className="text-body font-medium">{type?.label ?? record.measurementType}</h2>
          {type?.description && <p className="mt-1 text-small text-muted">{type.description}</p>}
        </div>
      )}

      <Field label="Value" htmlFor="value" error={errors.value || null} hint="With its unit, such as 35 1/2 in or 90 cm.">
        <TextInput id="value" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} />
      </Field>

      <Field label="Date measured" htmlFor="measured-on" error={errors.date || null}>
        <TextInput id="measured-on" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
      </Field>

      <ErrorText>{errors.form}</ErrorText>

      <div className="border-t border-line-soft pt-4">
        {confirmDelete ? (
          <div ref={confirmRef} className="flex flex-col gap-3">
            <p className="text-small">
              Delete this measurement for good? If there&rsquo;s an earlier one of the same kind, it becomes current.
            </p>
            <Button variant="danger" fullWidth onClick={onDelete} disabled={busy !== null}>
              {busy === "deleting" ? "Deleting…" : "Delete for good"}
            </Button>
            <Button variant="secondary" fullWidth onClick={() => setConfirmDelete(false)} disabled={busy !== null}>
              Keep it
            </Button>
          </div>
        ) : (
          <Button variant="quietDanger" fullWidth onClick={() => setConfirmDelete(true)}>
            Delete this measurement
          </Button>
        )}
      </div>

      {/* While the delete question is open, it's the only choice on screen. */}
      {!confirmDelete && (
        <ActionBar>
          <ButtonLink href={back} variant="secondary" size="large">
            Cancel
          </ButtonLink>
          <Button type="submit" size="large" className="flex-1" disabled={busy !== null}>
            {busy === "saving" ? "Saving…" : "Save"}
          </Button>
        </ActionBar>
      )}
    </form>
  );
}
