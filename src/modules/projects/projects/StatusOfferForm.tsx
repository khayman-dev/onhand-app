"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionBar } from "@/components/ActionBar";
import { Button, ButtonLink } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { ErrorText, TextInput } from "@/components/Field";
import { createClient } from "@/lib/supabase/client";
import { setItemStatuses } from "./projects";
import { finishUpdates, type FinishChoice, type ItemStatusUpdate, type StatusOffer, type StockItem } from "./statusChange";

/**
 * Asks what a project's new status means for its stash items: allocate them
 * when it starts (PROJ-6), mark them used or say what's left when it's done
 * (PROJ-7), or put them back when it's abandoned (PROJ-8). "Not now" leaves
 * them as they are; the project page reminds you.
 */
export function StatusOfferForm({ projectId, projectName, offer }: { projectId: string; projectName: string; offer: StatusOffer }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>(offer.items.map((i) => i.itemId));
  const [choices, setChoices] = useState<Record<string, FinishChoice>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const n = picked.length;
  const items = (k: number) => `${k} ${k === 1 ? "item" : "items"}`;
  const copy = {
    allocate: {
      title: `Set aside for ${projectName}?`,
      intro: "Mark these as allocated, so you know they're spoken for. They stay in your stash, and matching still shows them, labelled.",
      save: n === 0 ? "Choose items" : `Mark ${items(n)} allocated`,
    },
    finish: {
      title: `${projectName} is done. What's left?`,
      intro: "Mark what you used up. Anything with some left stays available, with the amount you type.",
      save: "Save",
    },
    release: {
      title: "Put these back?",
      intro: "Return them to available, so other projects can use them.",
      save: n === 0 ? "Choose items" : `Return ${items(n)} to available`,
    },
  }[offer.kind];

  async function save() {
    setError(null);
    let updates: ItemStatusUpdate[];
    if (offer.kind === "finish") {
      const result = finishUpdates(offer.items, choices);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      updates = result.updates;
    } else {
      const status = offer.kind === "allocate" ? "allocated" : "available";
      updates = picked.map((itemId) => ({ itemId, status }));
    }
    setErrors({});
    setBusy(true);
    try {
      await setItemStatuses(createClient(), updates);
      router.replace(`/projects/${projectId}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The items weren't updated.");
      setBusy(false);
    }
  }

  const detail = (item: StockItem) => [item.typeLabel, item.remainingText].filter(Boolean).join(" · ");

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div>
        <h1 className="text-title">{copy.title}</h1>
        <p className="mt-1 text-small text-muted">{copy.intro}</p>
      </div>

      {offer.kind === "finish" ? (
        <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
          {offer.items.map((item) => {
            const choice = choices[item.itemId] ?? { kind: "used" };
            const choose = (c: FinishChoice) => setChoices((all) => ({ ...all, [item.itemId]: c }));
            return (
              <li key={item.itemId} className="flex flex-col gap-2 px-3 py-3">
                <div>
                  <p className="text-body">{item.title}</p>
                  <p className="text-small text-muted">{detail(item)}</p>
                </div>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`What happened to ${item.title}`}>
                  <Chip kind="radio" selected={choice.kind === "used"} onClick={() => choose({ kind: "used" })}>
                    Used up
                  </Chip>
                  <Chip kind="radio" selected={choice.kind === "left"} onClick={() => choose({ kind: "left", remaining: choice.kind === "left" ? choice.remaining : "" })}>
                    Some left
                  </Chip>
                  <Chip kind="radio" selected={choice.kind === "keep"} onClick={() => choose({ kind: "keep" })}>
                    Didn&rsquo;t use it
                  </Chip>
                </div>
                {choice.kind === "left" && (
                  <>
                    <TextInput
                      aria-label={`How much ${item.title} is left`}
                      value={choice.remaining}
                      onChange={(e) => choose({ kind: "left", remaining: e.target.value })}
                      placeholder="How much is left, such as 1/2 yd"
                      autoComplete="off"
                    />
                    <ErrorText>{errors[item.itemId]}</ErrorText>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line" aria-label="Items">
          {offer.items.map((item) => {
            const chosen = picked.includes(item.itemId);
            return (
              <li key={item.itemId}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={chosen}
                  onClick={() => toggle(item.itemId)}
                  className="flex min-h-tap w-full items-center gap-3 px-3 py-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body">{item.title}</span>
                    <span className="block text-small text-muted">{detail(item)}</span>
                  </span>
                  <span
                    aria-hidden
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${chosen ? "border-primary bg-primary text-on-primary" : "border-line"}`}
                  >
                    {chosen ? "✓" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {offer.kind === "release" && offer.staying.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="text-label text-muted">Staying allocated</h2>
          {offer.staying.map((item) => (
            <p key={item.itemId} className="text-small">
              {item.title} <span className="text-muted">· also in {item.otherActive.join(", ")}</span>
            </p>
          ))}
        </section>
      )}

      <ErrorText>{error}</ErrorText>

      <ActionBar>
        <ButtonLink href={`/projects/${projectId}`} variant="secondary" size="large">
          Not now
        </ButtonLink>
        <Button size="large" className="flex-1" disabled={busy || (offer.kind !== "finish" && n === 0)} onClick={() => void save()}>
          {copy.save}
        </Button>
      </ActionBar>
    </div>
  );
}
