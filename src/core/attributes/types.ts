/** An attribute of an item type, from attribute_definitions (ARCH-1, ARCH-2). */
export type AttributeDefinition = {
  key: string;
  label: string;
  dataType: "text" | "list" | "number" | "measurement" | "date" | "url" | "structured";
  isMultiValue: boolean;
  listKey: string | null;
  allowedUnits: string[] | null;
  config: Record<string, unknown>;
};

/** One value in a list: a starting value, or one the user added (STASH-3). */
export type ListValue = {
  id: string;
  listKey: string;
  value: string;
  label: string;
  isOwn: boolean;
  /** Other names that mean this value, such as "Hips" for Hip. Used when reading pattern charts. */
  aliases?: string[];
  /** A short description, such as how to take a body measurement. */
  description?: string | null;
};

/** Lists by list key, in display order. */
export type Lists = Record<string, ListValue[]>;
