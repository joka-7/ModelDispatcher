/**
 * Shared vocabulary for the browser agent.
 *
 * Mirrors the split model-dispatcher's Python core uses: plain, dependency-free
 * value types here, behaviour in `providers/*` and `agent.ts`.
 */

export type ProviderId = "gemini" | "openai" | "anthropic" | "groq" | "ollama";

/** Static metadata about a provider — enough to render a settings picker. */
export interface ProviderInfo {
  readonly id: ProviderId;
  readonly name: string;
  /** Whether this provider has a genuinely free tier (not just "has a trial"). */
  readonly free: boolean;
  /** True for providers that need no API key at all (e.g. a local Ollama). */
  readonly noKey?: boolean;
  readonly defaultModel: string;
  /** UI placeholder text for the key input (e.g. "sk-ant-..."). */
  readonly placeholder: string;
  readonly infoUrl: string;
  readonly infoText: string;
}

/**
 * One configured vendor: its model, and the key(s) pooled for it. More than
 * one key is tried in order (e.g. a personal key and a team key) before
 * this vendor is considered exhausted and the dispatcher moves to the next
 * configured provider. Ignored for `provider: "ollama"`, which authenticates
 * via `AgentConfig.ollamaUrl` instead of a key.
 */
export interface ProviderCredential {
  readonly provider: ProviderId;
  readonly model: string;
  readonly apiKeys: readonly string[];
}

/**
 * The full BYOK configuration: an ordered fallback list of vendors (each
 * with its own pooled keys) to try in turn, plus Ollama's local server URL
 * (shared across the whole config — there's only one local Ollama, not one
 * per fallback slot). `dispatch`/`complete`/`streamComplete` walk this list
 * candidate by candidate, mirroring the Python core's fallback chain.
 */
export interface AgentConfig {
  readonly providers: readonly ProviderCredential[];
  readonly ollamaUrl: string;
}

/**
 * One concrete attempt: a specific vendor, model, and (for keyed vendors) a
 * single already-resolved key — what an individual `providers/*` module
 * needs to make one call. Distinct from `AgentConfig`, which holds the whole
 * configured fallback list before the dispatch loop has picked a candidate.
 */
export interface ProviderCallConfig {
  readonly provider: ProviderId;
  readonly model: string;
  readonly apiKey: string;
  readonly ollamaUrl: string;
}

export type ChatRole = "system" | "user" | "assistant";

/** A picture sent along with a message. {@link imageFromDataUrl} builds one
 * from what a canvas or a FileReader returns. */
export interface ImageInput {
  /** `image/jpeg`, `image/png` or `image/webp`: the types every provider reads. */
  readonly mimeType: string;
  /** Base64, without the `data:…;base64,` prefix. */
  readonly data: string;
}

export interface ChatMessage {
  readonly role: ChatRole;
  readonly content: string;
  /** Pictures the model should look at; user turns only. A provider whose
   * model can't see refuses the request, so the next candidate answers. */
  readonly images?: readonly ImageInput[];
}

/**
 * A tool the model may call, declared by name, purpose, and a JSON Schema for
 * its arguments — the same shape as the Python core's `ToolSpec`. Keep
 * `parameters` to the schema subset every provider accepts (`type`,
 * `properties`, `required`, `description`, `enum`, `items`); Gemini rejects
 * the rest, so `additionalProperties` and `$schema` are dropped for it.
 */
export interface ToolSpec {
  readonly name: string;
  readonly description: string;
  readonly parameters: Readonly<Record<string, unknown>>;
}

/** A model's request to run one tool, decoded from a provider response. */
export interface ToolCall {
  /** The provider's call id, or one generated for providers that send none
   * (Gemini, Ollama). Pairs the call with its {@link ToolResult}. */
  readonly id: string;
  readonly name: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  /** Gemini's `thoughtSignature`, echoed back on the next turn as its
   * thinking models require. Absent for every other provider. */
  readonly signature?: string;
}

/** What running a {@link ToolCall} produced, fed back to the model. */
export interface ToolResult {
  readonly callId: string;
  readonly name: string;
  readonly content: string;
  /** True when the tool threw or was unknown: the model sees the error text
   * and can recover, instead of the whole run failing. */
  readonly isError: boolean;
}

/**
 * One turn of a tool-using conversation: a plain {@link ChatMessage}, the
 * assistant asking for tools, or the results of every tool it asked for in
 * that turn (kept together because Anthropic and Gemini want them in a
 * single turn).
 */
export type ToolChatMessage =
  | ChatMessage
  | { readonly role: "assistant"; readonly content: string; readonly toolCalls: readonly ToolCall[] }
  | { readonly role: "tool"; readonly results: readonly ToolResult[] };

/** One model turn in a tool loop: text, tool calls, or both. */
export interface ToolTurn {
  readonly text: string;
  readonly toolCalls: readonly ToolCall[];
}

/** A retired model and the one that took its place. */
export interface ModelReplacement {
  readonly provider: ProviderId;
  readonly from: string;
  readonly to: string;
}

/** Options shared by both complete() and streamComplete()/streamChat(). */
export interface RequestOptions {
  /** The saved model was retired and another one answered instead. Persist it
   * (`saveConfig(applyModelReplacement(cfg, replacement))`) so the next
   * request goes straight there, and tell the user. */
  readonly onModelReplaced?: (replacement: ModelReplacement) => void;
  /** System prompt / instruction, applied via each provider's native mechanism. */
  systemInstruction?: string;
  /** Request the provider's structured-JSON response mode where it has one
   * (OpenAI-compatible providers only — Gemini's `responseMimeType` is
   * always requested by callers that need it via a raw prompt instruction,
   * Anthropic and Ollama have no such mode). */
  jsonMode?: boolean;
  maxTokens?: number;
  /** Cancel the request (e.g. component unmount). Independent of, and
   * merged with, the library's own request timeout. */
  signal?: AbortSignal;
  /** How long one request may take, `DEFAULT_TIMEOUT_MS` unless set. A local
   * model looking at a picture can need minutes. */
  timeoutMs?: number;
}

export interface StreamOptions extends RequestOptions {
  /** Called with the *cumulative* text so far after every chunk, matching
   * every existing app's streaming callback shape. */
  onChunk: (fullTextSoFar: string) => void;
}

/** A free, public AI chat web product `openExternalChat` can hand a question
 * off to — the no-API-key escape hatch, distinct from the `ProviderId`s above
 * (which all require a BYOK credential). */
export type ExternalChatProviderId = "chatgpt" | "claude" | "gemini" | "geminiApp" | "groq";

/** Static metadata about one external chat provider. */
export interface ExternalChatProviderInfo {
  readonly id: ExternalChatProviderId;
  readonly name: string;
  /** Where `openExternalChat` sends the user when there's no known
   * query-prefill parameter for this provider (or as the base URL the
   * parameter is appended to). */
  readonly homeUrl: string;
  /** Build the deep-link URL for a given question, when this provider has a
   * known (unofficial, reverse-engineered) prefill parameter. `null` when it
   * doesn't — `openExternalChat` falls back to `homeUrl` plus the clipboard. */
  readonly buildUrl: ((question: string) => string) | null;
}
