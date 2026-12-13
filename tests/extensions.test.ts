import { describe, expect, it } from "vitest";
import { buildRegistry } from "@/app/addons";
import { createRegistry, type Addon } from "@/core/extensions/registry";
import { coreStatuses } from "@/core/items/status";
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

  it("adds People to the navigation only when the add-on is on (MEAS-1, MOD-2)", () => {
    expect(buildRegistry(new Set(["projects"])).navEntries()).toEqual([{ key: "people", label: "People", href: "/people", order: 10 }]);
    expect(buildRegistry(new Set()).navEntries()).toEqual([]);
  });

  it("offers sizes for a person on patterns only when the add-on is on (SIZE-1, MOD-2)", () => {
    const on = buildRegistry(new Set(["projects"]));
    expect(on.itemActions("pattern").map((a) => [a.label, a.href("p1")])).toEqual([["Sizes for a person", "/items/p1/sizes"]]);
    expect(on.itemActions("fabric")).toEqual([]);
    expect(buildRegistry(new Set()).itemActions("pattern")).toEqual([]);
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
