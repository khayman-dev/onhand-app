"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { ErrorText, TextInput } from "@/components/Field";
import { readMeasurementForm, shownDate, type BodyUnit } from "@/modules/projects/people/measurements";
import { listText } from "@/modules/projects/sizes/explain";
import { createClient } from "@/lib/supabase/client";
import { editSnapshotMeasurement, snapshotChanges, updateSnapshot, type SnapshotMeasurement } from "./patterns";

/**
 * The person's measurements as copied into this project (PROJ-14, PROJ-15).
 * Any of them can be changed for this project alone. When the person's
 * measurements have changed since, it says what changed and offers to
 * update the copy. Sizes are suggested from the copy.
 */
export function ProjectSnapshot({
  projectItemId,
  projectPatternId,
  personId,
  personName,
  takenOn,
  snapshot,
  latest,
  types,
}: {
  projectItemId: string;
  projectPatternId: string;
  personId: string;
  personName: string;
  /** When it was copied, as shown, such as "Dec 14, 2026". */
  takenOn: string | null;
  snapshot: SnapshotMeasurement[];
  /** The person's current measurements. */
  latest: { measurementType: string; originalText: string; measuredOn: string | null }[];
  /** Measurement type values and labels, in the list's order. */
  types: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ type: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const label = (type: string) => types.find((t) => t.value === type)?.label ?? type;
  const rank = (type: string) => {
    const i = types.findIndex((t) => t.value === type);
    return i === -1 ? types.length : i;
  };
  const rows = [...snapshot].sort((a, b) => rank(a.measurementType) - rank(b.measurementType));
  const changes = snapshotChanges(snapshot, latest).sort((a, b) => rank(a.measurementType) - rank(b.measurementType));
  const editedCount = snapshot.filter((m) => m.editedAt).length;

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      setEditing(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That wasn't saved. Try again.");
    }
    setBusy(false);
  }

  function onSave(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const before = snapshot.find((m) => m.measurementType === editing.type);
    const unit = (before?.unit ?? "in") as BodyUnit;
    const result = readMeasurementForm({ [editing.type]: editing.text }, unit, "2000-01-01");
    if (!result.ok) {
      setError(result.errors[editing.type] ?? result.errors.form ?? "Type a number, such as 35 1/2.");
      return;
    }
    const [record] = result.records;
    void run(() =>
      editSnapshotMeasurement(createClient(), projectPatternId, editing.type, {
        amount: record.amount,
        unit: record.unit,
        original_text: record.original_text,
      }),
    );
  }

  const changeText = (c: (typeof changes)[number]) => {
    const name = label(c.measurementType);
    if (c.latest === null) return `${name}: no longer recorded`;
    const when = c.latestOn ? ` (${shownDate(c.latestOn)})` : "";
    return c.copied === null ? `${name}: ${c.latest}${when}, new` : `${name}: ${c.copied} → ${c.latest}${when}`;
  };

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-label text-muted">Measurements for this project</h2>
      <p className="text-small text-muted">
        {snapshot.length === 0
          ? `${personName} had no measurements recorded when chosen.`
          : `Copied from ${personName}${takenOn ? ` on ${takenOn}` : ""}. They stay as they are when ${personName}’s measurements change. Tap one to change it for this project alone.`}
      </p>

      {rows.length > 0 && (
        <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
          {rows.map((m) =>
            editing?.type === m.measurementType ? (
              <li key={m.measurementType} className="px-3 py-2">
                <form onSubmit={onSave} className="flex flex-col gap-2" noValidate>
                  <label htmlFor="snapshot-value" className="text-small">
                    {label(m.measurementType)}, for this project
                  </label>
                  <TextInput
                    id="snapshot-value"
                    value={editing.text}
                    onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                    inputMode="decimal"
                    autoComplete="off"
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <Button type="button" variant="secondary" onClick={() => setEditing(null)} disabled={busy}>
                      Cancel
                    </Button>
                    <Button type="submit" className="flex-1" disabled={busy}>
                      Save for this project
                    </Button>
                  </div>
                </form>
              </li>
            ) : (
              <li key={m.measurementType}>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setEditing({ type: m.measurementType, text: m.originalText });
                  }}
                  disabled={busy}
                  className="flex min-h-tap w-full items-center justify-between gap-3 px-3 py-2 text-left"
                  aria-label={`Change ${label(m.measurementType)}, ${m.originalText}, for this project`}
                >
                  <span className="min-w-0">
                    <span className="block text-body">{label(m.measurementType)}</span>
                    <span className="block text-caption text-subtle">
                      {m.editedAt ? "Changed for this project" : m.measuredOn ? `Measured ${shownDate(m.measuredOn)}` : "No date"}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">{m.originalText}</span>
                </button>
              </li>
            ),
          )}
        </ul>
      )}

      {changes.length > 0 && latest.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl bg-surface p-3 text-small">
          <p>
            {personName}&rsquo;s measurements {snapshot.length === 0 ? "are recorded now" : "are different from this copy"}:
          </p>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {changes.map((c) => (
              <li key={c.measurementType}>{changeText(c)}</li>
            ))}
          </ul>
          {editedCount > 0 && (
            <p className="text-muted">
              Updating replaces the {editedCount === 1 ? "change" : "changes"} you made for this project to{" "}
              {listText(snapshot.filter((m) => m.editedAt).map((m) => label(m.measurementType).toLowerCase()))}.
            </p>
          )}
          <Button variant="secondary" onClick={() => void run(() => updateSnapshot(createClient(), projectItemId, personId))} disabled={busy}>
            Use {personName}&rsquo;s latest measurements
          </Button>
          <p className="text-caption text-subtle">The sizes you chose stay as they are. Check them after updating.</p>
        </div>
      )}

      <ErrorText>{error}</ErrorText>
    </section>
  );
}
