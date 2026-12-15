import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadRegistry } from "@/app/addons";
import { BackButton } from "@/components/BackButton";
import { Screen, ScreenHeader } from "@/components/Screen";
import { brand } from "@/config/brand";
import { getItemTypes } from "@/core/capture/itemTypes";
import { createClient } from "@/lib/supabase/server";
import { CaptureForm } from "./CaptureForm";

export const metadata: Metadata = {
  title: `Add an item · ${brand.displayName}`,
};

export default function CapturePage() {
  return (
    <Screen spacing="loose" bottomBar>
      <ScreenHeader leading={<BackButton fallbackHref="/" />} />
      <h1 className="-mt-2 text-title">Add an item</h1>
      <Suspense fallback={<p className="text-subtle">Loading…</p>}>
        <CaptureWithItemTypes />
      </Suspense>
    </Screen>
  );
}

async function CaptureWithItemTypes() {
  await connection();
  const supabase = await createClient();
  const [itemTypes, registry] = await Promise.all([getItemTypes(supabase), loadRegistry(supabase)]);
  // Add-on panels shown before Save, such as checking the item against the
  // stash (MATCH-4). Sent as elements, since component types can't reach the browser.
  const panels = registry.draftPanels().map((p) => ({
    key: p.key,
    itemTypes: p.itemTypes,
    collectionTypeIds: p.collectionTypeIds,
    element: <p.component />,
  }));
  // A new key on every visit gives a fresh form. Next.js keeps screens you
  // leave and shows them as they were, which would bring back the last
  // "Saved" screen and its photos.
  return <CaptureForm key={crypto.randomUUID()} itemTypes={itemTypes} panels={panels} />;
}
