"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ActionBar } from "@/components/ActionBar";
import { Button, ButtonLink } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { ErrorText, Field, FieldGroup, TextArea, TextInput } from "@/components/Field";
import type { ListValue } from "@/core/attributes/types";
import { createClient } from "@/lib/supabase/client";
import {
  addPerson,
  deletePerson,
  updatePerson,
  validatePersonForm,
  type PersonForm,
  type PersonFormErrors,
} from "./people";

/**
 * Adding a person, or changing or deleting one (MEAS-1). With no `personId`,
 * it adds. Deleting asks first, since it also deletes their measurements
 * (DATA-2).
 */
export function PersonEditor({
  personId,
  initial,
  relationships,
  otherNames,
}: {
  personId?: string;
  initial: PersonForm;
  relationships: ListValue[];
  /** The account's other people's names, which this one can't repeat. */
  otherNames: string[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<PersonForm>(initial);
  const [errors, setErrors] = useState<PersonFormErrors>({});
  const [busy, setBusy] = useState<"saving" | "deleting" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The confirmation opens under the form; bring it into view.
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirmDelete) confirmRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [confirmDelete]);

  const set = <K extends keyof PersonForm>(key: K, value: PersonForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function onSave(event: FormEvent) {
    event.preventDefault();
    const result = validatePersonForm(form, otherNames);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setBusy("saving");
    try {
      // Then to their page, where measurements are recorded.
      const id = personId ?? (await addPerson(createClient(), result.person));
      if (personId) await updatePerson(createClient(), personId, result.person);
      router.replace(`/people/${id}`);
      router.refresh();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "The person wasn't saved." });
      setBusy(null);
    }
  }

  async function onDelete() {
    if (!personId) return;
    setBusy("deleting");
    try {
      await deletePerson(createClient(), personId);
      router.replace("/people");
      router.refresh();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "The person wasn't deleted." });
      setBusy(null);
      setConfirmDelete(false);
    }
  }

  return (
    <form onSubmit={onSave} className="flex flex-1 flex-col gap-5" noValidate>
      <Field label="Name" htmlFor="name" error={errors.name}>
        <TextInput
          id="name"
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
        />
      </Field>

      <FieldGroup label="Relationship" labelNote="· optional">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Relationship">
          {relationships.map((r) => (
            <Chip
              key={r.id}
              kind="radio"
              selected={form.relationship === r.value}
              // Tap again to clear.
              onClick={() => set("relationship", form.relationship === r.value ? "" : r.value)}
            >
              {r.label}
            </Chip>
          ))}
        </div>
      </FieldGroup>

      <Field label="Notes" htmlFor="notes" labelNote="· optional">
        <TextArea
          id="notes"
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
          placeholder="Such as fit preferences, or sizes they usually wear"
        />
      </Field>

      <ErrorText>{errors.form}</ErrorText>

      {personId && (
        <div className="border-t border-line-soft pt-4">
          {confirmDelete ? (
            <div ref={confirmRef} className="flex flex-col gap-3">
              <p className="text-small">
                Delete {initial.name} and all their measurements for good? This can&rsquo;t be undone.
              </p>
              <Button variant="danger" fullWidth onClick={onDelete} disabled={busy !== null}>
                {busy === "deleting" ? "Deleting…" : "Delete for good"}
              </Button>
              <Button variant="secondary" fullWidth onClick={() => setConfirmDelete(false)} disabled={busy !== null}>
                Keep them
              </Button>
            </div>
          ) : (
            <Button variant="quietDanger" fullWidth onClick={() => setConfirmDelete(true)}>
              Delete this person
            </Button>
          )}
        </div>
      )}

      {/* Save stays in thumb reach while the form scrolls (MOB-3). */}
      {/* While the delete question is open, it's the only choice on screen. */}
      {!confirmDelete && (
        <ActionBar>
          <ButtonLink href={personId ? `/people/${personId}` : "/people"} variant="secondary" size="large">
            Cancel
          </ButtonLink>
          <Button type="submit" size="large" className="flex-1" disabled={busy !== null}>
            {busy === "saving" ? "Saving…" : personId ? "Save" : "Add person"}
          </Button>
        </ActionBar>
      )}
    </form>
  );
}
