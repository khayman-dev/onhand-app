import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getLists } from "@/core/attributes/load";
import { listCurrentMeasurements, measurementTypeListKey, shownDate } from "@/modules/projects/people/measurements";
import { getPerson, relationshipListKey } from "@/modules/projects/people/people";
import { createClient } from "@/lib/supabase/server";
import { requireProjectsAddon } from "../access";

export const metadata: Metadata = {
  title: `Person · ${brand.displayName}`,
};

/** A person and their current measurements: the newest of each type (MEAS-1, MEAS-3). */
export default function PersonPage({ params }: PageProps<"/people/[id]">) {
  return (
    <Screen>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Person params={params} />
      </Suspense>
    </Screen>
  );
}

async function Person({ params }: { params: PageProps<"/people/[id]">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const [person, lists] = await Promise.all([
    getPerson(supabase, id),
    getLists(supabase, [relationshipListKey, measurementTypeListKey], null),
  ]);
  if (!person) notFound();
  const current = await listCurrentMeasurements(supabase, person.id);
  const relationship = lists[relationshipListKey]?.find((r) => r.value === person.relationship)?.label ?? person.relationship;

  // In the list's order, most common first. A type no longer in the list shows by its code.
  const types = lists[measurementTypeListKey] ?? [];
  const order = (type: string) => {
    const i = types.findIndex((t) => t.value === type);
    return i < 0 ? types.length : i;
  };
  const rows = [...current].sort((a, b) => order(a.measurementType) - order(b.measurementType));
  const label = (type: string) => types.find((t) => t.value === type)?.label ?? type;

  return (
    <>
      <ScreenHeader
        leading={
          <ButtonLink href="/people" variant="quiet" className="-ml-2">
            ‹ People
          </ButtonLink>
        }
        actions={
          <ButtonLink href={`/people/${person.id}/edit`} variant="quiet">
            Edit
          </ButtonLink>
        }
      />
      <div>
        <h1 className="text-title">{person.name}</h1>
        {relationship && <p className="text-small text-muted">{relationship}</p>}
        {person.notes && <p className="mt-2 whitespace-pre-line text-small">{person.notes}</p>}
      </div>

      <ButtonLink href={`/people/${person.id}/measure`} size="large" fullWidth variant={rows.length === 0 ? "primary" : "secondary"}>
        Record measurements
      </ButtonLink>

      <section className="flex flex-col gap-2">
        <h2 className="text-label text-muted">Current measurements</h2>
        {rows.length > 0 && <p className="text-caption text-subtle">Tap one to correct or delete it.</p>}
        {rows.length === 0 ? (
          <p className="text-small text-muted">None yet. Record a set, all taken on one day.</p>
        ) : (
          <ul className="divide-y divide-line-soft rounded-xl border border-line">
            {rows.map((m) => (
              // Tap to correct or delete it.
              <li key={m.measurementType}>
                <Link
                  href={`/people/${person.id}/measurements/${m.id}`}
                  className="flex items-baseline justify-between gap-3 px-4 py-2.5"
                >
                  <span className="min-w-0 break-words text-body">{label(m.measurementType)}</span>
                  <span className="shrink-0 text-right">
                    <span className="text-body font-medium">{m.originalText}</span>
                    <span className="block text-caption text-subtle">{shownDate(m.measuredOn)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
