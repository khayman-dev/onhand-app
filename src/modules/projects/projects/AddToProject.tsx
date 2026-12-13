"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { ActionBar } from "@/components/ActionBar";
import { Button, ButtonLink } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { ErrorText, Field, FieldGroup, TextInput } from "@/components/Field";
import { PhotoTile } from "@/components/PhotoTile";
import { itemTitle } from "@/core/items/title";
import { emptyFilters, searchItems, type SearchContext, type SearchItem } from "@/core/search/search";
import { createClient } from "@/lib/supabase/client";
import { addPlannedItem, addStashItems, plannedName } from "./projects";

type ItemTypeOption = { id: string; label: string };

/**
 * Adding to a project: stash items, found by search and type, any number at
 * once (PROJ-3), or a planned item not in the stash yet (PROJ-4).
 */
export function AddToProject({
  projectId,
  projectName,
  items,
  context,
  itemTypes,
  inProject,
  count,
}: {
  projectId: string;
  projectName: string;
  /** The stash, newest first. Used and removed items are left out. */
  items: SearchItem[];
  context: SearchContext;
  itemTypes: ItemTypeOption[];
  /** Stash items already in the project. */
  inProject: string[];
  /** How many things the project has, so new ones go after them. */
  count: number;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [typeId, setTypeId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [planned, setPlanned] = useState("");
  const [plannedType, setPlannedType] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const title = (item: SearchItem) =>
    itemTitle(item, context.typeLabels[item.itemTypeId] ?? "item", context.definitions[item.itemTypeId] ?? [], context.lists);
  const shown = useMemo(
    () => searchItems(items, query, { ...emptyFilters([]), itemTypeId: typeId }, context),
    [items, query, typeId, context],
  );
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function done(work: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await work();
      router.replace(`/projects/${projectId}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That wasn't added.");
      setBusy(false);
    }
  }

  function onAddPlanned(event: FormEvent) {
    event.preventDefault();
    const name = plannedName(planned);
    if (!name) {
      setError("Type what you'll need, such as Lining, 1 yd.");
      return;
    }
    void done(() => addPlannedItem(createClient(), projectId, { name, itemTypeId: plannedType }, count));
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <p className="text-small text-muted">Choose from your stash to add to {projectName}, such as patterns or fabrics you&rsquo;re deciding between.</p>

      <Field label="Search your stash" htmlFor="search">
        <TextInput id="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Such as navy linen" autoComplete="off" />
      </Field>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Item type">
        <Chip kind="radio" selected={typeId === null} onClick={() => setTypeId(null)}>
          All
        </Chip>
        {itemTypes.map((t) => (
          <Chip key={t.id} kind="radio" selected={typeId === t.id} onClick={() => setTypeId(typeId === t.id ? null : t.id)}>
            {t.label}
          </Chip>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="text-small text-muted">Nothing in your stash matches.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line" aria-label="Stash items">
          {shown.map((item) => {
            const already = inProject.includes(item.id);
            const chosen = picked.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={already || chosen}
                  disabled={already}
                  onClick={() => toggle(item.id)}
                  className={`flex min-h-tap w-full items-center gap-3 px-3 py-2 text-left ${chosen ? "bg-surface" : ""} disabled:opacity-60`}
                >
                  <span className="w-12 shrink-0">
                    <PhotoTile src={item.thumbnailUrl} alt="" corners="small" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body">{title(item)}</span>
                    <span className="block text-small text-muted">
                      {context.typeLabels[item.itemTypeId]}
                      {already ? " · In this project" : ""}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${already || chosen ? "border-primary bg-primary text-on-primary" : "border-line"}`}
                  >
                    {already || chosen ? "✓" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={onAddPlanned} className="flex flex-col gap-3 border-t border-line-soft pt-4" noValidate>
        <Field label="Or add something you'll need to buy" htmlFor="planned" hint="It's listed in the project until you have it.">
          <TextInput id="planned" value={planned} onChange={(e) => setPlanned(e.target.value)} placeholder="Such as Lining, 1 yd" autoComplete="off" />
        </Field>
        <FieldGroup label="What kind" labelNote="· optional">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="What kind">
            {itemTypes.map((t) => (
              <Chip key={t.id} kind="radio" selected={plannedType === t.id} onClick={() => setPlannedType(plannedType === t.id ? null : t.id)}>
                {t.label}
              </Chip>
            ))}
          </div>
        </FieldGroup>
        <Button type="submit" variant="secondary" fullWidth disabled={busy}>
          Add to the project
        </Button>
      </form>

      <ErrorText>{error}</ErrorText>

      <ActionBar>
        <ButtonLink href={`/projects/${projectId}`} variant="secondary" size="large">
          Cancel
        </ButtonLink>
        <Button
          size="large"
          className="flex-1"
          disabled={busy || picked.length === 0}
          onClick={() => void done(() => addStashItems(createClient(), projectId, picked, count))}
        >
          {picked.length === 0 ? "Choose items" : `Add ${picked.length} ${picked.length === 1 ? "item" : "items"}`}
        </Button>
      </ActionBar>
    </div>
  );
}
