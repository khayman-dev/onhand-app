import type { SupabaseClient } from "@supabase/supabase-js";
import type { ComponentType } from "react";
import { coreStatuses, defaultStatus } from "@/core/items/status";

/**
 * The extension registry: the only way add-ons connect to core screens
 * (architecture Section 4, decision 0008).
 *
 * Core screens render whatever the registry holds. With no add-on
 * registered, the core looks complete on its own (ARCH-11).
 *
 * The core never imports add-on code (ARCH-12). The app shell in `src/app`
 * creates a registry for the signed-in account and registers each add-on
 * that is on.
 */

/** A link in the app's navigation, such as Projects or People. */
export type NavEntry = {
  key: string;
  label: string;
  href: string;
  order?: number;
};

/** A panel on the item detail screen, such as "Used in projects". */
export type ItemDetailPanel = {
  key: string;
  label: string;
  component: ComponentType<{ itemId: string }>;
  order?: number;
};

/** An inventory status beyond the core ones, such as allocated (INV-6). */
export type ExtraStatus = {
  value: string;
  label: string;
};

/** A search filter, such as "in a project". */
export type SearchFilter = {
  key: string;
  label: string;
};

/** An action on an item, such as "Find matching patterns" on a fabric. */
export type ItemAction = {
  key: string;
  label: string;
  /** Item type keys the action applies to. Leave out for every type. */
  itemTypes?: readonly string[];
  /**
   * Collection type ids the action applies to, such as those with size
   * rules (MOD-3). Leave out for every collection type.
   */
  collectionTypeIds?: readonly string[];
  href: (itemId: string) => string;
};

/**
 * A panel on Add an item, shown before Save, such as checking the new item
 * against the stash (MATCH-4). Its component reads the unsaved item with
 * `useDraftItem` from `@/core/extensions/draft`, and must be a client component.
 */
export type DraftPanel = {
  key: string;
  label: string;
  /** Item type keys the panel applies to. Leave out for every type. */
  itemTypes?: readonly string[];
  /** Collection type ids the panel applies to. Leave out for every collection type. */
  collectionTypeIds?: readonly string[];
  component: ComponentType;
  order?: number;
};

/** A section in the CSV export, so it includes add-on data (CSV-5, MOD-6). */
export type ExportSection = {
  key: string;
  label: string;
};

/** What an add-on can add to the core. */
export type ExtensionPoints = {
  addNavEntry(entry: NavEntry): void;
  addItemDetailPanel(panel: ItemDetailPanel): void;
  addStatus(status: ExtraStatus): void;
  addSearchFilter(filter: SearchFilter): void;
  addItemAction(action: ItemAction): void;
  addExportSection(section: ExportSection): void;
  addDraftPanel(panel: DraftPanel): void;
};

/** An add-on, as the app shell registers it. */
export type Addon = {
  /** Stable internal key, such as `projects`. Matches `account_addons.addon_key`. */
  key: string;
  /** Name shown to users. Can change; the key can't. */
  displayName: string;
  /**
   * Reads what the add-on needs to know before it registers, such as which
   * collection types it's offered for (MOD-3). Runs only when the add-on is
   * on. Its result is passed to `register`.
   */
  prepare?(supabase: SupabaseClient): Promise<unknown>;
  /** `prepared` is what `prepare` returned, or undefined when there's no prepare step. */
  register(points: ExtensionPoints, prepared?: unknown): void;
};

export type StatusOption = { value: string; label: string };

export type Registry = {
  register(addon: Addon, prepared?: unknown): void;
  /** Keys of the add-ons registered, which are the ones turned on. */
  addonKeys(): readonly string[];
  navEntries(): readonly NavEntry[];
  itemDetailPanels(): readonly ItemDetailPanel[];
  /** Core statuses followed by add-on statuses. */
  statuses(): readonly StatusOption[];
  /**
   * The status to show for a saved value. A value no registered add-on
   * owns, such as allocated with the add-on off, shows as available (MOD-5).
   * The saved value is left unchanged.
   */
  displayStatus(value: string): StatusOption;
  searchFilters(): readonly SearchFilter[];
  /** Actions for an item type, in a collection type when given. */
  itemActions(itemType: string, collectionTypeId?: string): readonly ItemAction[];
  exportSections(): readonly ExportSection[];
  /** Panels on Add an item, in order. Each says which item and collection types it's for. */
  draftPanels(): readonly DraftPanel[];
};

const byOrder = (a: { order?: number }, b: { order?: number }) =>
  (a.order ?? 0) - (b.order ?? 0);

export function createRegistry(): Registry {
  const addons: string[] = [];
  const nav: NavEntry[] = [];
  const panels: ItemDetailPanel[] = [];
  const extraStatuses: ExtraStatus[] = [];
  const filters: SearchFilter[] = [];
  const actions: ItemAction[] = [];
  const exports: ExportSection[] = [];
  const drafts: DraftPanel[] = [];

  const statuses = (): StatusOption[] => [...coreStatuses, ...extraStatuses];

  return {
    register(addon, prepared) {
      if (addons.includes(addon.key)) {
        throw new Error(`Add-on "${addon.key}" is already registered.`);
      }
      addons.push(addon.key);
      addon.register({
        addNavEntry: (entry) => nav.push(entry),
        addItemDetailPanel: (panel) => panels.push(panel),
        addStatus: (status) => {
          if (statuses().some((s) => s.value === status.value)) {
            throw new Error(`Status "${status.value}" already exists.`);
          }
          extraStatuses.push(status);
        },
        addSearchFilter: (filter) => filters.push(filter),
        addItemAction: (action) => actions.push(action),
        addExportSection: (section) => exports.push(section),
        addDraftPanel: (panel) => drafts.push(panel),
      }, prepared);
    },
    addonKeys: () => [...addons],
    navEntries: () => [...nav].sort(byOrder),
    itemDetailPanels: () => [...panels].sort(byOrder),
    statuses,
    displayStatus(value) {
      const all = statuses();
      return (
        all.find((s) => s.value === value) ??
        all.find((s) => s.value === defaultStatus)!
      );
    },
    searchFilters: () => [...filters],
    itemActions: (itemType, collectionTypeId) =>
      actions.filter(
        (a) =>
          (!a.itemTypes || a.itemTypes.includes(itemType)) &&
          (!a.collectionTypeIds || (collectionTypeId !== undefined && a.collectionTypeIds.includes(collectionTypeId))),
      ),
    exportSections: () => [...exports],
    draftPanels: () => [...drafts].sort(byOrder),
  };
}
