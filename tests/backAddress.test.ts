import { describe, expect, it } from "vitest";
import { backAddress } from "@/core/items/backAddress";

describe("backAddress", () => {
  it("goes back to a screen in the app", () => {
    expect(backAddress("/projects/0b6f3c1e-0000-4000-8000-000000000001")).toBe("/projects/0b6f3c1e-0000-4000-8000-000000000001");
  });

  it("ignores anything else, so a link can't send you to another site", () => {
    for (const from of [undefined, ["/a", "/b"], "", "/", "https://example.com", "//example.com", "/\\example.com", "/a//example.com", "javascript:alert(1)"]) {
      expect(backAddress(from)).toBeNull();
    }
  });
});
