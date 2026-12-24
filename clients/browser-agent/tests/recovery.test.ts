import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { complete, streamComplete } from "../src/agent.js";
import { runWithTools } from "../src/tools.js";
import type { AgentConfig } from "../src/types.js";

const RETIRED = "gemini-2.0-flash";
const cfg: AgentConfig = {
  providers: [{ provider: "gemini", model: RETIRED, apiKeys: ["k"] }],
  ollamaUrl: "",
};
const reply = (parts: unknown[]) => ({ candidates: [{ content: { parts }, finishReason: "STOP" }] });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const originalFetch = globalThis.fetch;
let offered: string[];
let dead: string[];
let answers: Response[];
let requests: string[];

beforeEach(() => {
  offered = ["gemini-3-flash"];
  dead = [RETIRED];
  answers = [];
  requests = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    requests.push(url.replace(/^.*\/v1beta\//, "").replace(/[:?].*$/, ""));
    if (url.includes("/models?")) {
      return json({ models: offered.map((id) => ({ name: `models/${id}`, supportedGenerationMethods: ["generateContent"] })) });
    }
    if (dead.some((id) => url.includes(`${id}:`))) return json({ error: { message: "model is no longer available" } }, 404);
    return answers.shift()!;
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("a retired model", () => {
  it("is replaced and reported by complete()", async () => {
    answers = [json(reply([{ text: "hi" }]))];
    const onModelReplaced = vi.fn();

    await expect(complete(cfg, "hello", { onModelReplaced })).resolves.toBe("hi");

    expect(onModelReplaced).toHaveBeenCalledExactlyOnceWith({ provider: "gemini", from: RETIRED, to: "gemini-3-flash" });
  });

  it("is replaced before anything streams", async () => {
    answers = [new Response(`data: ${JSON.stringify(reply([{ text: "hi" }]))}\n`)];
    const onChunk = vi.fn();

    await expect(streamComplete(cfg, "hello", { onChunk })).resolves.toBe("hi");

    expect(onChunk.mock.calls).toEqual([["hi"]]);
  });

  it("is looked up once for a whole tool run", async () => {
    answers = [json(reply([{ functionCall: { name: "now", args: {} } }])), json(reply([{ text: "done" }]))];

    const out = await runWithTools(cfg, [{ role: "user", content: "time?" }], {
      tools: [{ spec: { name: "now", description: "", parameters: { type: "object", properties: {} } }, run: async () => "9" }],
    });

    expect(out).toMatchObject({ text: "done", model: "gemini-3-flash" });
    expect(requests.filter((path) => path === "models")).toHaveLength(1);
  });

  it("moves on when the closest model is listed but not available either", async () => {
    offered = ["gemini-3-flash", "gemini-2.5-flash"];
    dead.push("gemini-3-flash");
    answers = [json(reply([{ text: "hi" }]))];
    const onModelReplaced = vi.fn();

    await expect(complete(cfg, "hello", { onModelReplaced })).resolves.toBe("hi");

    expect(onModelReplaced).toHaveBeenCalledExactlyOnceWith({ provider: "gemini", from: RETIRED, to: "gemini-2.5-flash" });
  });

  it("stops after three stand-ins", async () => {
    offered = ["gemini-6-flash", "gemini-5-flash", "gemini-4-flash", "gemini-3-flash"];
    dead.push(...offered);

    await expect(complete(cfg, "hello")).rejects.toThrow("model is no longer available");

    expect(requests).toHaveLength(5);
  });

  it("keeps the original error when there is no stand-in", async () => {
    offered = ["gemini-3-pro"];

    await expect(complete(cfg, "hello")).rejects.toThrow("model is no longer available");
  });
});

it("recognises Groq's 400 for a decommissioned model", async () => {
  globalThis.fetch = vi
    .fn()
    .mockResolvedValueOnce(json({ error: { message: "gone", code: "model_decommissioned" } }, 400))
    .mockResolvedValueOnce(json({ data: [{ id: "llama-4-8b-instant" }] }))
    .mockResolvedValueOnce(json({ choices: [{ message: { content: "hi" } }] })) as typeof fetch;

  const groq: AgentConfig = { providers: [{ provider: "groq", model: "llama-3.1-8b-instant", apiKeys: ["k"] }], ollamaUrl: "" };

  await expect(complete(groq, "hello")).resolves.toBe("hi");
});
