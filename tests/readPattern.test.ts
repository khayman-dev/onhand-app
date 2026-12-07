import { describe, expect, it } from "vitest";
import { startPatternRead, startWebsiteRead, waitForPatternRead, websiteEndpoint } from "@/core/capture/readPattern";

const read = { proposal: { values: [], notes: "", charts: {}, toCheck: [] }, lists: {}, seconds: 50 };
const json = (body: unknown, status = 200) => Response.json(body, { status });

/** A fetcher that answers each call from a list, and records the calls. */
function script(...answers: (Response | "offline")[]) {
  const calls: string[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${url}`);
    const next = answers.shift();
    if (!next || next === "offline") throw new TypeError("Failed to fetch");
    return next;
  }) as typeof fetch;
  return { fetcher, calls };
}
const noWait = async () => {};
const photo = new Blob(["jpeg"], { type: "image/jpeg" });

describe("startPatternRead", () => {
  it("starts the read, then checks back until it's done, through sleep and lost connections", async () => {
    let started: string | null = null;
    const { fetcher, calls } = script(json({ job: "job-1" }, 202), "offline", json({ status: "running" }, 202), json(read));
    const outcome = await startPatternRead([photo], { fetcher, wait: noWait, onStarted: (j) => (started = j) });
    expect(outcome).toEqual({ ok: true, read });
    expect(started).toBe("job-1");
    expect(calls).toEqual([
      "POST /api/sleeve/read",
      "GET /api/sleeve/read?job=job-1",
      "GET /api/sleeve/read?job=job-1",
      "GET /api/sleeve/read?job=job-1",
    ]);
  });

  it("takes a read answered at once, when the server couldn't record a job", async () => {
    const { fetcher } = script(json(read));
    expect(await startPatternRead([photo], { fetcher, wait: noWait })).toEqual({ ok: true, read });
  });

  it("says so when the photos couldn't be sent at all", async () => {
    const { fetcher } = script("offline");
    expect(await startPatternRead([photo], { fetcher, wait: noWait })).toMatchObject({ ok: false, failure: { kind: "offline" } });
  });

  it("passes on a refusal before the read starts, such as the monthly limit", async () => {
    const { fetcher } = script(json({ error: { kind: "limit", message: "Limit reached." } }, 429));
    expect(await startPatternRead([photo], { fetcher, wait: noWait })).toEqual({ ok: false, failure: { kind: "limit", message: "Limit reached." } });
  });
});

describe("waitForPatternRead", () => {
  it("passes on a failed read's reason", async () => {
    const { fetcher } = script(json({ error: { kind: "unreadable", message: "Try clearer photos." } }, 422));
    expect(await waitForPatternRead("job-1", { fetcher, wait: noWait })).toEqual({
      ok: false,
      failure: { kind: "unreadable", message: "Try clearer photos." },
    });
  });

  it("gives up after a long time, without treating a missed check as failure", async () => {
    let time = 0;
    const fetcher = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;
    const outcome = await waitForPatternRead("job-1", {
      fetcher,
      now: () => time,
      wait: async (ms) => {
        time += ms;
      },
    });
    expect(outcome).toMatchObject({ ok: false, failure: { kind: "unavailable" } });
    expect(time).toBeGreaterThanOrEqual(6 * 60 * 1000);
  });
});

describe("startWebsiteRead (CAP-5)", () => {
  it("sends the address as JSON and checks back on the website read, not the photo read", async () => {
    let sent: RequestInit | undefined;
    const calls: string[] = [];
    const answers = [json({ job: "job-2" }, 202), json(read)];
    const fetcher = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (init?.method === "POST") sent = init;
      return answers.shift()!;
    }) as typeof fetch;
    const outcome = await startWebsiteRead("https://patterns.example.com/sample-top", { fetcher, wait: noWait });
    expect(outcome).toEqual({ ok: true, read });
    expect(JSON.parse(String(sent?.body))).toEqual({ url: "https://patterns.example.com/sample-top" });
    expect(calls).toEqual(["POST /api/website/read", "GET /api/website/read?job=job-2"]);
  });

  it("picks up a started website read on its own endpoint", async () => {
    const { fetcher, calls } = script(json(read));
    await waitForPatternRead("job-3", { fetcher, wait: noWait, endpoint: websiteEndpoint });
    expect(calls).toEqual(["GET /api/website/read?job=job-3"]);
  });
});
