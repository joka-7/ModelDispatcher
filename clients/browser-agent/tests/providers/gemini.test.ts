import { afterEach, describe, expect, it, vi } from "vitest";

import { completeGemini, completeWithToolsGemini, geminiSchema, streamGemini } from "../../src/providers/gemini.js";
import { asked, history, mockReply, portfolio, quote, sentBody, wordless } from "./toolFixtures.js";
import type { ProviderCallConfig } from "../../src/types.js";

const cfg: ProviderCallConfig = { provider: "gemini", apiKey: "AIza-x", model: "gemini-2.0-flash", ollamaUrl: "" };

describe("completeGemini", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("sends the key as a header and system instruction as a top-level field", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "hi there" }] } }] }), { status: 200 }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const text = await completeGemini(cfg, [{ role: "user", content: "hello" }], { systemInstruction: "be terse" });

    expect(text).toBe("hi there");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("generateContent");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIza-x");
    const body = JSON.parse(init.body as string);
    expect(body.systemInstruction).toEqual({ parts: [{ text: "be terse" }] });
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: "hello" }] }]);
  });

  it("maps assistant turns to Gemini's 'model' role", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] })));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await completeGemini(cfg, [
      { role: "user", content: "a" },
      { role: "assistant", content: "b" },
    ]);
    const body = JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string);
    expect(body.contents.map((c: { role: string }) => c.role)).toEqual(["user", "model"]);
  });
});

describe("streamGemini", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("accumulates text across SSE frames and reports the running total", async () => {
    const sse =
      'data: {"candidates":[{"content":{"parts":[{"text":"Hel"}]}}]}\n\n' +
      'data: {"candidates":[{"content":{"parts":[{"text":"lo"}]}}]}\n\n';
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(sse));
        controller.close();
      },
    });
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(stream, { status: 200 })) as unknown as typeof fetch;

    const chunks: string[] = [];
    const full = await streamGemini(cfg, [{ role: "user", content: "hi" }], (c) => chunks.push(c));

    expect(chunks).toEqual(["Hel", "Hello"]);
    expect(full).toBe("Hello");
  });
});

describe("completeWithToolsGemini", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const cfg: ProviderCallConfig = { provider: "gemini", apiKey: "AIza", model: "gemini-2.5-flash", ollamaUrl: "" };

  it("declares functions Gemini accepts and echoes the thought signature", async () => {
    const fetchMock = mockReply({ candidates: [{ content: { parts: [{ text: "190.5" }] } }] });

    await completeWithToolsGemini(cfg, history, [quote, portfolio], {});

    const body = sentBody(fetchMock);
    expect(body["tools"]).toEqual([
      {
        functionDeclarations: [
          {
            name: "get_quote",
            description: "Latest price",
            parameters: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] },
          },
          { name: "get_portfolio", description: "The user's holdings" },
        ],
      },
    ]);
    expect((body["contents"] as unknown[]).slice(1)).toEqual([
      {
        role: "model",
        parts: [
          { text: "Checking." },
          { functionCall: { name: "get_quote", args: { symbol: "AAPL" } }, thoughtSignature: "sig-1" },
          { functionCall: { name: "get_portfolio", args: {} }, thoughtSignature: "skip_thought_signature_validator" },
        ],
      },
      {
        role: "user",
        parts: [
          { functionResponse: { name: "get_quote", response: { result: "190.5" } } },
          { functionResponse: { name: "get_portfolio", response: { error: "tool error: locked" } } },
        ],
      },
    ]);
  });

  it("decodes function calls with their signature and no id", async () => {
    mockReply({
      candidates: [
        { content: { parts: [{ functionCall: { name: "get_quote", args: { symbol: "MSFT" } }, thoughtSignature: "sig-2" }] } },
      ],
    });

    const turn = await completeWithToolsGemini(cfg, history.slice(0, 2), [quote], {});

    expect(turn).toEqual({
      text: "",
      toolCalls: [{ id: "", name: "get_quote", arguments: { symbol: "MSFT" }, signature: "sig-2" }],
    });
  });

  it("strips unsupported schema keys at every depth", () => {
    expect(
      geminiSchema({ $schema: "x", type: "object", properties: { a: { type: "object", additionalProperties: true } } }),
    ).toEqual({ type: "object", properties: { a: { type: "object" } } });
  });

  it.each([
    ["no candidates", { promptFeedback: { blockReason: "SAFETY" } }, "SAFETY"],
    ["a safety stop", { candidates: [{ finishReason: "SAFETY", content: { parts: [] } }] }, "SAFETY"],
    ["a malformed call", { candidates: [{ finishReason: "MALFORMED_FUNCTION_CALL" }] }, "MALFORMED_FUNCTION_CALL"],
    ["an empty turn", { candidates: [{ finishReason: "STOP", content: { parts: [] } }] }, "empty turn"],
    [
      "a call cut off by the token limit",
      { candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ functionCall: { name: "get_quote", args: {} } }] } }] },
      "out of tokens",
    ],
  ])("throws on %s, so the loop falls back", async (_case, reply, message) => {
    mockReply(reply);

    await expect(completeWithToolsGemini(cfg, history.slice(0, 2), [quote], {})).rejects.toThrow(message);
  });
});

describe("Gemini images", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });
  const reply = { candidates: [{ content: { parts: [{ text: "a cat" }] } }] };
  const calls = {
    complete: (m: typeof asked) => completeGemini(cfg, [m]),
    withTools: (m: typeof asked) => completeWithToolsGemini(cfg, [m], []),
  };

  it.each(["complete", "withTools"] as const)("%s sends the pictures before the question", async (call) => {
    const fetchMock = mockReply(reply);
    await calls[call](asked);
    expect(sentBody(fetchMock).contents).toEqual([
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "image/jpeg", data: "AAA=" } },
          { inlineData: { mimeType: "image/png", data: "BBB=" } },
          { text: "What is this?" },
        ],
      },
    ]);
  });

  it.each(["complete", "withTools"] as const)("%s sends no empty text next to a lone picture", async (call) => {
    const fetchMock = mockReply(reply);
    await calls[call](wordless);
    expect(sentBody(fetchMock).contents).toEqual([{ role: "user", parts: [{ inlineData: { mimeType: "image/jpeg", data: "AAA=" } }] }]);
  });
});
