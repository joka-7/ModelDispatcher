import { afterEach, describe, expect, it, vi } from "vitest";

import { applyModelReplacement, listModels, pickReplacement } from "../src/models.js";
import type { ProviderCallConfig, ProviderId } from "../src/types.js";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

const call = (provider: ProviderId): ProviderCallConfig => ({
  provider,
  model: "",
  apiKey: "k",
  ollamaUrl: "http://localhost:11434",
});

/** Real model names, dated snapshots and look-alikes included. */
const OPENAI = [
  "gpt-3.5-turbo", "gpt-4", "gpt-4-0613", "gpt-4-turbo", "gpt-4.1", "gpt-4.1-2025-04-14", "gpt-4.1-mini",
  "gpt-4o", "gpt-4o-2024-11-20", "gpt-5", "gpt-5-2025-08-07", "gpt-5-chat-latest", "gpt-5-mini",
  "gpt-5-mini-2025-08-07", "gpt-5-nano", "gpt-5-nano-2025-08-07", "gpt-5-pro", "gpt-5.1", "gpt-5.1-2025-11-13",
];
const ANTHROPIC = [
  "claude-3-5-haiku-20241022", "claude-3-haiku-20240307", "claude-haiku-4-5-20251001", "claude-opus-4-1-20250805",
  "claude-sonnet-4-20250514", "claude-sonnet-4-5-20250929",
];
const GROQ = [
  "groq/compound", "groq/compound-mini", "llama-3.3-70b-versatile", "meta-llama/llama-4-scout-17b-16e-instruct",
  "moonshotai/kimi-k2-instruct-0905", "openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3-32b",
];

describe("pickReplacement", () => {
  it.each([
    ["gemini-2.0-flash", ["gemini-3-pro", "gemini-3-flash-lite", "gemini-2.5-flash", "gemini-3-flash"], "gemini-3-flash"],
    ["gemini-2.5-flash-lite", ["gemini-3-flash", "gemini-3.1-flash-lite"], "gemini-3.1-flash-lite"],
    ["claude-haiku-4-5-20251001", ["claude-opus-5", "claude-sonnet-5", "claude-haiku-5"], "claude-haiku-5"],
    ["gpt-4o-mini", ["gpt-5", "gpt-5-mini", "gpt-4.1-mini", "gpt-5-nano"], "gpt-5-mini"],
    ["gpt-4o-mini", ["gpt-5.1", "gpt-6-luna"], "gpt-6-luna"],
    ["gpt-4o-mini", ["gpt-6.3-astra", "gpt-6.2-sol", "gpt-6.1-terra", "gpt-6-luna"], "gpt-6-luna"],
    ["llama-3.1-8b-instant", ["openai/gpt-oss-120b", "llama-4-8b-instant"], "llama-4-8b-instant"],
    ["gpt-4o-mini", OPENAI, "gpt-5-mini"],
    ["gpt-4o", OPENAI.filter((id) => !id.startsWith("gpt-4o")), "gpt-5.1"],
    ["claude-3-5-haiku-20241022", ANTHROPIC.slice(1), "claude-haiku-4-5-20251001"],
    ["claude-sonnet-4-20250514", ANTHROPIC, "claude-sonnet-4-5-20250929"],
    ["llama-3.1-8b-instant", GROQ, "llama-3.3-70b-versatile"],
    ["claude-haiku-4-5", ["claude-newtier-9", "claude-sonnet-5"], "claude-sonnet-5"],
    ["llama3.2", ["qwen2.5:latest", "llama3.3:latest"], "llama3.3:latest"],
  ])("replaces %s from %j with %s", (wanted, available, expected) => {
    expect(pickReplacement(wanted, available)).toBe(expected);
  });

  it.each([
    ["only a premium tier is left", "claude-haiku-4-5", ["claude-opus-5"]],
    ["only OpenAI's premium tier is left", "gpt-4o-mini", ["gpt-6.3-astra"]],
    ["nothing is offered", "gemini-2.0-flash", []],
    ["only the same model is offered", "gemini-2.0-flash", ["gemini-2.0-flash"]],
  ])("returns undefined when %s", (_case, wanted, available) => {
    expect(pickReplacement(wanted, available)).toBeUndefined();
  });

  it.each([
    ["the known-good model when the whole line is gone", ["openai/gpt-oss-20b"], "openai/gpt-oss-20b"],
    ["some model when none is known", [], "qwen/qwen3.8-27b"],
  ])("falls back to %s", (_case, preferred, expected) => {
    const offered = ["allam-2-7b", "openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];

    expect(pickReplacement("llama-3.1-8b-instant", offered, preferred)).toBe(expected);
  });

  it("stays in a premium tier the user chose", () => {
    expect(pickReplacement("claude-opus-4-8", ["claude-haiku-6", "claude-opus-5"])).toBe("claude-opus-5");
  });
});

describe("listModels", () => {
  it.each<[ProviderId, unknown, string[]]>([
    [
      "gemini",
      {
        models: [
          { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-3-flash", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-3-flash-preview", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-2.5-flash-preview-tts", supportedGenerationMethods: ["generateContent"] },
          { name: "models/gemini-embedding-001", supportedGenerationMethods: ["embedContent"] },
        ],
      },
      ["gemini-3-flash", "gemini-2.5-flash"],
    ],
    ["openai", { data: [{ id: "gpt-4o-mini" }, { id: "gpt-5-mini" }, { id: "gpt-4o-realtime" }, { id: "whisper-1" }] }, ["gpt-5-mini", "gpt-4o-mini"]],
    ["groq", { data: [{ id: "llama-3.3-70b-versatile" }, { id: "whisper-large-v3" }, { id: "old-1", active: false }, { id: "allam-2-7b", context_window: 4096 }] }, ["llama-3.3-70b-versatile"]],
    ["anthropic", { data: [{ id: "claude-haiku-4-5-20251001" }, { id: "claude-sonnet-5" }] }, ["claude-sonnet-5", "claude-haiku-4-5-20251001"]],
    ["ollama", { models: [{ name: "llama3.2:latest" }, { name: "nomic-embed-text:latest" }] }, ["llama3.2:latest"]],
    ["groq", { data: GROQ.slice(3, 5).map((id) => ({ id })) }, ["meta-llama/llama-4-scout-17b-16e-instruct", "moonshotai/kimi-k2-instruct-0905"]],
    ["openai", { data: ["gpt-5-2025-08-07", "gpt-5.1", "gpt-3.5-turbo-instruct"].map((id) => ({ id })) }, ["gpt-5.1", "gpt-5-2025-08-07"]],
    ["groq", { unexpected: true }, []],
  ])("%s: keeps stable chat models, newest first", async (provider, body, expected) => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(body)));

    await expect(listModels(call(provider))).resolves.toEqual(expected);
  });

  it("rejects when the provider refuses the key", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('{"error":{"message":"bad key"}}', { status: 401 }));

    await expect(listModels(call("openai"))).rejects.toThrow("bad key");
  });
});

describe("applyModelReplacement", () => {
  it("changes only the entry that still holds the retired model", () => {
    const cfg = {
      providers: [
        { provider: "gemini", model: "old", apiKeys: ["a"] },
        { provider: "groq", model: "old", apiKeys: ["b"] },
      ] as const,
      ollamaUrl: "",
    };

    const next = applyModelReplacement(cfg, { provider: "gemini", from: "old", to: "new" });

    expect(next.providers.map((p) => p.model)).toEqual(["new", "old"]);
  });
});
