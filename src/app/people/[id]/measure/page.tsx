import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getLists } from "@/core/attributes/load";
import { MeasurementForm } from "@/modules/projects/people/MeasurementForm";
import { listCurrentMeasurements, measurementTypeListKey, usualUnit } from "@/modules/projects/people/measurements";
import { getPerson } from "@/modules/projects/people/people";
import { createClient } from "@/lib/supabase/server";
import { requireProjectsAddon } from "../../access";

export const metadata: Metadata = {
  title: `Record measurements · ${brand.displayName}`,
};

/** Record a set of a person's measurements, taken on one day (MEAS-2, MEAS-3). */
export default function MeasurePage({ params }: PageProps<"/people/[id]/measure">) {
  return (
    <Screen bottomBar>
      <ScreenHeader title="Record measurements" />
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Form params={params} />
      </Suspense>
    </Screen>
  );
}

async function Form({ params }: { params: PageProps<"/people/[id]/measure">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const [person, lists] = await Promise.all([getPerson(supabase, id), getLists(supabase, [measurementTypeListKey], null)]);
  if (!person) notFound();
  const current = await listCurrentMeasurements(supabase, person.id);
  return (
    <MeasurementForm
      key={crypto.randomUUID()}
      personId={person.id}
      personName={person.name}
      types={lists[measurementTypeListKey] ?? []}
      current={current}
      initialUnit={usualUnit(current)}
    />
  );
}
