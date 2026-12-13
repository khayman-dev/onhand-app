import type { Addon } from "@/core/extensions/registry";
import { projectsConfig } from "./config";

/**
 * Projects and Matching add-on: projects, people, measurements, size
 * suggestions, and matching (requirements Section 7B).
 *
 * Add-on code may use core code. It connects to core screens only through
 * the extension registry. Features arrive in M4 (people and sizes) and M5
 * (projects, matching, and the allocated status).
 */
export const projectsAddon: Addon = {
  key: projectsConfig.key,
  displayName: projectsConfig.displayName,
  register(points) {
    // The people you sew for and their measurements (M4, MEAS-1).
    points.addNavEntry({ key: "people", label: "People", href: "/people", order: 10 });
    // Sizes suggested for a person from a pattern's body measurement chart (M4, SIZE-1).
    points.addItemAction({
      key: "sizes",
      label: "Sizes for a person",
      itemTypes: ["pattern"],
      href: (itemId) => `/items/${itemId}/sizes`,
    });
    // M5 adds projects, the allocated status, panels, and actions.
  },
};
