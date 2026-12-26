/**
 * Live model discovery. Vendors retire models faster than any hand-kept list
 * is updated, so this asks the provider itself, with the user's own key, what
 * that key can use today — for the settings picker, and to find a stand-in
 * when the saved model has been retired.
 */

import { fetchWithRetry, providerError, validateOllamaUrl } from "./http.js";
import type { AgentConfig, ModelReplacement, ProviderCallConfig, ProviderId } from "./types.js";

/** Listing is a convenience, never worth making the user wait a minute for. */
const LIST_TIMEOUT_MS = 10_000;

/** Listed next to chat models, but not usable (or not stable) for text chat. */
const NOT_CHAT =
  /audio|babbage|codex|computer-use|customtools|dall-e|davinci|deep-research|embed|exp\b|guard|image|live|moderation|orpheus|preview|realtime|robotics|search|sora|transcribe|tts|turbo-instruct|whisper/;

/** Groq hosts a few models too small to hold a conversation and its context. */
const MIN_CONTEXT_TOKENS = 8192;

/** Never switch someone to one of these on their behalf: it is their bill. */
const PREMIUM = /^(astra|fable|opus|pro|ultra|max)$/;
const CHEAP = /^(lite|nano|mini|instant|flash|haiku|luna|small)$/;
/** Mid-priced tiers. A tier named nowhere here may cost anything, so it ranks last. */
const STANDARD = /^(sol|sonnet|terra|turbo|versatile)$/;

interface ListedModel {
  readonly id: string;
}

async function getJson(url: string, headers: Record<string, string>, signal?: AbortSignal): Promise<unknown> {
  const res = await fetchWithRetry(url, { method: "GET", headers }, signal, LIST_TIMEOUT_MS);
  if (!res.ok) throw await providerError(res);
  return res.json();
}

const rowsOf = <T>(body: unknown, field: string): readonly T[] => {
  const rows = (body as Record<string, unknown> | null)?.[field];
  return Array.isArray(rows) ? (rows as T[]) : [];
};

async function listIds(cfg: ProviderCallConfig, signal?: AbortSignal): Promise<string[]> {
  switch (cfg.provider) {
    case "gemini": {
      const body = await getJson(
        "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000",
        { "x-goog-api-key": cfg.apiKey },
        signal,
      );
      return rowsOf<{ name: string; supportedGenerationMethods?: string[] }>(body, "models")
        .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
        .map((m) => m.name.replace(/^models\//, ""))
        .filter((id) => id.startsWith("gemini-") && /\d/.test(id));
    }
    case "anthropic": {
      const body = await getJson(
        "https://api.anthropic.com/v1/models?limit=1000",
        {
          "x-api-key": cfg.apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        signal,
      );
      return rowsOf<ListedModel>(body, "data").map((m) => m.id);
    }
    case "openai":
    case "groq": {
      const base = cfg.provider === "openai" ? "https://api.openai.com/v1" : "https://api.groq.com/openai/v1";
      const body = await getJson(`${base}/models`, { Authorization: `Bearer ${cfg.apiKey}` }, signal);
      const ids = rowsOf<ListedModel & { active?: boolean; context_window?: number }>(body, "data")
        .filter((m) => m.active !== false && (m.context_window ?? MIN_CONTEXT_TOKENS) >= MIN_CONTEXT_TOKENS)
        .map((m) => m.id);
      return cfg.provider === "openai" ? ids.filter((id) => id.startsWith("gpt-")) : ids;
    }
    case "ollama": {
      const body = await getJson(`${validateOllamaUrl(cfg.ollamaUrl)}/api/tags`, {}, signal);
      return rowsOf<{ name: string }>(body, "models").map((m) => m.name);
    }
  }
}

interface ParsedModel {
  readonly version: readonly number[];
  readonly words: ReadonlySet<string>;
}

/** "claude-haiku-4-5-20251001" → version [4, 5], words {claude, haiku}. */
function parseModel(id: string): ParsedModel {
  const version: number[] = [];
  const words = new Set<string>();
  const spaced = id.toLowerCase().replace(/:latest$|-\d{4}-\d{2}-\d{2}$/, "").replace(/(^|[-/])([a-z]{2,})(?=\d)/g, "$1$2-");
  for (const token of spaced.split(/[-/:_]/)) {
    if (/^\d+(\.\d+)*o?$/.test(token)) {
      // Six digits and up is a release date, three is a build number ("-001").
      if (!/^\d{3,}$/.test(token)) version.push(...token.replace("o", "").split(".").map(Number));
    } else if (token) {
      words.add(token);
    }
  }
  return { version, words };
}

function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

const hasWord = (model: ParsedModel, pattern: RegExp): boolean => [...model.words].some((w) => pattern.test(w));

/** Infinity - Infinity is NaN, which would break the sort. */
const byNumber = (a: number, b: number): number => (a === b ? 0 : a - b);

const familiarity = (model: ParsedModel): number => (hasWord(model, CHEAP) ? 2 : hasWord(model, STANDARD) ? 1 : 0);

/** Infinity when the two have nothing in common: a short name isn't a likeness. */
function distance(a: ParsedModel, b: ParsedModel): number {
  const shared = [...a.words].filter((w) => b.words.has(w)).length;
  return shared === 0 ? Infinity : a.words.size + b.words.size - 2 * shared;
}

/**
 * Stand-ins for `wanted`, closest first: same line and size ("flash", "mini",
 * "haiku"), then the newest version of it. A cheap model gets a cheap one first. Never includes a premium tier the
 * user didn't choose. When the whole line is gone, `preferred` (known-good
 * models, best first) comes before the rest. Empty when nothing is suitable.
 */
export function rankReplacements(
  wanted: string,
  available: readonly string[],
  preferred: readonly string[] = [],
): readonly string[] {
  const target = parseModel(wanted);
  const pricier = (model: ParsedModel): number => Number(hasWord(target, CHEAP) && !hasWord(model, CHEAP));
  const preference = (id: string): number => (preferred.includes(id) ? preferred.indexOf(id) : preferred.length);
  return available
    .filter((id) => id !== wanted)
    .map((id) => ({ id, model: parseModel(id) }))
    .map((entry) => ({ ...entry, distance: distance(target, entry.model) }))
    .filter(({ model }) => hasWord(target, PREMIUM) || !hasWord(model, PREMIUM))
    .sort(
      (a, b) =>
        Number(a.distance === Infinity) - Number(b.distance === Infinity) ||
        pricier(a.model) - pricier(b.model) ||
        byNumber(a.distance, b.distance) ||
        (a.distance === Infinity ? preference(a.id) - preference(b.id) : 0) ||
        familiarity(b.model) - familiarity(a.model) ||
        compareVersions(b.model.version, a.model.version) ||
        a.id.length - b.id.length,
    )
    .map(({ id }) => id);
}

/** The closest stand-in for `wanted`, or `undefined` when nothing suitable is offered. */
export function pickReplacement(
  wanted: string,
  available: readonly string[],
  preferred?: readonly string[],
): string | undefined {
  return rankReplacements(wanted, available, preferred)[0];
}

/**
 * The chat models this key can use right now, newest version first. Preview
 * and non-text models are left out. Throws when the provider can't be reached
 * or refuses the key.
 */
export async function listModels(cfg: ProviderCallConfig, signal?: AbortSignal): Promise<readonly string[]> {
  const ids = await listIds(cfg, signal);
  const chat = ids.filter((id) => !(cfg.provider === "ollama" ? /embed/ : NOT_CHAT).test(id));
  return [...new Set(chat)].sort(
    (a, b) => compareVersions(parseModel(b).version, parseModel(a).version) || a.localeCompare(b),
  );
}

/** `cfg` with a retired model swapped for its stand-in, ready for `saveConfig`. */
export function applyModelReplacement(cfg: AgentConfig, { provider, from, to }: ModelReplacement): AgentConfig {
  return {
    ...cfg,
    providers: cfg.providers.map((cred) =>
      cred.provider === provider && cred.model === from ? { ...cred, model: to } : cred,
    ),
  };
}

/** Whether to ask a provider for its models yet: needs a key that looks complete. */
export function canListModels(provider: ProviderId, apiKey: string): boolean {
  return provider === "ollama" || apiKey.trim().length >= 20;
}
