import { parseMeasurement } from "@/core/units/parse";

/**
 * What a project's status means for the stash items in it (PROJ-6 to
 * PROJ-9, INV-6, INV-7). Pure: no database and no UI.
 *
 * Only consumable items, such as fabric and notions, are allocated. A
 * pattern can be in any number of projects and stays available (INV-7).
 */

/** Statuses that keep items set aside for a project (INV-6). */
export const activeStatuses = ["in_progress", "on_hold"] as const;

export const isActive = (status: string) => (activeStatuses as readonly string[]).includes(status);

/** A stash item in a project, as the offer needs it. */
export type StockItem = {
  itemId: string;
  title: string;
  typeLabel: string;
  status: string;
  isConsumable: boolean;
  remainingText: string | null;
  /** Other projects, in progress or on hold, that have this item. */
  otherActive: string[];
};

export type StatusOffer =
  /** In progress: mark available items as allocated (PROJ-6). */
  | { kind: "allocate"; items: StockItem[] }
  /** Completed: mark items used, or say how much is left (PROJ-7). */
  | { kind: "finish"; items: StockItem[] }
  /**
   * Abandoned, or back to a draft: return allocated items to available
   * (PROJ-8). Items another active project has stay allocated.
   */
  | { kind: "release"; items: StockItem[]; staying: StockItem[] };

/** What to offer for a project's status, or null when there's nothing to do. On hold keeps everything (PROJ-9). */
export function statusOffer(status: string, stock: StockItem[]): StatusOffer | null {
  const consumables = stock.filter((s) => s.isConsumable);
  if (status === "in_progress") {
    const items = consumables.filter((s) => s.status === "available");
    return items.length > 0 ? { kind: "allocate", items } : null;
  }
  if (status === "completed") {
    // Another active project may still need an item, so it isn't offered here.
    const items = consumables.filter((s) => (s.status === "allocated" || s.status === "available") && s.otherActive.length === 0);
    return items.length > 0 ? { kind: "finish", items } : null;
  }
  if (status === "abandoned" || status === "draft") {
    const allocated = consumables.filter((s) => s.status === "allocated");
    const items = allocated.filter((s) => s.otherActive.length === 0);
    return items.length > 0 ? { kind: "release", items, staying: allocated.filter((s) => s.otherActive.length > 0) } : null;
  }
  return null;
}

const count = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

/** A one-line reminder on the project page, with the link's words. */
export function offerReminder(offer: StatusOffer): { text: string; action: string } {
  const n = offer.items.length;
  const are = n === 1 ? "is" : "are";
  switch (offer.kind) {
    case "allocate":
      return { text: `${count(n)} ${are} still available in your stash.`, action: "Mark as allocated" };
    case "finish":
      return { text: `${count(n)} ${are} still in your stash.`, action: "Mark as used" };
    case "release":
      return { text: `${count(n)} ${are} still allocated.`, action: "Return to available" };
  }
}

/** For a completed project, what happened to each item. */
export type FinishChoice = { kind: "used" } | { kind: "left"; remaining: string } | { kind: "keep" };

/** A change to save to an item. */
export type ItemStatusUpdate = {
  itemId: string;
  status: string;
  remaining?: { amount: number | null; unit: string | null; text: string | null };
};

/**
 * Checks the choices for a completed project. Used up marks the item used;
 * some left keeps it available with the new amount, as typed (UNIT-4);
 * keep leaves it as it is, except allocated goes back to available.
 */
export function finishUpdates(
  items: StockItem[],
  choices: Record<string, FinishChoice>,
): { ok: true; updates: ItemStatusUpdate[] } | { ok: false; errors: Record<string, string> } {
  const updates: ItemStatusUpdate[] = [];
  const errors: Record<string, string> = {};
  for (const item of items) {
    const choice = choices[item.itemId] ?? { kind: "used" };
    if (choice.kind === "used") updates.push({ itemId: item.itemId, status: "used" });
    else if (choice.kind === "keep") {
      if (item.status === "allocated") updates.push({ itemId: item.itemId, status: "available" });
    } else {
      const parsed = parseMeasurement(choice.remaining);
      if (!parsed.ok) errors[item.itemId] = parsed.error;
      else if (!parsed.value) errors[item.itemId] = "Type how much is left, such as 1/2 yd.";
      else updates.push({ itemId: item.itemId, status: "available", remaining: parsed.value });
    }
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, updates };
}
