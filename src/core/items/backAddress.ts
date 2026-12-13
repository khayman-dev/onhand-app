/**
 * The screen an item was opened from, passed as `from`, such as a project.
 * Only an address in the app counts, never one on another site.
 */
export function backAddress(from: string | string[] | undefined): string | null {
  if (typeof from !== "string") return null;
  return /^\/[a-z0-9]/i.test(from) && !from.includes("//") && !from.includes("\\") ? from : null;
}
