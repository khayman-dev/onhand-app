import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import type { AttributeDefinition, Lists } from "@/core/attributes/types";
import { collectFetches, type FetchRequest, type FetchResult, type JsonRequest } from "@/core/ai/claude";
import { AiServiceError } from "@/core/ai/errors";
import { chartImages, cleanPatternLink, maxChartImages, readPatternWebsiteWith, withoutCopies } from "@/core/ai/readPatternWebsite";
import { sleevePrompt } from "@/core/ai/readPatternSleeve";

// Sample data only (OSS-3). example.com addresses, made-up patterns.
const def = (d: Partial<AttributeDefinition> & Pick<AttributeDefinition, "key" | "label" | "dataType">): AttributeDefinition => ({
  isMultiValue: false,
  listKey: null,
  allowedUnits: null,
  config: {},
  ...d,
});
const definitions = [
  def({ key: "brand", label: "Brand", dataType: "text" }),
  def({ key: "pattern_number", label: "Pattern number", dataType: "text" }),
  def({ key: "pattern_link", label: "Pattern link", dataType: "url" }),
  def({ key: "views", label: "Views", dataType: "structured", isMultiValue: true }),
  def({ key: "yardage_chart", label: "Yardage chart", dataType: "structured", isMultiValue: true }),
  def({ key: "body_measurement_chart", label: "Body measurement chart", dataType: "structured", isMultiValue: true, config: { measurement_type_list: "measurement_type" } }),
];
const lists: Lists = {
  measurement_type: [{ id: "1", listKey: "measurement_type", value: "bust", label: "Bust", isOwn: false }],
};

const page = { url: "https://patterns.example.com/products/sample-top", title: "Sample Top", kind: "text" as const, data: "Sample Top. Size and fabric charts (PDF)." };
const chart = { url: "https://patterns.example.com/files/sample-top-chart.pdf", title: null, kind: "pdf" as const, data: "JVBERi0=" };
const answer = {
  values: [
    { key: "brand", text: "Sample Patterns" },
    { key: "pattern_number", text: "1001" },
    { key: "pattern_link", text: "https://elsewhere.example.com" },
  ],
  notes: "",
  views: [{ label: "A", name: "Top" }],
  yardage_chart: [{ material: "Fabric", view: "A", fabric_width: '45"', nap: "", size: "8", amount: "1 5/8", unit: "yd" }],
  body_measurement_chart: [{ size: "8", measurement: "Bust", amount: "34", unit: "in" }],
};

function fakes(fetched: Omit<FetchResult, "answer"> & { answer?: string }, reply: unknown = answer, failWithImages = false) {
  const sent: { fetch?: FetchRequest; read?: JsonRequest; reads: JsonRequest[] } = { reads: [] };
  const fetchPages = async (r: FetchRequest): Promise<FetchResult> => {
    sent.fetch = r;
    return { answer: "done", ...fetched };
  };
  const readJson = async (r: JsonRequest) => {
    sent.read = r;
    sent.reads.push(r);
    if (failWithImages && (r.imageUrls ?? []).length > 0) throw new AiServiceError("unreadable", "A picture couldn't be fetched.");
    return reply;
  };
  return { sent, fetchPages, readJson };
}

describe("cleanPatternLink", () => {
  it("removes tracking parameters and the #fragment, keeping the rest", () => {
    expect(cleanPatternLink("https://patterns.example.com/products/sample-top?srsltid=AbC123&variant=7&utm_source=x#reviews")).toBe(
      "https://patterns.example.com/products/sample-top?variant=7",
    );
  });

  it("removes shop search and recommendation parameters, such as Shopify's", () => {
    const shared =
      "https://patterns.example.com/products/sample-sweater?_pos=1&_psq=Sample&_psid=b75a2781c&_ss=e&_su_rec=" +
      "x".repeat(600) +
      "&_su_rec_id=affdc232-1796611958&pr_rec_id=9&pr_seq=uniform";
    expect(cleanPatternLink(shared)).toBe("https://patterns.example.com/products/sample-sweater");
  });

  it("drops the whole query when the address is still too long to fetch", () => {
    const long = `https://patterns.example.com/products/sample-top?variant=7&note=${"y".repeat(300)}`;
    expect(cleanPatternLink(long)).toBe("https://patterns.example.com/products/sample-top");
  });

  it("adds https to an address typed without it", () => {
    expect(cleanPatternLink("patterns.example.com/sample-top")).toBe("https://patterns.example.com/sample-top");
  });

  it("refuses anything that isn't a web address", () => {
    expect(cleanPatternLink("not a link")).toBeNull();
    expect(cleanPatternLink("ftp://patterns.example.com/file")).toBeNull();
    expect(cleanPatternLink("javascript:alert(1)")).toBeNull();
    expect(cleanPatternLink("")).toBeNull();
  });
});

describe("readPatternWebsiteWith (CAP-5)", () => {
  it("fetches from the cleaned link, then reads the page and chart PDF as documents", async () => {
    const { sent, fetchPages, readJson } = fakes({ pages: [page, chart], failures: [] });
    await readPatternWebsiteWith(fetchPages, readJson, { url: "https://patterns.example.com/products/sample-top?gclid=1", definitions, lists });
    expect(sent.fetch?.input).toBe("The pattern's page: https://patterns.example.com/products/sample-top");
    expect(sent.fetch?.system).toContain("fetch only the imperial one");
    expect(sent.fetch?.system).toContain("links to an English version");
    expect(sent.read?.system).toContain("read the English one");
    expect(sent.read?.documents).toEqual([page, chart]);
    expect(sent.read?.kind).toBe("sleeve");
    expect(sent.read?.system).toContain("from its website");
    expect(sent.read?.system).toContain("Ignore other patterns");
  });

  it("gives the same proposal as a sleeve read, with the cleaned link as the Pattern link", async () => {
    const { fetchPages, readJson } = fakes({ pages: [page, chart], failures: [] });
    const result = await readPatternWebsiteWith(fetchPages, readJson, { url: "patterns.example.com/products/sample-top", definitions, lists });
    expect(result.values.map((v) => [v.key, v.value])).toEqual([
      ["brand", "Sample Patterns"],
      ["pattern_number", "1001"],
      ["pattern_link", "https://patterns.example.com/products/sample-top"],
    ]);
    expect(result.link).toBe("https://patterns.example.com/products/sample-top");
    expect(result.pagesRead).toEqual([page.url, chart.url]);
    expect(result.charts.yardage_chart[0]).toMatchObject({ size: "8", amount: 1.625, fabric_width: { amount: 45 } });
    expect(result.charts.body_measurement_chart[0]).toMatchObject({ measurement_type: "bust", amount: 34 });
    expect(result.toCheck).toEqual([]);
  });

  it("doesn't ask the model for the Pattern link", async () => {
    const { sent, fetchPages, readJson } = fakes({ pages: [page], failures: [] });
    await readPatternWebsiteWith(fetchPages, readJson, { url: page.url, definitions, lists });
    expect(sent.read?.system).not.toContain("pattern_link");
  });

  it("says which charts weren't found and which linked pages couldn't be read (CAP-7)", async () => {
    const { fetchPages, readJson } = fakes(
      { pages: [page], failures: [{ url: chart.url, code: "url_not_accessible" }] },
      { values: [{ key: "brand", text: "Sample Patterns" }], notes: "" },
    );
    const result = await readPatternWebsiteWith(fetchPages, readJson, { url: page.url, definitions, lists });
    expect(result.toCheck).toEqual([
      "No yardage chart was found on the website. Add photos of the chart, or check the pattern's size chart link.",
      "No body measurement chart was found on the website. Add photos of the chart, or check the pattern's size chart link.",
      `A linked page couldn't be read: ${chart.url}`,
    ]);
  });

  it("fails as unreadable when nothing could be fetched, without a read", async () => {
    const { sent, fetchPages, readJson } = fakes({ pages: [], failures: [{ url: page.url, code: "url_not_accessible" }] });
    const read = readPatternWebsiteWith(fetchPages, readJson, { url: page.url, definitions, lists });
    await expect(read).rejects.toBeInstanceOf(AiServiceError);
    await expect(read).rejects.toMatchObject({ kind: "unreadable" });
    expect(sent.read).toBeUndefined();
  });

  it("refuses an address that isn't a web address before fetching anything", async () => {
    const { sent, fetchPages, readJson } = fakes({ pages: [page], failures: [] });
    await expect(readPatternWebsiteWith(fetchPages, readJson, { url: "not a link", definitions, lists })).rejects.toMatchObject({ kind: "unreadable" });
    expect(sent.fetch).toBeUndefined();
  });
});

// A made-up product page with a photo gallery. The second and third pictures are charts.
const gallery = {
  ...page,
  data: [
    "Sample Blouse",
    "![Sample Blouse on a model](//patterns.example.com/cdn/shop/files/blouse-model.jpg?v=1)",
    "![Size chart](//patterns.example.com/cdn/shop/files/blouse-sizes.png?v=2&width=1200)",
    "![](https://cdn.example.com/files/blouse-fabric.png)",
  ].join("\n"),
};

describe("chart pictures", () => {
  it("lists the fetch step's chart picture addresses that are written in the page, as full addresses", () => {
    const listed = [
      "IMAGE: //patterns.example.com/cdn/shop/files/blouse-sizes.png?v=2&width=1200",
      "- IMAGE: https://cdn.example.com/files/blouse-fabric.png",
      "IMAGE: https://cdn.example.com/files/made-up.png",
      "IMAGE: https://cdn.example.com/files/blouse-fabric.png",
      "done",
    ].join("\n");
    expect(chartImages(listed, [gallery])).toEqual([
      "https://patterns.example.com/cdn/shop/files/blouse-sizes.png?v=2&width=1200",
      "https://cdn.example.com/files/blouse-fabric.png",
    ]);
  });

  it("keeps an address the page writes with &amp;", () => {
    const html = { ...page, data: '<img src="https://cdn.example.com/chart.png?v=1&amp;width=800">' };
    expect(chartImages("IMAGE: https://cdn.example.com/chart.png?v=1&width=800", [html])).toEqual([
      "https://cdn.example.com/chart.png?v=1&width=800",
    ]);
  });

  it(`looks at no more than ${maxChartImages} pictures`, () => {
    const many = Array.from({ length: 10 }, (_, i) => `https://cdn.example.com/p${i}.png`);
    const listed = many.map((u) => `IMAGE: ${u}`).join("\n");
    expect(chartImages(listed, [{ ...page, data: many.join(" ") }])).toHaveLength(maxChartImages);
  });

  it("asks the fetch step to list chart pictures, and passes them to the read by address", async () => {
    const { sent, fetchPages, readJson } = fakes({
      pages: [gallery],
      failures: [],
      answer: "IMAGE: https://cdn.example.com/files/blouse-fabric.png\ndone",
    });
    const result = await readPatternWebsiteWith(fetchPages, readJson, { url: page.url, definitions, lists });
    expect(sent.fetch?.system).toContain("IMAGE: ");
    expect(sent.read?.imageUrls).toEqual(["https://cdn.example.com/files/blouse-fabric.png"]);
    expect(sent.read?.input).toContain("pictures");
    expect(result.imagesRead).toEqual(["https://cdn.example.com/files/blouse-fabric.png"]);
  });

  it("reads again without pictures when a picture can't be fetched, and says so", async () => {
    const { sent, fetchPages, readJson } = fakes(
      { pages: [gallery], failures: [], answer: "IMAGE: https://cdn.example.com/files/blouse-fabric.png" },
      answer,
      true,
    );
    const result = await readPatternWebsiteWith(fetchPages, readJson, { url: page.url, definitions, lists });
    expect(sent.reads.map((r) => r.imageUrls)).toEqual([["https://cdn.example.com/files/blouse-fabric.png"], []]);
    expect(result.imagesRead).toEqual([]);
    expect(result.toCheck).toContain("The chart pictures on the website couldn't be read. Add photos of the charts if any are missing.");
  });
});

describe("the read's instructions", () => {
  it("read pictures from the website, English only, and the unit amounts are really in", () => {
    const prompt = sleevePrompt([], lists, "website");
    expect(prompt).toContain("Read the charts in them");
    expect(prompt).toContain("read only the English one");
    expect(prompt).toContain("never centimeters");
    expect(prompt).toContain("the pattern's own sizes");
    expect(prompt).toContain("down to the bottom of the chart");
    expect(prompt).toContain("a group of sizes");
  });

  it("keep the photo instructions for photos", () => {
    expect(sleevePrompt([], lists)).toContain("from photos");
    expect(sleevePrompt([], lists)).not.toContain("from its website");
  });
});

describe("collectFetches", () => {
  it("keeps fetched pages and PDFs, and failed fetches with their address", () => {
    const content = [
      { type: "server_tool_use", id: "t1", name: "web_fetch", input: { url: page.url } },
      { type: "web_fetch_tool_result", tool_use_id: "t1", content: { type: "web_fetch_result", url: page.url, retrieved_at: null, content: { type: "document", title: "Sample Top", citations: null, source: { type: "text", media_type: "text/plain", data: page.data } } } },
      { type: "server_tool_use", id: "t2", name: "web_fetch", input: { url: chart.url } },
      { type: "web_fetch_tool_result", tool_use_id: "t2", content: { type: "web_fetch_result", url: chart.url, retrieved_at: null, content: { type: "document", title: null, citations: null, source: { type: "base64", media_type: "application/pdf", data: chart.data } } } },
      { type: "server_tool_use", id: "t3", name: "web_fetch", input: { url: "https://patterns.example.com/blocked" } },
      { type: "web_fetch_tool_result", tool_use_id: "t3", content: { type: "web_fetch_tool_result_error", error_code: "url_not_accessible" } },
      { type: "text", text: "done", citations: null },
    ] as unknown as Anthropic.Beta.BetaContentBlock[];
    const result: FetchResult = { pages: [], failures: [], answer: "" };
    collectFetches(content, new Map(), result);
    expect(result.pages).toEqual([page, chart]);
    expect(result.failures).toEqual([{ url: "https://patterns.example.com/blocked", code: "url_not_accessible" }]);
  });
});

describe("withoutCopies", () => {
  it("reads a chart PDF linked from two addresses only once", () => {
    const copy = { ...chart, url: "https://old.example.com/uploads/2022/11/Sample-Top-Chart.pdf", data: "JVBERi0xLjc=" };
    const renamed = { ...chart, url: "https://patterns.example.com/files/sample-top-chart.pdf?v=2" };
    expect(withoutCopies([page, chart, { ...copy, url: copy.url.replace("Sample-Top-Chart", "sample-top-chart") }, renamed])).toEqual([page, chart]);
  });

  it("drops a page fetched twice, and keeps different pages and PDFs", () => {
    const other = { ...chart, url: "https://patterns.example.com/files/sample-top-metric.pdf", data: "JVBERi0yLjA=" };
    expect(withoutCopies([page, { ...page }, chart, other])).toEqual([page, chart, other]);
  });
});
