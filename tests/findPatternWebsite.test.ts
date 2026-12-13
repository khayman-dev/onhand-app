import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { collectSearches, type SearchRequest, type SearchResult } from "@/core/ai/claude";
import { findPatternWebsiteWith, proposedLinks, searchRequest, searchTerms } from "@/core/ai/findPatternWebsite";
import { AiServiceError } from "@/core/ai/errors";
import { findWebsite } from "@/core/capture/findWebsite";

// Finding a pattern's website from its brand, name, and number (CAP-11,
// decision 0018). Sample data only (OSS-3).

const results = [
  { url: "https://patterns.example.com/products/hansie-3185?srsltid=abc123", title: "Hansie 3185 – Sample Patterns" },
  { url: "https://patterns.example.com/products/hansie-3185-bonus", title: "Hansie 3185-BONUS" },
  { url: "https://shop.example.net/sample-patterns-hansie?utm_source=search", title: "Sample Patterns Hansie | Fabric Shop" },
];

describe("searchTerms", () => {
  it("puts the brand, name, and number in one search", () => {
    expect(searchTerms({ brand: "Sample Patterns", name: "Hansie", number: "3185" })).toBe("Sample Patterns Hansie 3185");
  });

  it("doesn't repeat a number the name already has, and tidies spaces", () => {
    expect(searchTerms({ brand: " Sample  Patterns ", name: "Hansie 3185", number: "3185" })).toBe("Sample Patterns Hansie 3185");
  });

  it("works with a name or a number, but needs a brand", () => {
    expect(searchTerms({ brand: "Sample Patterns", name: null, number: "3185" })).toBe("Sample Patterns 3185");
    expect(searchTerms({ brand: "Sample Patterns", name: "Hansie", number: null })).toBe("Sample Patterns Hansie");
    expect(searchTerms({ brand: null, name: "Hansie", number: "3185" })).toBeNull();
    expect(searchTerms({ brand: "Sample Patterns", name: " ", number: null })).toBeNull();
  });
});

describe("searchRequest", () => {
  it("sends only the pattern's details, and asks for the exact pattern on the brand's own site", () => {
    const request = searchRequest("Sample Patterns Hansie 3185");
    expect(request.input).toBe("The pattern: Sample Patterns Hansie 3185");
    expect(request.system).toContain("3185-BONUS");
    expect(request.system).toContain("LINK: ");
    expect(request.maxSearches).toBe(3);
  });
});

describe("proposedLinks", () => {
  it("keeps the links the answer lists, best first, without tracking parameters", () => {
    const answer = [
      "The publisher's page:",
      "LINK: https://patterns.example.com/products/hansie-3185?srsltid=abc123",
      "- LINK: https://shop.example.net/sample-patterns-hansie?utm_source=search",
    ].join("\n");
    expect(proposedLinks({ results, failures: [], answer })).toEqual([
      { url: "https://patterns.example.com/products/hansie-3185", title: "Hansie 3185 – Sample Patterns" },
      { url: "https://shop.example.net/sample-patterns-hansie", title: "Sample Patterns Hansie | Fabric Shop" },
    ]);
  });

  it("leaves out a link the search didn't find, so a made-up address is never proposed", () => {
    const answer = "LINK: https://patterns.example.com/products/hansie\nLINK: https://patterns.example.com/products/hansie-3185";
    expect(proposedLinks({ results, failures: [], answer }).map((l) => l.url)).toEqual([
      "https://patterns.example.com/products/hansie-3185",
    ]);
  });

  it("lists each page once, and at most three", () => {
    const more = [...results, { url: "https://other.example.org/hansie", title: "Hansie" }];
    const answer = [
      "LINK: https://patterns.example.com/products/hansie-3185",
      "LINK: https://patterns.example.com/products/hansie-3185?srsltid=abc123",
      "LINK: https://patterns.example.com/products/hansie-3185-bonus",
      "LINK: https://shop.example.net/sample-patterns-hansie",
      "LINK: https://other.example.org/hansie",
    ].join("\n");
    expect(proposedLinks({ results: more, failures: [], answer }).map((l) => l.url)).toEqual([
      "https://patterns.example.com/products/hansie-3185",
      "https://patterns.example.com/products/hansie-3185-bonus",
      "https://shop.example.net/sample-patterns-hansie",
    ]);
  });

  it("proposes nothing when the answer is NONE", () => {
    expect(proposedLinks({ results, failures: [], answer: "NONE" })).toEqual([]);
  });
});

describe("findPatternWebsiteWith", () => {
  const searchWith = (found: SearchResult) => {
    const asked: SearchRequest[] = [];
    const search = async (request: SearchRequest) => {
      asked.push(request);
      return found;
    };
    return { search, asked };
  };

  it("proposes the likeliest page and the others", async () => {
    const { search, asked } = searchWith({
      results,
      failures: [],
      answer: "LINK: https://patterns.example.com/products/hansie-3185?srsltid=abc123\nLINK: https://shop.example.net/sample-patterns-hansie",
    });
    const proposal = await findPatternWebsiteWith(search, { brand: "Sample Patterns", name: "Hansie", number: "3185" });
    expect(asked[0].input).toBe("The pattern: Sample Patterns Hansie 3185");
    expect(proposal.link?.url).toBe("https://patterns.example.com/products/hansie-3185");
    expect(proposal.others.map((l) => l.url)).toEqual(["https://shop.example.net/sample-patterns-hansie"]);
    expect(proposal.searchedFor).toBe("Sample Patterns Hansie 3185");
  });

  it("says so when nothing was found", async () => {
    const { search } = searchWith({ results, failures: [], answer: "NONE" });
    const proposal = await findPatternWebsiteWith(search, { brand: "Sample Patterns", name: "Hansie", number: null });
    expect(proposal).toEqual({ link: null, others: [], searchedFor: "Sample Patterns Hansie" });
  });

  it("doesn't search without a brand and a name or number", async () => {
    const { search, asked } = searchWith({ results: [], failures: [], answer: "" });
    await expect(findPatternWebsiteWith(search, { brand: null, name: "Hansie", number: null })).rejects.toMatchObject({ kind: "unreadable" });
    expect(asked).toEqual([]);
  });

  it("fails as unavailable when every search failed", async () => {
    const { search } = searchWith({ results: [], failures: ["too_many_requests"], answer: "" });
    const failed = findPatternWebsiteWith(search, { brand: "Sample Patterns", name: "Hansie", number: null });
    await expect(failed).rejects.toBeInstanceOf(AiServiceError);
    await expect(failed).rejects.toMatchObject({ kind: "unavailable" });
  });
});

describe("collectSearches", () => {
  it("collects the pages found and the failed searches", () => {
    const content = [
      {
        type: "web_search_tool_result",
        tool_use_id: "s1",
        content: [{ type: "web_search_result", url: results[0].url, title: results[0].title, encrypted_content: "x", page_age: null }],
      },
      { type: "web_search_tool_result", tool_use_id: "s2", content: { type: "web_search_tool_result_error", error_code: "unavailable" } },
      { type: "text", text: "LINK: x" },
    ] as unknown as Anthropic.Beta.BetaContentBlock[];
    const result: SearchResult = { results: [], failures: [], answer: "" };
    collectSearches(content, result);
    expect(result).toEqual({ results: [results[0]], failures: ["unavailable"], answer: "" });
  });
});

describe("findWebsite (the screen's side)", () => {
  const respond = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

  it("returns the proposal", async () => {
    const proposal = { link: null, others: [], searchedFor: "Sample Patterns Hansie" };
    const outcome = await findWebsite({ brand: "Sample Patterns", name: "Hansie", number: null }, respond(200, { proposal, seconds: 12 }));
    expect(outcome).toEqual({ ok: true, search: { proposal, seconds: 12 } });
  });

  it("returns the server's reason when it fails, and says so when offline", async () => {
    const limit = await findWebsite({ brand: "B", name: "N", number: null }, respond(429, { error: { kind: "limit", message: "Monthly limit reached." } }));
    expect(limit).toEqual({ ok: false, failure: { kind: "limit", message: "Monthly limit reached." } });
    const offline = await findWebsite({ brand: "B", name: "N", number: null }, (async () => {
      throw new TypeError("offline");
    }) as typeof fetch);
    expect(offline).toMatchObject({ ok: false, failure: { kind: "offline" } });
  });
});
