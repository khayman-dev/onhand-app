import { describe, expect, it } from "vitest";
import { finishUpdates, offerReminder, statusOffer, type StockItem } from "@/modules/projects/projects/statusChange";

// What a project's status means for its stash items (PROJ-6 to PROJ-9, INV-6, INV-7). Sample data only (OSS-3).

const item = (itemId: string, status: string, more: Partial<StockItem> = {}): StockItem => ({
  itemId,
  title: itemId,
  typeLabel: "Fabric",
  status,
  isConsumable: true,
  remainingText: null,
  otherActive: [],
  ...more,
});
const ids = (items: StockItem[]) => items.map((i) => i.itemId);

describe("statusOffer", () => {
  const pattern = item("pattern", "available", { isConsumable: false, typeLabel: "Pattern" });

  it("in progress offers to allocate available fabric and notions, never the pattern (PROJ-6, INV-7)", () => {
    const offer = statusOffer("in_progress", [pattern, item("flannel", "available"), item("lining", "allocated"), item("old", "used")]);
    expect(offer?.kind).toBe("allocate");
    expect(ids(offer!.items)).toEqual(["flannel"]);
  });

  it("offers nothing when everything is already allocated", () => {
    expect(statusOffer("in_progress", [pattern, item("flannel", "allocated")])).toBeNull();
  });

  it("on hold keeps the items as they are (PROJ-9)", () => {
    expect(statusOffer("on_hold", [item("flannel", "available"), item("lining", "allocated")])).toBeNull();
  });

  it("completed offers to mark allocated and available items used, but not ones another project has (PROJ-7)", () => {
    const offer = statusOffer("completed", [
      pattern,
      item("flannel", "allocated"),
      item("thread", "available"),
      item("zipper", "allocated", { otherActive: ["Spring jacket"] }),
      item("old", "used"),
    ]);
    expect(offer?.kind).toBe("finish");
    expect(ids(offer!.items)).toEqual(["flannel", "thread"]);
  });

  it("abandoned offers to return allocated items, and keeps ones another active project has (PROJ-8)", () => {
    const offer = statusOffer("abandoned", [item("flannel", "allocated"), item("zipper", "allocated", { otherActive: ["Spring jacket"] }), item("thread", "available")]);
    expect(offer).toMatchObject({ kind: "release" });
    if (offer?.kind !== "release") return;
    expect(ids(offer.items)).toEqual(["flannel"]);
    expect(ids(offer.staying)).toEqual(["zipper"]);
  });

  it("back to a draft also offers to return allocated items (INV-6)", () => {
    expect(statusOffer("draft", [item("flannel", "allocated")])?.kind).toBe("release");
    expect(statusOffer("draft", [item("flannel", "available")])).toBeNull();
  });

  it("offers nothing to return when another project keeps every item", () => {
    expect(statusOffer("abandoned", [item("zipper", "allocated", { otherActive: ["Spring jacket"] })])).toBeNull();
  });
});

describe("offerReminder", () => {
  it("says how many, for the project page", () => {
    expect(offerReminder({ kind: "allocate", items: [item("a", "available")] })).toEqual({
      text: "1 item is still available in your stash.",
      action: "Mark as allocated",
    });
    expect(offerReminder({ kind: "release", items: [item("a", "allocated"), item("b", "allocated")], staying: [] }).text).toBe("2 items are still allocated.");
  });
});

describe("finishUpdates", () => {
  const items = [item("flannel", "allocated"), item("thread", "available"), item("lining", "allocated")];

  it("marks items used up by default (PROJ-7)", () => {
    expect(finishUpdates(items, {})).toEqual({
      ok: true,
      updates: [
        { itemId: "flannel", status: "used" },
        { itemId: "thread", status: "used" },
        { itemId: "lining", status: "used" },
      ],
    });
  });

  it("keeps what's left available with the amount as typed, and returns what wasn't used (UNIT-4)", () => {
    const result = finishUpdates(items, {
      flannel: { kind: "left", remaining: "1/2 yd" },
      thread: { kind: "keep" },
      lining: { kind: "keep" },
    });
    expect(result).toEqual({
      ok: true,
      updates: [
        { itemId: "flannel", status: "available", remaining: { amount: 0.5, unit: "yd", text: "1/2 yd" } },
        { itemId: "lining", status: "available" },
      ],
    });
  });

  it("asks for an amount when some is left", () => {
    expect(finishUpdates(items, { flannel: { kind: "left", remaining: " " } })).toEqual({
      ok: false,
      errors: { flannel: "Type how much is left, such as 1/2 yd." },
    });
    const bad = finishUpdates(items, { flannel: { kind: "left", remaining: "some" } });
    expect(bad.ok).toBe(false);
  });
});
