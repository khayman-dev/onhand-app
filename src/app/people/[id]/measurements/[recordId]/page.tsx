import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getLists } from "@/core/attributes/load";
import { MeasurementEditor } from "@/modules/projects/people/MeasurementEditor";
import { getMeasurement, measurementTypeListKey } from "@/modules/projects/people/measurements";
import { getPerson } from "@/modules/projects/people/people";
import { createClient } from "@/lib/supabase/server";
import { requireProjectsAddon } from "../../../access";

export const metadata: Metadata = {
  title: `Edit measurement · ${brand.displayName}`,
};

/** Correct or delete one of a person's measurements (MEAS-2, DATA-2). */
export default function EditMeasurementPage({ params }: PageProps<"/people/[id]/measurements/[recordId]">) {
  return (
    <Screen bottomBar>
      <ScreenHeader title="Edit measurement" />
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Editor params={params} />
      </Suspense>
    </Screen>
  );
}

async function Editor({ params }: { params: PageProps<"/people/[id]/measurements/[recordId]">["params"] }) {
  const { id, recordId } = await params;
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const person = await getPerson(supabase, id);
  if (!person) notFound();
  const [record, lists] = await Promise.all([
    getMeasurement(supabase, person.id, recordId),
    getLists(supabase, [measurementTypeListKey], null),
  ]);
  if (!record) notFound();
  const types = lists[measurementTypeListKey] ?? [];
  return (
    <MeasurementEditor
      key={crypto.randomUUID()}
      personId={person.id}
      record={record}
      type={types.find((t) => t.value === record.measurementType) ?? null}
      types={types}
    />
  );
}
