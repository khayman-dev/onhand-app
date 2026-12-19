import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getAttributeDefinitions, getLists } from "@/core/attributes/load";
import { editableDefinitions, toFormValue } from "@/core/attributes/values";
import { getItemTypes } from "@/core/capture/itemTypes";
import { chartsFromAttributes } from "@/core/capture/patternRead";
import Link from "next/link";
import { getItem } from "@/core/items/browse";
import { dateFormValue, type DatePrecision } from "@/core/items/dates";
import { getStorageLocations, type ItemForm } from "@/core/items/editItem";
import { createClient } from "@/lib/supabase/server";
import { EditItemForm } from "./EditItemForm";

export const metadata: Metadata = {
  title: `Edit item · ${brand.displayName}`,
};

/** Edit an item's shared fields, or delete it (STASH-1, STASH-2). */
export default function EditItemPage({ params }: PageProps<"/items/[id]/edit">) {
  return (
    <Screen bottomBar>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Editor params={params} />
      </Suspense>
    </Screen>
  );
}

async function Editor({ params }: { params: PageProps<"/items/[id]/edit">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  const [item, itemTypes, registry, locations] = await Promise.all([
    getItem(supabase, id),
    getItemTypes(supabase),
    loadRegistry(supabase),
    getStorageLocations(supabase),
  ]);
  if (!item) notFound();
  const type = itemTypes.find((t) => t.id === item.itemTypeId);
  if (!type) notFound();

  const definitions = editableDefinitions(await getAttributeDefinitions(supabase, type.id));
  const listKeys = [...new Set(definitions.flatMap((d) => (d.listKey ? [d.listKey] : [])))];
  const lists = await getLists(supabase, listKeys, item.collectionTypeId);
  const attributeForm = Object.fromEntries(definitions.map((d) => [d.key, toFormValue(d, item.attributes[d.key])]));

  // Statuses the registry offers (core, plus any add-on's) that this item
  // type allows. Patterns have no "used" (INV-5).
  const statusOptions = registry.statuses().filter((s) => type.allowedStatuses.includes(s.value));
  // A status not on offer, such as allocated with the add-on off, shows
  // as available (MOD-5) and stays saved as it is unless changed.
  const status = statusOptions.some((s) => s.value === item.status)
    ? item.status
    : registry.displayStatus(item.status).value;

  const hasCharts = Object.keys(chartsFromAttributes(item.attributes)?.marks ?? {}).length > 0;

  const precision = (item.dateAcquiredPrecision ?? "year") as DatePrecision;
  const form: ItemForm = {
    name: item.name ?? "",
    storageLocation: item.storageLocation ?? "",
    datePrecision: precision,
    dateValue: dateFormValue(item.dateAcquired, item.dateAcquiredPrecision),
    status,
    remaining: item.remainingText ?? "",
    notes: item.notes ?? "",
  };

  return (
    <>
      {/* Cancel is in the bar at the bottom, in thumb reach (MOB-3). */}
      <ScreenHeader title={`Edit ${type.label.toLowerCase()}`} />
      {/* Charts aren't in this form: they have their own screen, on a computer only (decision 0014). */}
      {hasCharts && (
        <p className="text-small text-muted">
          <span className="hidden md:inline">
            The yardage and measurement charts are edited on their own screen:{" "}
            <Link href={`/items/${item.id}/charts`} className="underline">
              Edit charts
            </Link>
            .
          </span>
          <span className="md:hidden">The yardage and measurement charts are edited on a computer.</span>
        </p>
      )}
      {/* A new key on every visit gives a fresh form with the saved values.
          Next.js keeps screens you leave and shows them as they were, which
          left the button on "Saving…" when coming back. */}
      <EditItemForm
        key={crypto.randomUUID()}
        itemId={item.id}
        typeLabel={type.label}
        initial={form}
        savedName={item.name}
        initialPhotos={item.photos.map((p) => ({
          id: p.id,
          position: p.position,
          storagePath: p.storagePath,
          thumbnailPath: p.thumbnailPath,
          src: p.thumbnailUrl,
        }))}
        statusOptions={statusOptions}
        isConsumable={type.isConsumable}
        locations={locations}
        collectionTypeId={item.collectionTypeId}
        definitions={definitions}
        initialLists={lists}
        initialAttributes={attributeForm}
        savedAttributes={item.attributes}
        readsPattern={type.key === "pattern"}
      />
    </>
  );
}
