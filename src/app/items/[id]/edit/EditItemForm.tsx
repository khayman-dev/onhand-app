"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { addOwnListValue } from "@/core/attributes/ownValues";
import type { AttributeDefinition, ListValue, Lists } from "@/core/attributes/types";
import {
  mergeAttributes,
  validateAttributes,
  type AttributeForm,
  type Attributes,
  type FormValue,
} from "@/core/attributes/values";
import type { DatePrecision } from "@/core/items/dates";
import { itemTitle } from "@/core/items/title";
import { deleteItem, updateItem, validateItemForm, type FormErrors, type ItemForm } from "@/core/items/editItem";
import { ActionBar } from "@/components/ActionBar";
import { Button, ButtonLink } from "@/components/Button";
import { ErrorText, Field, Select, TextArea, TextInput, labelClass } from "@/components/Field";
import { Segmented } from "@/components/Segmented";
import { discardPendingAudio } from "@/core/voice/pendingAudio";
import { createClient } from "@/lib/supabase/client";
import { ChooseValues } from "@/app/capture/ChooseValues";
import type { PatternRead } from "@/core/capture/readPattern";
import { chosenValue, combineReread, rereadSummary, type Reread, type RereadChoice } from "@/core/capture/rereadPattern";
import { AttributeFields } from "./AttributeFields";
import { ItemPhotos, type EditablePhoto } from "./ItemPhotos";
import { RereadPattern } from "./RereadPattern";

type Props = {
  itemId: string;
  typeLabel: string;
  initial: ItemForm;
  /** The name as saved, which decides whether the last photo can go. */
  savedName: string | null;
  initialPhotos: EditablePhoto[];
  statusOptions: { value: string; label: string }[];
  isConsumable: boolean;
  locations: string[];
  collectionTypeId: string;
  /** The item type's editable attributes, from attribute_definitions. */
  definitions: AttributeDefinition[];
  initialLists: Lists;
  initialAttributes: AttributeForm;
  savedAttributes: Attributes;
  /** A pattern, whose photos can be read again once one is added (CAP-12). */
  readsPattern: boolean;
};

const precisions: { value: DatePrecision; label: string }[] = [
  { value: "year", label: "Year" },
  { value: "month", label: "Month" },
  { value: "day", label: "Full date" },
];

/** The edit form for an item's shared fields. Every field may be blank (STASH-2). */
export function EditItemForm({
  itemId,
  typeLabel,
  initial,
  savedName,
  initialPhotos,
  statusOptions,
  isConsumable,
  locations,
  collectionTypeId,
  definitions,
  initialLists,
  initialAttributes,
  savedAttributes,
  readsPattern,
}: Props) {
  const router = useRouter();
  const [form, setForm] = useState<ItemForm>(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState<"saving" | "deleting" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The confirmation opens at the bottom of the form, under the Save bar.
  // Scroll it into view so "Delete for good" can be seen (DATA-2).
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirmDelete) confirmRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [confirmDelete]);
  const [photos, setPhotos] = useState<EditablePhoto[]>(initialPhotos);
  const photoCount = photos.length;
  const [attributes, setAttributes] = useState<AttributeForm>(initialAttributes);
  const [attributeErrors, setAttributeErrors] = useState<Record<string, string>>({});
  const [lists, setLists] = useState<Lists>(initialLists);

  const setAttribute = (key: string, value: FormValue) => setAttributes((a) => ({ ...a, [key]: value }));

  // Reading the photos again, once a photo is added to a pattern (CAP-12).
  const addedPhoto = photos.some((p) => !initialPhotos.some((i) => i.id === p.id));
  const [reread, setReread] = useState<{ result: Reread; toCheck: string[] } | null>(null);
  // Save waits for a read that's running, so the read isn't lost (CAP-12).
  const [rereading, setRereading] = useState(false);
  const [rereadChoices, setRereadChoices] = useState<Record<string, RereadChoice>>({});

  function onReread(read: PatternRead) {
    const result = combineReread(read, attributes, definitions, lists, savedAttributes, form.notes);
    setAttributes(result.values);
    setLists(result.lists);
    if (result.notes) set("notes", result.notes);
    // What's saved stays until the user picks the new read.
    setRereadChoices(Object.fromEntries(result.conflicts.map((c) => [c.key, "saved" as const])));
    // The read's flags are about the charts, so they're shown only when a chart is added.
    setReread({ result, toCheck: result.addedCharts.length > 0 ? read.proposal.toCheck : [] });
  }

  function chooseReread(key: string, choice: RereadChoice) {
    const conflict = reread?.result.conflicts.find((c) => c.key === key);
    if (!conflict) return;
    setRereadChoices((c) => ({ ...c, [key]: choice }));
    setAttribute(key, chosenValue(conflict, choice));
  }

  // Adds the user's own list value straight away (STASH-3), then offers it.
  async function addOwn(listKey: string, label: string): Promise<ListValue> {
    const added = await addOwnListValue(createClient(), listKey, label, collectionTypeId, lists[listKey] ?? []);
    setLists((current) => {
      const list = current[listKey] ?? [];
      return list.some((v) => v.id === added.id) ? current : { ...current, [listKey]: [...list, added] };
    });
    return added;
  }

  const set = <K extends keyof ItemForm>(key: K, value: ItemForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function onSave(event: FormEvent) {
    event.preventDefault();
    // Return in a field submits the form even with Save greyed out.
    if (rereading) return;
    const attrs = validateAttributes(definitions, attributes, initialAttributes, lists);
    // Charts and lists a new read found that the pattern didn't have (CAP-12).
    const added = reread?.result.added ?? {};
    const attributesAfter = { ...(attrs.ok ? mergeAttributes(savedAttributes, attrs.changes) : savedAttributes), ...added };
    const result = validateItemForm(form, initial, {
      photoCount,
      hasDetails: Object.keys(attributesAfter).length > 0,
      statusOptions: statusOptions.map((s) => s.value),
      isConsumable,
    });
    setErrors(result.ok ? {} : result.errors);
    setAttributeErrors(attrs.ok ? {} : attrs.errors);
    if (!result.ok || !attrs.ok) {
      setErrors((e) => ({ ...e, form: "Check the fields marked above." }));
      return;
    }
    const update = { ...result.update };
    if (Object.keys(attrs.changes).length > 0 || Object.keys(added).length > 0) update.attributes = attributesAfter;
    setBusy("saving");
    try {
      await updateItem(createClient(), itemId, update);
      router.replace(`/items/${itemId}`);
      router.refresh();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "The changes weren't saved." });
      setBusy(null);
    }
  }

  async function onDelete() {
    setBusy("deleting");
    try {
      await deleteItem(createClient(), itemId);
      // A recording waiting on this phone for the item goes too (VOICE-8).
      await discardPendingAudio(itemId).catch(() => {});
      router.replace("/items");
      router.refresh();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "The item wasn't deleted." });
      setBusy(null);
      setConfirmDelete(false);
    }
  }

  return (
    <form onSubmit={onSave} className="flex flex-1 flex-col gap-5" noValidate>
      {/* While the photos are read, the form is locked: photos, fields, and
          buttons. The read fills in the form as it was when the read started,
          so a change made meanwhile would be lost (CAP-12). */}
      <fieldset disabled={rereading} className="contents">
        <ItemPhotos itemId={itemId} savedName={savedName} photos={photos} onChange={setPhotos} />

        {readsPattern && addedPhoto && (
          <RereadPattern
            // A new set of photos offers a new read.
            key={photos.map((p) => p.id).join()}
            storagePaths={[...photos].sort((a, b) => a.position - b.position).map((p) => p.storagePath)}
            onRead={onReread}
            onReading={setRereading}
            disabled={busy !== null}
          />
        )}
        {reread && (
          <>
            <p className="text-small" role="status">
              {rereadSummary(reread.result, definitions)}
            </p>
            {reread.toCheck.length > 0 && (
              <div className="rounded-xl border border-line p-4">
                <h3 className="text-body font-medium">Needs checking</h3>
                <ul className="mt-1 list-disc pl-5 text-small">
                  {reread.toCheck.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            )}
            {reread.result.conflicts.length > 0 && (
              <ChooseValues
                conflicts={reread.result.conflicts.map((c) => ({ key: c.key, label: c.label, values: { saved: c.saved, read: c.read } }))}
                sources={[
                  ["saved", "Saved"],
                  ["read", "New read"],
                ]}
                intro="What's saved and the new read"
                choices={rereadChoices}
                onChoose={chooseReread}
                disabled={busy !== null}
              />
            )}
          </>
        )}

        <Field label="Name or description" htmlFor="name" error={errors.name}>
          <TextInput
            id="name"
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            // The title the item shows with no name, built from its details.
            placeholder={itemTitle({ name: null, attributes: savedAttributes }, typeLabel, definitions, lists)}
            autoComplete="off"
          />
        </Field>

        {definitions.length > 0 && (
          <section className="flex flex-col gap-5" aria-label={`${typeLabel} details`}>
            <h2 className="-mb-2 text-section">{typeLabel} details</h2>
            <AttributeFields
              definitions={definitions}
              lists={lists}
              values={attributes}
              errors={attributeErrors}
              onChange={setAttribute}
              onAddOwn={addOwn}
            />
          </section>
        )}

        <h2 className="-mb-2 text-section">Where and when</h2>

        <Field label="Storage location" htmlFor="location">
          <TextInput
            id="location"
            value={form.storageLocation}
            onChange={(e) => set("storageLocation", e.target.value)}
            list="locations"
            placeholder="Such as blue bin in the closet"
            autoComplete="off"
          />
          {/* Previous locations, offered for reuse (requirements Section 6). */}
          <datalist id="locations">
            {locations.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
        </Field>

        <div className="flex flex-col gap-1.5">
          <span className={labelClass}>Date acquired</span>
          <Segmented
            label="How much of the date you know"
            options={precisions}
            value={form.datePrecision}
            onChange={(p) => setForm((f) => ({ ...f, datePrecision: p, dateValue: "" }))}
          />
          {form.datePrecision === "year" ? (
            <TextInput
              inputMode="numeric"
              placeholder="Such as 2023"
              maxLength={4}
              value={form.dateValue}
              onChange={(e) => set("dateValue", e.target.value.replace(/\D/g, ""))}
              aria-label="Year acquired"
            />
          ) : (
            <TextInput
              // iPhone gives month and date boxes a built-in minimum width, which
              // pushed this one past the screen edge. Reset it to fit the column.
              className="min-w-0 appearance-none text-left [&::-webkit-date-and-time-value]:text-left"
              type={form.datePrecision === "month" ? "month" : "date"}
              value={form.dateValue}
              onChange={(e) => set("dateValue", e.target.value)}
              aria-label={form.datePrecision === "month" ? "Month acquired" : "Date acquired"}
            />
          )}
          <ErrorText>{errors.dateValue}</ErrorText>
        </div>

        <Field label="Status" htmlFor="status" error={errors.status}>
          <Select id="status" value={form.status} onChange={(e) => set("status", e.target.value)}>
            {statusOptions.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>

        {isConsumable && (
          <Field label="Remaining amount" htmlFor="remaining" error={errors.remaining}>
            <TextInput
              id="remaining"
              value={form.remaining}
              onChange={(e) => set("remaining", e.target.value)}
              placeholder="Such as 2 1/2 yd or 1.5 m"
              autoComplete="off"
            />
          </Field>
        )}

        <Field label="Notes" htmlFor="notes">
          <TextArea
            id="notes"
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
            placeholder="Such as where it was bought, or a planned use"
          />
        </Field>

        <ErrorText>{errors.form}</ErrorText>

        <div className="border-t border-line-soft pt-4">
          {confirmDelete ? (
            <div ref={confirmRef} className="flex flex-col gap-3">
              <p className="text-small">Delete this {typeLabel.toLowerCase()} and its photos for good? This can&rsquo;t be undone.</p>
              <Button variant="danger" fullWidth onClick={onDelete} disabled={busy !== null}>
                {busy === "deleting" ? "Deleting…" : "Delete for good"}
              </Button>
              <Button variant="secondary" fullWidth onClick={() => setConfirmDelete(false)} disabled={busy !== null}>
                Keep it
              </Button>
            </div>
          ) : (
            <Button variant="quietDanger" fullWidth onClick={() => setConfirmDelete(true)}>
              Delete this item
            </Button>
          )}
        </div>
      </fieldset>
      {/* Save stays on screen while the form scrolls, in thumb reach (MOB-3). */}
      {/* While the delete question is open, it's the only choice on screen. */}
      {!confirmDelete && (
        <ActionBar>
          <ButtonLink href={`/items/${itemId}`} variant="secondary" size="large">
            Cancel
          </ButtonLink>
          <Button type="submit" size="large" className="flex-1" disabled={busy !== null || rereading}>
            {busy === "saving" ? "Saving…" : rereading ? "Reading…" : "Save"}
          </Button>
        </ActionBar>
      )}
    </form>
  );
}
