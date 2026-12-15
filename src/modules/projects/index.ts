import { DraftMatch } from "./match/DraftMatch";
import { ItemProjects } from "./projects/ItemProjects";
import type { Addon } from "@/core/extensions/registry";
import { loadProjectsAvailability, readPrepared } from "./availability";
import { projectsConfig } from "./config";

/**
 * Projects and Matching add-on: projects, people, measurements, size
 * suggestions, and matching (requirements Section 7B).
 *
 * Add-on code may use core code. It connects to core screens only through
 * the extension registry. It's offered only for collection types with
 * matching and size rules (MOD-3): with none, it adds nothing.
 */
export const projectsAddon: Addon = {
  key: projectsConfig.key,
  displayName: projectsConfig.displayName,
  prepare: loadProjectsAvailability,
  register(points, prepared) {
    const { collectionTypeIds } = readPrepared(prepared);
    if (collectionTypeIds.length === 0) return;
    // Projects and what's in them (M5, PROJ-1).
    points.addNavEntry({ key: "projects", label: "Projects", href: "/projects", order: 5 });
    // The people you sew for and their measurements (M4, MEAS-1).
    points.addNavEntry({ key: "people", label: "People", href: "/people", order: 10 });
    // Sizes suggested for a person from a pattern's body measurement chart (M4, SIZE-1).
    points.addItemAction({
      key: "sizes",
      label: "Sizes for a person",
      itemTypes: ["pattern"],
      collectionTypeIds,
      href: (itemId) => `/items/${itemId}/sizes`,
    });
    // The fabric in the stash for a pattern (M5, MATCH-1).
    points.addItemAction({
      key: "match",
      label: "Match with my stash",
      itemTypes: ["pattern"],
      collectionTypeIds,
      href: (itemId) => `/items/${itemId}/match`,
    });
    // The patterns in the stash for a fabric (M5, MATCH-2).
    points.addItemAction({
      key: "patterns",
      label: "Patterns for this fabric",
      itemTypes: ["fabric"],
      collectionTypeIds,
      href: (itemId) => `/items/${itemId}/patterns`,
    });
    // A new fabric or pattern checked against the stash before it's saved (MATCH-4).
    points.addDraftPanel({
      key: "match",
      label: "Match with my stash",
      itemTypes: ["fabric", "pattern"],
      collectionTypeIds,
      component: DraftMatch,
    });
    // The projects an item is in, on its page (PROJ-4).
    points.addItemDetailPanel({ key: "projects", label: "In projects", component: ItemProjects, order: 10 });
    // Consumable items set aside for a project in progress or on hold (INV-6).
    points.addStatus({ value: "allocated", label: "Allocated" });
  },
};
