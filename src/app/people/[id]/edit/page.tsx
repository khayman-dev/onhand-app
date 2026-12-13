import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getLists } from "@/core/attributes/load";
import { PersonEditor } from "@/modules/projects/people/PersonEditor";
import { getPerson, listPeople, personForm, relationshipListKey } from "@/modules/projects/people/people";
import { createClient } from "@/lib/supabase/server";
import { requireProjectsAddon } from "../../access";

export const metadata: Metadata = {
  title: `Edit person · ${brand.displayName}`,
};

/** Change a person's details, or delete them and their measurements (MEAS-1, DATA-2). */
export default function EditPersonPage({ params }: PageProps<"/people/[id]/edit">) {
  return (
    <Screen bottomBar>
      <ScreenHeader title="Edit person" />
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Editor params={params} />
      </Suspense>
    </Screen>
  );
}

async function Editor({ params }: { params: PageProps<"/people/[id]/edit">["params"] }) {
  const { id } = await params;
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const [person, lists, people] = await Promise.all([
    getPerson(supabase, id),
    getLists(supabase, [relationshipListKey], null),
    listPeople(supabase),
  ]);
  if (!person) notFound();
  return (
    <PersonEditor
      key={crypto.randomUUID()}
      personId={person.id}
      initial={personForm(person)}
      relationships={lists[relationshipListKey] ?? []}
      otherNames={people.filter((p) => p.id !== person.id).map((p) => p.name)}
    />
  );
}
