/**
 * Ollama — a local (or self-hosted) model server, no API key. Always uses
 * `/api/chat` (message-list based) rather than switching between `/generate`
 * and `/chat` per call shape — a single-turn prompt is just a one-message
 * chat, so one code path covers both without the caller needing to know
 * which Ollama endpoint that implies.
 */

import { consumeLines, fetchWithRetry, ModelUnavailableError, validateOllamaUrl } from "../http.js";
import type {
  ChatMessage,
  ProviderCallConfig,
  RequestOptions,
  ToolChatMessage,
  ToolSpec,
  ToolTurn,
} from "../types.js";

const DEFAULT_MAX_TOKENS = 1024;

/** One plain turn; pictures travel beside the text as bare base64. */
function plainTurn({ role, content, images = [] }: ChatMessage) {
  return { role, content, ...(images.length ? { images: images.map((image) => image.data) } : {}) };
}

function toApiMessages(messages: readonly ChatMessage[], systemInstruction?: string) {
  const hasSystemTurn = messages.some((m) => m.role === "system");
  const system = !hasSystemTurn && systemInstruction ? [{ role: "system", content: systemInstruction }] : [];
  return [...system, ...messages.map(plainTurn)];
}

function buildBody(cfg: ProviderCallConfig, messages: readonly ChatMessage[], options: RequestOptions, stream: boolean) {
  return {
    model: cfg.model,
    messages: toApiMessages(messages, options.systemInstruction),
    stream,
    options: { num_predict: options.maxTokens ?? DEFAULT_MAX_TOKENS },
  };
}

function ollamaError(res: Response, model: string): Error {
  return res.status === 404
    ? new ModelUnavailableError(`Ollama has no model named ${model} installed`)
    : new Error(`Ollama error: HTTP ${res.status}. Is Ollama running?`);
}

/**
 * Ollama doesn't check up front that a model can see, so a text-only one could
 * answer about a picture it never saw. Ask first, so that this counts as a
 * failure and the next provider gets the picture. Servers too old to report
 * capabilities are left to answer for themselves.
 */
async function requireSight(
  baseUrl: string,
  cfg: ProviderCallConfig,
  messages: readonly ToolChatMessage[],
  options: RequestOptions,
): Promise<void> {
  if (!messages.some((m) => "images" in m && m.images?.length)) return;
  const res = await fetchWithRetry(
    `${baseUrl}/api/show`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: cfg.model }),
    },
    options.signal,
    options.timeoutMs,
  );
  if (!res.ok) throw ollamaError(res, cfg.model);
  const { capabilities } = (await res.json()) as { capabilities?: unknown };
  if (Array.isArray(capabilities) && !capabilities.includes("vision")) {
    throw new Error(`Ollama model ${cfg.model} can't read images`);
  }
}

export async function completeOllama(
  cfg: ProviderCallConfig,
  messages: readonly ChatMessage[],
  options: RequestOptions = {},
): Promise<string> {
  const baseUrl = validateOllamaUrl(cfg.ollamaUrl);
  await requireSight(baseUrl, cfg, messages, options);
  const res = await fetchWithRetry(
    `${baseUrl}/api/chat`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildBody(cfg, messages, options, false)),
    },
    options.signal,
    options.timeoutMs,
  );
  if (!res.ok) throw ollamaError(res, cfg.model);
  const data = await res.json();
  return data.message?.content ?? "";
}

export async function streamOllama(
  cfg: ProviderCallConfig,
  messages: readonly ChatMessage[],
  onChunk: (fullTextSoFar: string) => void,
  options: RequestOptions = {},
): Promise<string> {
  const baseUrl = validateOllamaUrl(cfg.ollamaUrl);
  await requireSight(baseUrl, cfg, messages, options);
  const res = await fetchWithRetry(
    `${baseUrl}/api/chat`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildBody(cfg, messages, options, true)),
    },
    options.signal,
    options.timeoutMs,
  );
  if (!res.ok) throw ollamaError(res, cfg.model);

  let full = "";
  await consumeLines(res, (line) => {
    if (!line.trim()) return;
    try {
      const text = JSON.parse(line).message?.content;
      if (text) {
        full += text;
        onChunk(full);
      }
    } catch {
      // Skip a malformed/partial NDJSON line.
    }
  });
  return full;
}

function toToolApiMessages(messages: readonly ToolChatMessage[], systemInstruction?: string) {
  const hasSystemTurn = messages.some((m) => m.role === "system");
  const system = !hasSystemTurn && systemInstruction ? [{ role: "system", content: systemInstruction }] : [];
  return [
    ...system,
    ...messages.flatMap((m): Record<string, unknown>[] => {
      if (m.role === "tool") return m.results.map((r) => ({ role: "tool", tool_name: r.name, content: r.content }));
      if ("toolCalls" in m) {
        return [
          {
            role: "assistant",
            content: m.content,
            tool_calls: m.toolCalls.map((c) => ({ function: { name: c.name, arguments: c.arguments } })),
          },
        ];
      }
      return [plainTurn(m)];
    }),
  ];
}

interface OllamaToolCall {
  function?: { name?: string; arguments?: Record<string, unknown> };
}

/** One non-streaming turn with tools available; needs a tool-capable local model. */
export async function completeWithToolsOllama(
  cfg: ProviderCallConfig,
  messages: readonly ToolChatMessage[],
  tools: readonly ToolSpec[],
  options: RequestOptions = {},
): Promise<ToolTurn> {
  const baseUrl = validateOllamaUrl(cfg.ollamaUrl);
  await requireSight(baseUrl, cfg, messages, options);
  const res = await fetchWithRetry(
    `${baseUrl}/api/chat`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: cfg.model,
        messages: toToolApiMessages(messages, options.systemInstruction),
        stream: false,
        options: { num_predict: options.maxTokens ?? DEFAULT_MAX_TOKENS },
        ...(tools.length
          ? {
              tools: tools.map((t) => ({
                type: "function",
                function: { name: t.name, description: t.description, parameters: t.parameters },
              })),
            }
          : {}),
      }),
    },
    options.signal,
    options.timeoutMs,
  );
  if (!res.ok) throw ollamaError(res, cfg.model);
  const data = await res.json();
  if (!data.message) throw new Error("Ollama returned no answer");
  const calls: OllamaToolCall[] = data.message.tool_calls ?? [];
  return {
    text: data.message?.content ?? "",
    toolCalls: calls.map((c) => ({ id: "", name: c.function?.name ?? "", arguments: c.function?.arguments ?? {} })),
  };
}
