import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { collectionTypesWithRules } from "@/modules/projects/availability";
import { buildRegistry } from "@/app/addons";
import { createRegistry, type Addon } from "@/core/extensions/registry";
import { coreStatuses } from "@/core/items/status";
import { draftPanelsFor } from "@/core/extensions/draft";
import { projectsAddon } from "@/modules/projects";

// A stand-in add-on that uses every extension point, so the registry can be
// tested before the real add-on has features.
const sampleAddon: Addon = {
  key: "sample",
  displayName: "Sample",
  register(points) {
    points.addNavEntry({ key: "later", label: "Later", href: "/later", order: 2 });
    points.addNavEntry({ key: "first", label: "First", href: "/first", order: 1 });
    points.addStatus({ value: "allocated", label: "Allocated" });
    points.addItemAction({
      key: "match",
      label: "Find matches",
      itemTypes: ["fabric"],
      href: (id) => `/match/${id}`,
    });
    points.addExportSection({ key: "projects", label: "Projects" });
    points.addDraftPanel({ key: "later", label: "Later", itemTypes: ["pattern"], component: () => null, order: 2 });
    points.addDraftPanel({ key: "first", label: "First", component: () => null, order: 1 });
  },
};

describe("core with every add-on off (ARCH-11, MOD-2)", () => {
  const registry = buildRegistry(new Set());

  it("registers nothing", () => {
    expect(registry.addonKeys()).toEqual([]);
    expect(registry.navEntries()).toEqual([]);
    expect(registry.itemDetailPanels()).toEqual([]);
    expect(registry.searchFilters()).toEqual([]);
    expect(registry.itemActions("fabric")).toEqual([]);
    expect(registry.exportSections()).toEqual([]);
    expect(registry.draftPanels()).toEqual([]);
  });

  it("offers only the core statuses, with no allocated", () => {
    expect(registry.statuses().map((s) => s.value)).toEqual([
      "wishlist",
      "available",
      "used",
      "removed",
    ]);
  });

  it("shows an allocated item as available (MOD-5)", () => {
    expect(registry.displayStatus("allocated").value).toBe("available");
  });
});

describe("app shell", () => {
  it("registers the Projects and Matching add-on only when it is on (MOD-1)", () => {
    expect(buildRegistry(new Set(["projects"])).addonKeys()).toEqual(["projects"]);
    expect(buildRegistry(new Set(["something-else"])).addonKeys()).toEqual([]);
  });

  it("uses the add-on key stored in account_addons", () => {
    expect(projectsAddon.key).toBe("projects");
  });

  // Sewing has matching and size rules; knitting, in these tests, has none.
  const sewing = "sewing-id";
  const prepared = { projects: { collectionTypeIds: [sewing] } };
  const on = () => buildRegistry(new Set(["projects"]), prepared);

  it("adds Projects and People to the navigation only when the add-on is on (PROJ-1, MEAS-1, MOD-2)", () => {
    expect(on().navEntries()).toEqual([
      { key: "projects", label: "Projects", href: "/projects", order: 5 },
      { key: "people", label: "People", href: "/people", order: 10 },
    ]);
    expect(buildRegistry(new Set(), prepared).navEntries()).toEqual([]);
  });

  it("adds the allocated status only when the add-on is on (INV-6, MOD-5)", () => {
    expect(on().statuses().map((s) => s.value)).toContain("allocated");
    expect(on().displayStatus("allocated").label).toBe("Allocated");
    expect(buildRegistry(new Set(), prepared).displayStatus("allocated").value).toBe("available");
  });

  it("shows the projects an item is in on its page only when the add-on is on (PROJ-4, MOD-2)", () => {
    expect(on().itemDetailPanels().map((p) => p.key)).toEqual(["projects"]);
    expect(buildRegistry(new Set(), prepared).itemDetailPanels()).toEqual([]);
  });

  it("offers sizes for a person and matching on sewing patterns and fabric only when the add-on is on (SIZE-1, MATCH-1, MATCH-2, MOD-2)", () => {
    expect(on().itemActions("pattern", sewing).map((a) => [a.label, a.href("p1")])).toEqual([
      ["Sizes for a person", "/items/p1/sizes"],
      ["Match with my stash", "/items/p1/match"],
    ]);
    expect(on().itemActions("fabric", sewing).map((a) => [a.label, a.href("f1")])).toEqual([["Patterns for this fabric", "/items/f1/patterns"]]);
    expect(on().itemActions("zipper", sewing)).toEqual([]);
    expect(buildRegistry(new Set(), prepared).itemActions("pattern", sewing)).toEqual([]);
    expect(buildRegistry(new Set(), prepared).itemActions("fabric", sewing)).toEqual([]);
  });

  it("checks a new fabric or pattern against the stash on Add an item only when the add-on is on (MATCH-4, MOD-2)", () => {
    const panels = on().draftPanels();
    expect(panels.map((p) => p.key)).toEqual(["match"]);
    const slots = panels.map((p) => ({ ...p, element: null }));
    expect(draftPanelsFor(slots, "fabric", sewing).map((p) => p.key)).toEqual(["match"]);
    expect(draftPanelsFor(slots, "pattern", sewing).map((p) => p.key)).toEqual(["match"]);
    expect(draftPanelsFor(slots, "zipper", sewing)).toEqual([]);
    expect(draftPanelsFor(slots, "fabric", "knitting-id")).toEqual([]);
    expect(buildRegistry(new Set(), prepared).draftPanels()).toEqual([]);
    expect(buildRegistry(new Set(["projects"]), { projects: { collectionTypeIds: [] } }).draftPanels()).toEqual([]);
  });

  it("offers the add-on only for collection types with matching and size rules (MOD-3)", () => {
    expect(on().itemActions("pattern", "knitting-id")).toEqual([]);
    const none = buildRegistry(new Set(["projects"]), { projects: { collectionTypeIds: [] } });
    expect(none.navEntries()).toEqual([]);
    expect(none.itemActions("pattern", sewing)).toEqual([]);
    // With nothing read, the add-on adds nothing rather than everything.
    expect(buildRegistry(new Set(["projects"])).navEntries()).toEqual([]);
  });

  it("with the add-on off, the core has only its own statuses, and nothing added (MOD-2)", () => {
    const off = buildRegistry(new Set(), prepared);
    expect(off.addonKeys()).toEqual([]);
    expect(off.navEntries()).toEqual([]);
    expect(off.itemDetailPanels()).toEqual([]);
    expect(off.searchFilters()).toEqual([]);
    expect(off.exportSections()).toEqual([]);
    expect(off.draftPanels()).toEqual([]);
    expect(off.statuses()).toEqual(coreStatuses);
    for (const type of ["fabric", "pattern", "interfacing", "thread", "zipper", "buttons", "notion"]) {
      expect(off.itemActions(type, sewing)).toEqual([]);
    }
  });
});

describe("add-on screens can't be reached with the add-on off (MOD-2)", () => {
  // Every screen the add-on owns checks the add-on is on and offered before showing anything.
  const screens = [
    "src/app/people/page.tsx",
    "src/app/people/new/page.tsx",
    "src/app/people/[id]/page.tsx",
    "src/app/people/[id]/edit/page.tsx",
    "src/app/people/[id]/measure/page.tsx",
    "src/app/people/[id]/measurements/[recordId]/page.tsx",
    "src/app/items/[id]/sizes/page.tsx",
    "src/app/items/[id]/match/page.tsx",
    "src/app/items/[id]/patterns/page.tsx",
    "src/app/projects/page.tsx",
    "src/app/projects/new/page.tsx",
    "src/app/projects/[id]/page.tsx",
    "src/app/projects/[id]/edit/page.tsx",
    "src/app/projects/[id]/add/page.tsx",
    "src/app/projects/[id]/status/page.tsx",
    "src/app/projects/[id]/patterns/[rowId]/page.tsx",
    "src/app/projects/[id]/patterns/[rowId]/match/page.tsx",
  ];

  it("lists every add-on screen", () => {
    const found = [
      ...readdirSync("src/app/people", { recursive: true, encoding: "utf8" })
        .filter((f) => f.endsWith("page.tsx"))
        .map((f) => `src/app/people/${f}`),
      ...readdirSync("src/app/projects", { recursive: true, encoding: "utf8" })
        .filter((f) => f.endsWith("page.tsx"))
        .map((f) => `src/app/projects/${f}`),
      ...["src/app/items/[id]/sizes/page.tsx", "src/app/items/[id]/match/page.tsx", "src/app/items/[id]/patterns/page.tsx"].filter((f) => existsSync(f)),
    ];
    expect(found.sort()).toEqual([...screens].sort());
  });

  it.each(screens)("%s checks the add-on", (file) => {
    expect(readFileSync(file, "utf8")).toMatch(/await requireProjectsAddon\(supabase\)/);
  });

  it("the check refuses when the add-on is off or offered for nothing", () => {
    const access = readFileSync("src/app/people/access.ts", "utf8");
    expect(access).toMatch(/isAddonEnabled\(supabase, projectsConfig\.key\)\)\) notFound\(\)/);
    expect(access).toMatch(/collectionTypeIds\.length === 0\) notFound\(\)/);
  });
});

describe("extension registry", () => {
  it("holds what an add-on registers", () => {
    const registry = createRegistry();
    registry.register(sampleAddon);

    expect(registry.navEntries().map((e) => e.key)).toEqual(["first", "later"]);
    expect(registry.statuses().map((s) => s.value)).toEqual([
      ...coreStatuses.map((s) => s.value),
      "allocated",
    ]);
    expect(registry.displayStatus("allocated").label).toBe("Allocated");
    expect(registry.itemActions("fabric").map((a) => a.key)).toEqual(["match"]);
    expect(registry.itemActions("pattern")).toEqual([]);
    expect(registry.exportSections().map((s) => s.key)).toEqual(["projects"]);
    expect(registry.draftPanels().map((p) => p.key)).toEqual(["first", "later"]);
    const slots = registry.draftPanels().map((p) => ({ ...p, element: null }));
    expect(draftPanelsFor(slots, "fabric", "any").map((p) => p.key)).toEqual(["first"]);
    expect(draftPanelsFor(slots, "pattern", "any").map((p) => p.key)).toEqual(["first", "later"]);
  });

  it("refuses to register the same add-on twice", () => {
    const registry = createRegistry();
    registry.register(sampleAddon);
    expect(() => registry.register(sampleAddon)).toThrow(/already registered/);
  });

  it("refuses an add-on status that repeats a core status", () => {
    const registry = createRegistry();
    const clash: Addon = {
      key: "clash",
      displayName: "Clash",
      register: (points) => points.addStatus({ value: "used", label: "Used again" }),
    };
    expect(() => registry.register(clash)).toThrow(/already exists/);
  });
});

describe("which collection types have the add-on (MOD-3)", () => {
  it("needs both matching and size rules, from defaults or the user's own", () => {
    expect(
      collectionTypesWithRules([
        { collection_type_id: "sewing", key: "size" },
        { collection_type_id: "sewing", key: "match" },
        { collection_type_id: "sewing", key: "size" },
        { collection_type_id: "knitting", key: "size" },
        { collection_type_id: "printing", key: "match" },
      ]),
    ).toEqual(["sewing"]);
    expect(collectionTypesWithRules([])).toEqual([]);
  });
});
