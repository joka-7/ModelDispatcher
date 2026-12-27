import { afterEach, describe, expect, it, vi } from "vitest";

import { completeOpenAICompatible, completeWithToolsOpenAICompatible, parseArguments, streamOpenAICompatible } from "../../src/providers/openaiCompatible.js";
import { asked, history, mockReply, portfolio, quote, sentBody, wordless } from "./toolFixtures.js";
import type { ProviderCallConfig } from "../../src/types.js";

const cfg: ProviderCallConfig = { provider: "openai", apiKey: "sk-x", model: "gpt-4o-mini", ollamaUrl: "" };

describe("completeOpenAICompatible", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("hits Groq's base URL when provider is groq, with a Bearer key and JSON mode", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "hi" } }] })));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const text = await completeOpenAICompatible("groq", cfg, [{ role: "user", content: "hello" }], { jsonMode: true });

    expect(text).toBe("hi");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-x");
    const body = JSON.parse(init.body as string);
    expect(body.response_format).toEqual({ type: "json_object" });
  });

  it("prepends a system message from systemInstruction when no system turn exists", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: {} }] })));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await completeOpenAICompatible("openai", cfg, [{ role: "user", content: "hi" }], { systemInstruction: "be terse" });
    const body = JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string);
    expect(body.messages).toEqual([
      { role: "system", content: "be terse" },
      { role: "user", content: "hi" },
    ]);
  });
});

describe("streamOpenAICompatible", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("accumulates delta text and stops at [DONE]", async () => {
    const sse =
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n' +
      "data: [DONE]\n\n";
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(sse));
        controller.close();
      },
    });
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(stream)) as unknown as typeof fetch;

    const chunks: string[] = [];
    const full = await streamOpenAICompatible("openai", cfg, [{ role: "user", content: "hi" }], (c) => chunks.push(c));

    expect(chunks).toEqual(["Hel", "Hello"]);
    expect(full).toBe("Hello");
  });
});

describe("completeWithToolsOpenAICompatible", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const cfg: ProviderCallConfig = { provider: "groq", apiKey: "gsk", model: "llama-3.3-70b", ollamaUrl: "" };

  it("sends tools as functions and each result as its own tool message", async () => {
    const fetchMock = mockReply({ choices: [{ message: { content: "190.5" } }] });

    const turn = await completeWithToolsOpenAICompatible("groq", cfg, history, [quote], {});

    const body = sentBody(fetchMock);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("api.groq.com");
    expect(body["tools"]).toEqual([
      { type: "function", function: { name: "get_quote", description: "Latest price", parameters: quote.parameters } },
    ]);
    expect((body["messages"] as unknown[]).slice(2)).toEqual([
      {
        role: "assistant",
        content: "Checking.",
        tool_calls: [
          { id: "c1", type: "function", function: { name: "get_quote", arguments: '{"symbol":"AAPL"}' } },
          { id: "c2", type: "function", function: { name: "get_portfolio", arguments: "{}" } },
        ],
      },
      { role: "tool", tool_call_id: "c1", content: "190.5" },
      { role: "tool", tool_call_id: "c2", content: "tool error: locked" },
    ]);
    expect(turn).toEqual({ text: "190.5", toolCalls: [] });
  });

  it.each([
    ["openai", "gpt-6-luna", "none"],
    ["openai", "gpt-6.2-sol", undefined],
    ["groq", "openai/gpt-oss-120b", undefined],
  ] as const)("asks %s's %s for reasoning effort %s", async (provider, model, expected) => {
    const fetchMock = mockReply({ choices: [{ message: { content: "ok" } }] });

    await completeWithToolsOpenAICompatible(provider, { ...cfg, provider, model }, history, [quote], {});

    expect(sentBody(fetchMock)["reasoning_effort"]).toBe(expected);
  });

  it("decodes tool calls, including empty arguments", async () => {
    mockReply({
      choices: [{ message: { content: null, tool_calls: [{ id: "x", function: { name: "get_portfolio", arguments: "" } }] } }],
    });

    const turn = await completeWithToolsOpenAICompatible("groq", cfg, history.slice(0, 2), [portfolio], {});

    expect(turn).toEqual({ text: "", toolCalls: [{ id: "x", name: "get_portfolio", arguments: {} }] });
  });

  it.each([
    ["[1,2]", "not a JSON object"],
    ["{oops", "not valid JSON"],
  ])("rejects arguments %s", (raw, message) => {
    expect(() => parseArguments(raw, "get_quote")).toThrow(message);
  });

  it.each([
    ["no choices", { choices: [] }, "no answer"],
    ["a content filter", { choices: [{ finish_reason: "content_filter", message: { content: "" } }] }, "filtered"],
    [
      "a call cut off by the token limit",
      { choices: [{ finish_reason: "length", message: { content: null, tool_calls: [{ id: "x", function: { name: "get_quote", arguments: '{"sym' } }] } }] },
      "out of tokens",
    ],
  ])("throws on %s, so the loop falls back", async (_case, reply, message) => {
    mockReply(reply);

    await expect(completeWithToolsOpenAICompatible("groq", cfg, history.slice(0, 2), [quote], {})).rejects.toThrow(message);
  });
});

const VISION = { provider: "openai", apiKey: "sk-x", model: "gpt-6-luna", ollamaUrl: "" } as const;

describe("OpenAI-compatible images", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });
  const reply = { choices: [{ message: { content: "a cat" } }] };
  const calls = {
    complete: (m: typeof asked) => completeOpenAICompatible("openai", VISION, [m]),
    withTools: (m: typeof asked) => completeWithToolsOpenAICompatible("openai", VISION, [m], []),
  };

  it.each(["complete", "withTools"] as const)("%s sends the pictures before the question", async (call) => {
    const fetchMock = mockReply(reply);
    await calls[call](asked);
    expect(sentBody(fetchMock).messages).toEqual([
      {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: "data:image/jpeg;base64,AAA=" } },
          { type: "image_url", image_url: { url: "data:image/png;base64,BBB=" } },
          { type: "text", text: "What is this?" },
        ],
      },
    ]);
  });

  it.each(["complete", "withTools"] as const)("%s sends no empty text next to a lone picture", async (call) => {
    const fetchMock = mockReply(reply);
    await calls[call](wordless);
    expect(sentBody(fetchMock).messages).toEqual([
      { role: "user", content: [{ type: "image_url", image_url: { url: "data:image/jpeg;base64,AAA=" } }] },
    ]);
  });
});
