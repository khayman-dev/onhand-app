import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireProjectsAddon } from "@/app/people/access";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getAttributeDefinitions, getLists } from "@/core/attributes/load";
import { sizeOrder } from "@/core/attributes/chartGrid";
import { chartsFromAttributes } from "@/core/capture/patternRead";
import { getItemTypes } from "@/core/capture/itemTypes";
import { getItem } from "@/core/items/browse";
import { itemTitle } from "@/core/items/title";
import { measurementTypeListKey } from "@/modules/projects/people/measurements";
import { listPeople } from "@/modules/projects/people/people";
import { getSizeRules, listAllCurrentMeasurements } from "@/modules/projects/sizes/load";
import { SizeSuggestions } from "@/modules/projects/sizes/SizeSuggestions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: `Sizes · ${brand.displayName}`,
};

/** Sizes suggested for a person from a pattern's body measurement chart (SIZE-1 to SIZE-3). */
export default function PatternSizesPage({ params }: PageProps<"/items/[id]/sizes">) {
  return (
    <Screen>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <PatternSizes params={params} />
      </Suspense>
    </Screen>
  );
}

async function PatternSizes({ params }: { params: PageProps<"/items/[id]/sizes">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  const offeredFor = await requireProjectsAddon(supabase);
  const [item, itemTypes] = await Promise.all([getItem(supabase, id), getItemTypes(supabase)]);
  // Only for collection types with matching and size rules (MOD-3).
  if (!item || !offeredFor.includes(item.collectionTypeId)) notFound();
  const type = itemTypes.find((t) => t.id === item.itemTypeId);
  if (type?.key !== "pattern") notFound();

  const definitions = await getAttributeDefinitions(supabase, type.id);
  const listKeys = [...new Set([measurementTypeListKey, ...definitions.flatMap((d) => (d.listKey ? [d.listKey] : []))])];
  const [lists, rules, people, measurements] = await Promise.all([
    getLists(supabase, listKeys, item.collectionTypeId),
    getSizeRules(supabase, item.collectionTypeId),
    listPeople(supabase),
    listAllCurrentMeasurements(supabase),
  ]);
  const title = itemTitle(item, type.label, definitions, lists);

  const saved = chartsFromAttributes(item.attributes);
  const chart = saved?.charts.body_measurement_chart ?? [];
  const garment = item.attributes.garment_type;
  const garmentTypes = (Array.isArray(garment) ? garment : [garment]).filter((g): g is string => typeof g === "string");
  const yardageSizes = [...new Set((saved?.charts.yardage_chart ?? []).map((e) => e.size))];
  const sizesAttribute = item.attributes.sizes;
  const listedSizes = (Array.isArray(sizesAttribute) ? sizesAttribute : [sizesAttribute]).filter(
    (s): s is string => typeof s === "string" && s.trim() !== "",
  );

  return (
    <>
      <ScreenHeader
        leading={
          <ButtonLink href={`/items/${item.id}`} variant="quiet" className="-ml-2">
            ‹ Pattern
          </ButtonLink>
        }
      />
      <div>
        <h1 className="text-title">Sizes for a person</h1>
        <p className="text-small text-muted">{title}</p>
      </div>
      {rules ? (
        <SizeSuggestions
          people={people.map((p) => ({ id: p.id, name: p.name }))}
          measurements={measurements}
          chart={chart}
          chartNotChecked={saved?.marks.body_measurement_chart === "not_checked"}
          garmentTypes={garmentTypes}
          garmentLabels={(lists.garment_type ?? []).map((t) => ({ value: t.value, label: t.label }))}
          types={(lists[measurementTypeListKey] ?? []).map((t) => ({ value: t.value, label: t.label }))}
          rules={rules}
          patternSizes={yardageSizes.length > 0 ? yardageSizes : listedSizes}
          yardageChart={saved?.charts.yardage_chart ?? []}
          views={saved?.charts.views ?? []}
          sizeOrder={sizeOrder(chart, saved?.charts.yardage_chart ?? [])}
        />
      ) : (
        <p>Size suggestions aren&rsquo;t set up for this kind of pattern.</p>
      )}
    </>
  );
}
