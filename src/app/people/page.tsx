import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ButtonLink } from "@/components/Button";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getLists } from "@/core/attributes/load";
import { listPeople, relationshipListKey } from "@/modules/projects/people/people";
import { createClient } from "@/lib/supabase/server";
import { requireProjectsAddon } from "./access";

export const metadata: Metadata = {
  title: `People · ${brand.displayName}`,
};

/** The people you sew for (MEAS-1). Part of the Projects and Matching add-on. */
export default function PeoplePage() {
  return (
    <Screen>
      <ScreenHeader
        title="People"
        actions={
          <ButtonLink href="/" variant="quiet">
            Home
          </ButtonLink>
        }
      />
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <People />
      </Suspense>
    </Screen>
  );
}

async function People() {
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const [people, lists] = await Promise.all([listPeople(supabase), getLists(supabase, [relationshipListKey], null)]);
  const relationship = (value: string | null) => lists[relationshipListKey]?.find((r) => r.value === value)?.label ?? value;

  return (
    <>
      {people.length === 0 ? (
        <p className="text-muted">
          Add yourself and anyone else you sew for. Their measurements are kept here, private to your account.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
          {people.map((p) => (
            <li key={p.id}>
              <Link href={`/people/${p.id}/edit`} className="flex min-h-tap items-center justify-between gap-3 px-4 py-3">
                <span className="truncate text-body font-medium">{p.name}</span>
                {p.relationship && <span className="shrink-0 text-small text-muted">{relationship(p.relationship)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ButtonLink href="/people/new" size="large" fullWidth variant={people.length === 0 ? "primary" : "secondary"}>
        Add a person
      </ButtonLink>
    </>
  );
}
