import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getLists } from "@/core/attributes/load";
import { PersonEditor } from "@/modules/projects/people/PersonEditor";
import { emptyPersonForm, listPeople, relationshipListKey } from "@/modules/projects/people/people";
import { createClient } from "@/lib/supabase/server";
import { requireProjectsAddon } from "../access";

export const metadata: Metadata = {
  title: `Add a person · ${brand.displayName}`,
};

/** Add someone you sew for, yourself included (MEAS-1). */
export default function NewPersonPage() {
  return (
    <Screen bottomBar>
      <ScreenHeader title="Add a person" />
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <Editor />
      </Suspense>
    </Screen>
  );
}

async function Editor() {
  await connection();
  const supabase = await createClient();
  await requireProjectsAddon(supabase);
  const [lists, people] = await Promise.all([getLists(supabase, [relationshipListKey], null), listPeople(supabase)]);
  // A new key on every visit gives a fresh form (Next.js keeps screens you leave).
  return (
    <PersonEditor
      key={crypto.randomUUID()}
      initial={emptyPersonForm}
      relationships={lists[relationshipListKey] ?? []}
      otherNames={people.map((p) => p.name)}
    />
  );
}
