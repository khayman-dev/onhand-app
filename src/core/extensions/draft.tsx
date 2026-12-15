"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * The item being added on Add an item, before it's saved, for the panels
 * add-ons show there (MATCH-4). The details are as the user has them now,
 * including any not reviewed yet; nothing here is saved.
 */
export type DraftItem = {
  /** The item type's key, such as fabric or pattern. */
  itemTypeKey: string;
  collectionTypeId: string;
  /** The details so far, in the shape they're saved in. */
  attributes: Record<string, unknown>;
};

/**
 * A draft panel, as Add an item receives it from the server: who it's for,
 * and the panel itself, ready to show. Component types can't be sent from
 * the server to the browser, but elements of client components can.
 */
export type DraftPanelSlot = {
  key: string;
  itemTypes?: readonly string[];
  collectionTypeIds?: readonly string[];
  element: ReactNode;
};

/** The panels for an item type in a collection type. */
export function draftPanelsFor(slots: readonly DraftPanelSlot[], itemTypeKey: string, collectionTypeId: string): DraftPanelSlot[] {
  return slots.filter(
    (s) => (!s.itemTypes || s.itemTypes.includes(itemTypeKey)) && (!s.collectionTypeIds || s.collectionTypeIds.includes(collectionTypeId)),
  );
}

const DraftItemContext = createContext<DraftItem | null>(null);

export function DraftItemProvider({ item, children }: { item: DraftItem; children: ReactNode }) {
  return <DraftItemContext.Provider value={item}>{children}</DraftItemContext.Provider>;
}

/** The unsaved item on Add an item. Null outside it. */
export function useDraftItem(): DraftItem | null {
  return useContext(DraftItemContext);
}
