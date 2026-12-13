import Anthropic from "@anthropic-ai/sdk";
import { aiModels, extractionEffort, fetchEffort, searchEffort, sleeveEffort } from "./models";
import { AiServiceError, assertServer, requireKey } from "./errors";

/**
 * Claude adapter: reads text (and, from M3, photos) into structured data.
 * Only this file knows Claude is used.
 */

let client: Anthropic | undefined;
function getClient(): Anthropic {
  assertServer();
  client ??= new Anthropic({ apiKey: requireKey("ANTHROPIC_API_KEY") });
  return client;
}

export type JsonRequest = {
  /** Instructions that stay the same between calls. */
  system: string;
  /** The text to read, such as a transcript. */
  input: string;
  /** The JSON schema the answer must follow. */
  schema: Record<string, unknown>;
  /** Photos to read, such as a pattern sleeve's front and back, as JPEG bytes. */
  images?: Uint8Array[];
  /** Pages fetched from a pattern's website, read like photos (CAP-5). */
  documents?: FetchedPage[];
  /** Pictures on a pattern's website, such as chart images, by address. The provider fetches them. */
  imageUrls?: string[];
  /** "sleeve" thinks harder and allows a longer answer, for whole charts. */
  kind?: "text" | "sleeve";
};

/** Asks Claude for an answer that follows the schema, and returns it parsed. */
export async function jsonFromClaude(request: JsonRequest): Promise<unknown> {
  const sleeve = request.kind === "sleeve";
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...(request.documents ?? []).map(documentBlock),
    ...(request.imageUrls ?? []).map(
      (url): Anthropic.Beta.BetaImageBlockParam => ({ type: "image", source: { type: "url", url } }),
    ),
    ...(request.images ?? []).map(
      (bytes): Anthropic.Beta.BetaImageBlockParam => ({
        type: "image",
        source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(bytes).toString("base64") },
      }),
    ),
    { type: "text", text: request.input },
  ];
  let response: Anthropic.Beta.BetaMessage;
  try {
    // Streamed, so a long answer such as a whole chart doesn't hit a time limit.
    response = await getClient()
      .beta.messages.stream({
        model: aiModels.extraction,
        max_tokens: sleeve ? 64000 : 16000,
        // If the model declines, the API retries on a fallback model in the same call.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: {
          effort: sleeve ? sleeveEffort : extractionEffort,
          format: { type: "json_schema", schema: request.schema },
        },
        system: request.system,
        messages: [{ role: "user", content }],
      })
      .finalMessage();
  } catch (error) {
    throw toAiError(error);
  }

  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") {
    throw new AiServiceError("unreadable", `The description couldn't be read (${response.stop_reason}).`);
  }
  const text = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")?.text;
  if (!text) throw new AiServiceError("unreadable", "The description couldn't be read (no answer).");
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new AiServiceError("unreadable", "The description couldn't be read (bad answer).", { cause: error });
  }
}

/** A page or PDF fetched from a website, as the reading service returned it. */
export type FetchedPage = {
  url: string;
  title: string | null;
  /** Text for a web page, base64 for a PDF. */
  kind: "text" | "pdf";
  data: string;
};

export type FetchRequest = {
  /** Instructions for what to fetch. */
  system: string;
  /** The request, including the address to start from. Only addresses here, or in fetched pages, can be fetched. */
  input: string;
  /** The most pages and PDFs one read fetches. */
  maxFetches: number;
};

export type FetchResult = {
  pages: FetchedPage[];
  /** Fetches that failed, such as a page the site wouldn't serve. */
  failures: { url: string | null; code: string }[];
  /** What the fetch step answered when it was done, such as a list of chart picture addresses. */
  answer: string;
};

/**
 * Fetches web pages and PDFs with the Claude API's web fetch tool, on the
 * provider's side: the app's server doesn't fetch pages (decision 0018).
 * Returns what was fetched, for a read with jsonFromClaude.
 */
export async function fetchPagesWithClaude(request: FetchRequest): Promise<FetchResult> {
  const tool: Anthropic.Beta.BetaWebFetchTool20260318 = {
    type: "web_fetch_20260318",
    name: "web_fetch",
    max_uses: request.maxFetches,
    // Results come back as blocks here, not only inside the tool's own filtering code.
    allowed_callers: ["direct"],
  };
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: request.input }];
  const result: FetchResult = { pages: [], failures: [], answer: "" };
  const urls = new Map<string, string | null>();

  // A long turn can pause; send it back to continue, a few times at most.
  for (let turn = 0; turn < 4; turn++) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await getClient()
        .beta.messages.stream({
          model: aiModels.extraction,
          max_tokens: 16000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: fetchEffort },
          system: request.system,
          tools: [tool],
          messages,
        })
        .finalMessage();
    } catch (error) {
      throw toAiError(error);
    }
    collectFetches(response.content, urls, result);
    for (const block of response.content) if (block.type === "text") result.answer += `${block.text}\n`;
    if (response.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: response.content });
  }
  return result;
}

/** Adds the fetched pages and failed fetches in a response to the result. */
export function collectFetches(
  content: Anthropic.Beta.BetaContentBlock[],
  urls: Map<string, string | null>,
  result: FetchResult,
): void {
  for (const block of content) {
    if (block.type === "server_tool_use" && block.name === "web_fetch") {
      const input = block.input as { url?: unknown };
      urls.set(block.id, typeof input.url === "string" ? input.url : null);
    }
    if (block.type !== "web_fetch_tool_result") continue;
    const fetched = block.content;
    if (fetched.type === "web_fetch_tool_result_error") {
      result.failures.push({ url: urls.get(block.tool_use_id) ?? null, code: fetched.error_code });
      continue;
    }
    const source = fetched.content.source;
    result.pages.push({
      url: fetched.url,
      title: fetched.content.title,
      kind: source.type === "base64" ? "pdf" : "text",
      data: source.data,
    });
  }
}

export type SearchRequest = {
  /** Instructions for what to search for and how to answer. */
  system: string;
  /** The request, such as the pattern's brand, name, and number. */
  input: string;
  /** The most searches one request runs. */
  maxSearches: number;
};

export type SearchResult = {
  /** Every page the searches found, in the order found. */
  results: { url: string; title: string }[];
  /** Searches that failed, by error code. */
  failures: string[];
  /** What the model answered when it was done, such as a list of links. */
  answer: string;
};

/**
 * Searches the web with the Claude API's web search tool, on the provider's
 * side (decision 0018). The answer is plain text: search citations don't go
 * with structured output, so the caller reads the answer's lines itself.
 */
export async function searchWithClaude(request: SearchRequest): Promise<SearchResult> {
  const tool: Anthropic.Beta.BetaWebSearchTool20260318 = {
    type: "web_search_20260318",
    name: "web_search",
    max_uses: request.maxSearches,
    // Results come back as blocks here, so the links can be checked against them.
    allowed_callers: ["direct"],
  };
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: request.input }];
  const result: SearchResult = { results: [], failures: [], answer: "" };

  // A long turn can pause; send it back to continue, a few times at most.
  for (let turn = 0; turn < 4; turn++) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await getClient()
        .beta.messages.stream({
          model: aiModels.extraction,
          max_tokens: 16000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: searchEffort },
          system: request.system,
          tools: [tool],
          messages,
        })
        .finalMessage();
    } catch (error) {
      throw toAiError(error);
    }
    if (response.stop_reason === "refusal") throw new AiServiceError("unreadable", "The search couldn't be run (refusal).");
    collectSearches(response.content, result);
    for (const block of response.content) if (block.type === "text") result.answer += `${block.text}\n`;
    if (response.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: response.content });
  }
  return result;
}

/** Adds the pages found and failed searches in a response to the result. */
export function collectSearches(content: Anthropic.Beta.BetaContentBlock[], result: SearchResult): void {
  for (const block of content) {
    if (block.type !== "web_search_tool_result") continue;
    if (!Array.isArray(block.content)) {
      result.failures.push(block.content.error_code);
      continue;
    }
    for (const found of block.content) result.results.push({ url: found.url, title: found.title });
  }
}

function documentBlock(page: FetchedPage): Anthropic.Beta.BetaRequestDocumentBlock {
  return page.kind === "pdf"
    ? { type: "document", title: page.url, source: { type: "base64", media_type: "application/pdf", data: page.data } }
    : { type: "document", title: page.url, source: { type: "text", media_type: "text/plain", data: page.data } };
}

function toAiError(error: unknown): AiServiceError {
  if (error instanceof AiServiceError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new AiServiceError("not_configured", "The reading service rejected the API key.", { cause: error });
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new AiServiceError("unreadable", "The reading service couldn't use this input.", { cause: error });
  }
  return new AiServiceError("unavailable", "The reading service couldn't be reached.", { cause: error });
}
