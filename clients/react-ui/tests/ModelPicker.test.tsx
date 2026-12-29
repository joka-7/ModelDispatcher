import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentConfig, ExternalChatProviderId } from "modeldispatcher-browser-agent";
import type { Locale } from "../src/i18n.js";

import { ModelPicker } from "../src/ModelPicker.js";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const EMPTY_CONFIG: AgentConfig = { providers: [], ollamaUrl: "http://localhost:11434" };

const nativeValueDescriptor = Object.getOwnPropertyDescriptor(
  window.HTMLInputElement.prototype,
  "value",
);
if (!nativeValueDescriptor?.set) {
  throw new Error("HTMLInputElement.prototype.value has no native setter in this environment");
}
const nativeInputValueSetter = nativeValueDescriptor.set;

/** Set a controlled input's value bypassing React's own value tracker, so
 * the subsequent "input" event is recognised as an actual change — plain
 * `input.value = x` gets silently absorbed by React's tracker instead. */
function setNativeInputValue(input: HTMLInputElement, value: string): void {
  nativeInputValueSetter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function selectOption(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

function render(props: {
  config: AgentConfig;
  onConfigChange: (config: AgentConfig) => void;
  externalChatFavorite?: ExternalChatProviderId | null;
  onExternalChatFavoriteChange?: (favorite: ExternalChatProviderId | null) => void;
  glossaryUrl?: string;
  locale?: Locale;
}): void {
  act(() => {
    root.render(
      <ModelPicker
        externalChatFavorite={null}
        onExternalChatFavoriteChange={vi.fn()}
        {...props}
      />,
    );
  });
}

const KEY = `${"k".repeat(35)}1111`;
const OTHER_KEY = `${"k".repeat(35)}2222`;
const THIRD_KEY = `${"k".repeat(35)}3333`;
const URL_BASE = "http://localhost:11434";

function buttonWith(text: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent === text || b.getAttribute("aria-label") === text,
  );
  if (!found) throw new Error(`No button "${text}"`);
  return found;
}

const click = (text: string): void => act(() => buttonWith(text).click());
const providerSelect = (): HTMLSelectElement => container.querySelector(".md-key-form select") as HTMLSelectElement;
const field = (): HTMLInputElement => container.querySelector(".md-key-form input") as HTMLInputElement;
const choose = (provider: string): void => act(() => selectOption(providerSelect(), provider));
const paste = (value: string): void => act(() => setNativeInputValue(field(), value));
const message = (): string | null | undefined => container.querySelector("[role=status]")?.textContent;
const rows = (): (string | null)[] =>
  Array.from(container.querySelectorAll(".md-key-row")).map((row) => row.textContent);

const saved = (...providers: AgentConfig["providers"]): AgentConfig => ({ providers, ollamaUrl: URL_BASE });
const gemini = (...apiKeys: string[]) => ({ provider: "gemini" as const, model: "gemini-3.5-flash-lite", apiKeys });
const groq = (...apiKeys: string[]) => ({ provider: "groq" as const, model: "openai/gpt-oss-20b", apiKeys });
const openai = (...apiKeys: string[]) => ({ provider: "openai" as const, model: "gpt-6-luna", apiKeys });
const OLLAMA = { provider: "ollama" as const, model: "llama3.2", apiKeys: [] };

/** Render as an app does: what is reported comes back as the next config. */
function renderKept(start: AgentConfig): () => AgentConfig {
  let config = start;
  const show = (): void =>
    render({
      config,
      onConfigChange: (next) => {
        config = next;
        show();
      },
    });
  show();
  return () => config;
}

describe("ModelPicker — adding a key", () => {
  it("offers every provider, the ones with a free key first", () => {
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn() });
    expect(Array.from(providerSelect().options).map((o) => o.textContent)).toEqual([
      "Google Gemini (free key)",
      "Groq (free key)",
      "Anthropic Claude",
      "OpenAI",
      "Ollama (local) (no key, computer only)",
    ]);
    expect(container.querySelector(".md-key-list")).toBeNull();
  });

  it("links to the chosen provider's own site", () => {
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn() });
    choose("groq");
    const link = container.querySelector<HTMLAnchorElement>(".md-help-link");
    expect(link?.href).toBe("https://console.groq.com/keys");
    expect(link?.target).toBe("_blank");
  });

  it("takes key after key, several from one provider too, and empties the field each time", () => {
    const config = renderKept(EMPTY_CONFIG);
    paste(` ${KEY} `);
    click("Add");
    expect(field().value).toBe("");
    expect(message()).toBe("Google Gemini was added.");
    paste(OTHER_KEY);
    click("Add");
    choose("groq");
    paste(THIRD_KEY);
    click("Add");
    expect(config()).toEqual(saved(gemini(KEY, OTHER_KEY), groq(THIRD_KEY)));
    expect(rows()).toEqual([
      "1Google Gemini•••• 1111first",
      "2Google Gemini•••• 2222backup",
      "3Groq•••• 3333backup",
    ]);
  });

  it("puts a new key beside the provider's others and leaves its model alone", () => {
    const config = renderKept(saved({ ...gemini(KEY), model: "gemini-3.8-flash" }, groq(THIRD_KEY)));
    paste(OTHER_KEY);
    click("Add");
    expect(config()).toEqual(saved({ ...gemini(KEY, OTHER_KEY), model: "gemini-3.8-flash" }, groq(THIRD_KEY)));
  });

  it.each([
    ["nothing", "", "This doesn't look like a whole key."],
    ["a cut key", "AIza", "This doesn't look like a whole key."],
    ["a key with other text", `my key is ${KEY}`, "This doesn't look like a whole key."],
    ["a key that is already there", KEY, "This key is already in the list."],
  ])("refuses %s and points at the field", (_case, value, text) => {
    const onConfigChange = vi.fn();
    render({ config: saved(gemini(KEY)), onConfigChange });
    if (value) paste(value);
    click("Add");
    expect(onConfigChange).not.toHaveBeenCalled();
    expect(message()).toContain(text);
    expect(document.activeElement).toBe(field());
    expect(field().getAttribute("aria-invalid")).toBe("true");
  });

  it("asks for an address instead of a key for Ollama", () => {
    const config = renderKept(EMPTY_CONFIG);
    choose("ollama");
    expect(field().value).toBe(URL_BASE);
    paste("http://192.168.1.5:11434");
    click("Add");
    expect(config()).toEqual({ providers: [OLLAMA], ollamaUrl: "http://192.168.1.5:11434" });
    expect(rows()).toEqual(["1Ollama (local)http://192.168.1.5:11434"]);
  });

  it.each([
    ["keeps a whole key when the screen closes before Add", "gemini", KEY, 1],
    ["drops a cut key when the screen closes before Add", "gemini", "AIza", 0],
    ["adds no Ollama that was only looked at", "ollama", null, 0],
  ])("%s", (_case, provider, value, calls) => {
    const onConfigChange = vi.fn();
    render({ config: EMPTY_CONFIG, onConfigChange });
    choose(provider);
    if (value) paste(value);
    act(() => root.render(null));
    expect(onConfigChange).toHaveBeenCalledTimes(calls);
    if (calls) expect(onConfigChange).toHaveBeenCalledWith(saved(gemini(KEY)));
  });
});

describe("ModelPicker — the saved keys", () => {
  it("says nothing of an order with a single key", () => {
    render({ config: saved(gemini(KEY)), onConfigChange: vi.fn() });
    expect(rows()).toEqual(["1Google Gemini•••• 1111"]);
  });

  it("never writes a whole key on the page", () => {
    render({ config: saved(gemini(KEY)), onConfigChange: vi.fn() });
    expect(container.innerHTML).not.toContain(KEY);
  });

  it.each([
    ["a key past another of its provider", "Google Gemini •••• 2222", saved(gemini(OTHER_KEY, KEY), groq(THIRD_KEY))],
    ["a provider with all its keys past the one before", "Groq •••• 3333", saved(groq(THIRD_KEY), gemini(KEY, OTHER_KEY))],
  ])("moves %s", (_case, entry, expected) => {
    const config = renderKept(saved(gemini(KEY, OTHER_KEY), groq(THIRD_KEY)));
    click(`Move ${entry} up`);
    expect(config()).toEqual(expected);
  });

  it("moves past a provider that has no key", () => {
    const config = renderKept(saved(gemini(KEY), openai(), groq(THIRD_KEY)));
    click("Move Groq •••• 3333 up");
    expect(config()).toEqual(saved(groq(THIRD_KEY), gemini(KEY), openai()));
  });

  it("removes one key, and the provider only with its last", () => {
    const config = renderKept(saved(gemini(KEY, OTHER_KEY), groq(THIRD_KEY)));
    click("Remove Google Gemini •••• 1111");
    expect(config()).toEqual(saved(gemini(OTHER_KEY), groq(THIRD_KEY)));
    click("Remove Google Gemini •••• 2222");
    expect(config()).toEqual(saved(groq(THIRD_KEY)));
  });

  it("marks a provider an older version saved without a key, and counts it out of the order", () => {
    render({ config: saved(openai(), groq(KEY)), onConfigChange: vi.fn() });
    expect(rows()).toEqual(["–OpenAIkey missing", "1Groq•••• 1111"]);
  });

  it("changing a folded-away model keeps the keys", () => {
    const onConfigChange = vi.fn();
    render({ config: saved(gemini(KEY, OTHER_KEY), groq(THIRD_KEY)), onConfigChange });
    expect(document.getElementById("md-model-gemini")).toBeNull();
    click("Choose a model");
    act(() => selectOption(document.getElementById("md-model-gemini") as HTMLSelectElement, "gemini-3.8-flash"));
    expect(onConfigChange).toHaveBeenCalledWith(
      saved({ ...gemini(KEY, OTHER_KEY), model: "gemini-3.8-flash" }, groq(THIRD_KEY)),
    );
  });
});

describe("ModelPicker — never navigates", () => {
  it("clicking every rendered button never calls window.open", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render({ config: saved(gemini(KEY, OTHER_KEY), groq(THIRD_KEY)), onConfigChange: vi.fn(), externalChatFavorite: "claude" });
    for (const button of Array.from(container.querySelectorAll("button"))) act(() => button.click());
    expect(open).not.toHaveBeenCalled();
  });
});

describe("ModelPicker — favorite free AI app", () => {
  it("lists every external chat provider plus a None option as radio inputs", () => {
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn() });
    click("No key? Use a free AI chat");
    const radios = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    const labels = radios.map((r) => r.closest("label")?.textContent);
    expect(labels).toEqual([
      "None",
      "ChatGPT",
      "Claude",
      "Gemini (Google AI Mode)",
      "Gemini",
      "Groq",
    ]);
  });

  it("checks the radio matching the current externalChatFavorite", () => {
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn(), externalChatFavorite: "claude" });
    click("Favorite free chat: Claude");
    const radios = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    expect(radios.find((r) => r.checked)?.closest("label")?.textContent).toBe("Claude");
  });

  it("picking a favorite only reports the choice", () => {
    const onExternalChatFavoriteChange = vi.fn();
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn(), onExternalChatFavoriteChange });
    click("No key? Use a free AI chat");
    const radios = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    const claudeRadio = radios.find((r) => r.closest("label")?.textContent === "Claude");
    act(() => claudeRadio?.click());
    expect(onExternalChatFavoriteChange).toHaveBeenCalledWith("claude");
  });

  it("picking None reports null", () => {
    const onExternalChatFavoriteChange = vi.fn();
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn(), externalChatFavorite: "groq", onExternalChatFavoriteChange });
    click("Favorite free chat: Groq");
    const radios = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    const noneRadio = radios.find((r) => r.closest("label")?.textContent === "None");
    act(() => noneRadio?.click());
    expect(onExternalChatFavoriteChange).toHaveBeenCalledWith(null);
  });
});

describe("ModelPicker — glossary link", () => {
  it("links to the default glossary URL, or a custom one when given", () => {
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn() });
    expect((container.querySelector(".md-glossary-link") as HTMLAnchorElement).href).toContain(
      "ai-glossary.html",
    );

    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn(), glossaryUrl: "https://example.com/glossary" });
    expect((container.querySelector(".md-glossary-link") as HTMLAnchorElement).href).toBe(
      "https://example.com/glossary",
    );
  });
});

describe("ModelPicker — locale", () => {
  it("defaults to English, ltr", () => {
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn() });
    expect(container.querySelector(".md-picker")?.getAttribute("dir")).toBe("ltr");
    expect(container.querySelector(".md-lead")?.textContent).toMatch(/^To turn the AI on/);
  });

  it("renders French labels when locale is fr", () => {
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn(), locale: "fr" });
    expect(container.querySelector(".md-picker")?.getAttribute("dir")).toBe("ltr");
    expect(container.querySelector(".md-lead")?.textContent).toMatch(/^Pour activer l'IA/);
    expect(container.querySelector(".md-glossary-link")?.textContent).toContain("Nouveau dans les agents IA");
  });

  it("renders Hebrew labels and sets dir=rtl when locale is he", () => {
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn(), locale: "he" });
    expect(container.querySelector(".md-picker")?.getAttribute("dir")).toBe("rtl");
    expect(container.querySelector(".md-step")?.textContent).toBe("1. בוחרים שירות");
  });

  it("keeps provider names in English regardless of locale", () => {
    render({
      config: { providers: [{ provider: "gemini", model: "gemini-2.0-flash", apiKeys: ["k"] }], ollamaUrl: "" },
      onConfigChange: vi.fn(),
      locale: "he",
    });
    expect(container.querySelector(".md-provider-name")?.textContent).toContain("Google Gemini");
  });
});

describe("ModelPicker — live model list", () => {
  const originalFetch = globalThis.fetch;
  const geminiConfig = (apiKeys: string[], model = "gemini-2.0-flash"): AgentConfig => ({
    providers: [{ provider: "gemini", model, apiKeys }],
    ollamaUrl: "",
  });
  const options = () => Array.from(container.querySelectorAll("#md-model-gemini option")).map((o) => o.textContent);
  const settle = () => act(() => vi.advanceTimersByTimeAsync(1000));

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
  });

  it("offers what the key can use now, and keeps showing the saved model", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ models: [{ name: "models/gemini-9-flash", supportedGenerationMethods: ["generateContent"] }] }),
      ),
    );

    render({ config: geminiConfig([KEY]), onConfigChange: vi.fn() });
    click("Choose a model");
    await settle();

    expect(options()).toEqual(["gemini-2.0-flash", "gemini-9-flash"]);
  });

  it.each([
    ["the saved key is too short to ask with", ["AIza"], 0],
    ["the provider refuses the key", [KEY], 1],
  ])("keeps the bundled list when %s", async (_case, apiKeys, requests) => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 401 }));
    globalThis.fetch = fetchMock;

    render({ config: geminiConfig(apiKeys, "gemini-3.5-flash-lite"), onConfigChange: vi.fn() });
    click("Choose a model");
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(requests);
    expect(options()).toEqual(["gemini-3.5-flash-lite", "gemini-3.8-flash"]);
  });

  it("asks no provider for its models while they are folded away", async () => {
    const fetchMock = vi.fn(async () => new Response("{}"));
    globalThis.fetch = fetchMock;

    render({ config: geminiConfig([KEY]), onConfigChange: vi.fn() });
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
