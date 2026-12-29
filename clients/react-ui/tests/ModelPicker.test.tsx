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

const KEY = "k".repeat(39);
const OTHER_KEY = `${"k".repeat(35)}wxyz`;
const URL_BASE = "http://localhost:11434";

function buttonWith(text: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent === text || b.getAttribute("aria-label") === text,
  );
  if (!found) throw new Error(`No button "${text}"`);
  return found;
}

const click = (text: string): void => act(() => buttonWith(text).click());

function checkboxOf(provider: string): HTMLInputElement {
  const label = Array.from(container.querySelectorAll<HTMLLabelElement>(".md-choice")).find((l) =>
    l.textContent?.startsWith(provider),
  );
  const input = label?.querySelector("input");
  if (!input) throw new Error(`${provider} isn't offered`);
  return input;
}

const tick = (provider: string): void => act(() => checkboxOf(provider).click());

function write(ariaLabel: string, value: string): void {
  const input = container.querySelector<HTMLInputElement>(`input[aria-label="${ariaLabel}"]`);
  if (!input) throw new Error(`No field "${ariaLabel}"`);
  act(() => setNativeInputValue(input, value));
}

const saved = (...providers: AgentConfig["providers"]): AgentConfig => ({ providers, ollamaUrl: URL_BASE });
const GEMINI = { provider: "gemini", model: "gemini-3.5-flash-lite", apiKeys: [KEY] } as const;
const GROQ = { provider: "groq", model: "openai/gpt-oss-20b", apiKeys: [KEY] } as const;
const providerNames = (): (string | null)[] =>
  Array.from(container.querySelectorAll(".md-provider-name")).map((e) => e.textContent);

describe("ModelPicker — nothing saved yet", () => {
  it("opens on every provider, the ones with a free key first and none ticked", () => {
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn() });
    expect(providerNames()).toEqual(["Google Gemini", "Groq", "Anthropic Claude", "OpenAI", "Ollama (local)"]);
    expect(container.querySelectorAll(".md-badge-free")).toHaveLength(2);
    expect(container.querySelector(".md-choice input:checked")).toBeNull();
    expect(buttonWith("Save").disabled).toBe(true);
  });

  it("saves several providers at once, in the order they were ticked", () => {
    const onConfigChange = vi.fn();
    render({ config: EMPTY_CONFIG, onConfigChange });
    tick("Groq");
    tick("Google Gemini");
    write("Paste it here (Google Gemini)", ` ${KEY} `);
    write("Paste it here (Groq)", OTHER_KEY);
    expect(onConfigChange).not.toHaveBeenCalled();
    click("Save");
    expect(onConfigChange).toHaveBeenCalledExactlyOnceWith(
      saved({ ...GROQ, apiKeys: [OTHER_KEY] }, { ...GEMINI, apiKeys: [KEY] }),
    );
  });

  it("links each ticked provider to its own site", () => {
    render({ config: EMPTY_CONFIG, onConfigChange: vi.fn() });
    tick("Groq");
    const link = container.querySelector<HTMLAnchorElement>(".md-help-link");
    expect(link?.href).toBe("https://console.groq.com/keys");
    expect(link?.target).toBe("_blank");
  });

  it("asks for an address instead of a key for Ollama", () => {
    const onConfigChange = vi.fn();
    render({ config: EMPTY_CONFIG, onConfigChange });
    tick("Ollama");
    write("Its address (Ollama (local))", "http://192.168.1.5:11434");
    click("Save");
    expect(onConfigChange).toHaveBeenCalledWith({
      providers: [{ provider: "ollama", model: "llama3.2", apiKeys: [] }],
      ollamaUrl: "http://192.168.1.5:11434",
    });
  });

  it.each([
    ["nothing", ""],
    ["a cut key", "AIza"],
    ["a key with other text", `my key is ${KEY}`],
  ])("saves nothing and points at the field when %s was pasted", (_case, value) => {
    const onConfigChange = vi.fn();
    render({ config: EMPTY_CONFIG, onConfigChange });
    tick("Google Gemini");
    tick("Groq");
    write("Paste it here (Google Gemini)", KEY);
    if (value) write("Paste it here (Groq)", value);
    click("Save");
    expect(onConfigChange).not.toHaveBeenCalled();
    expect(container.querySelectorAll("[role=alert]")).toHaveLength(1);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Paste it here (Groq)");
  });

  it.each([
    ["keeps a whole key when the screen closes before Save", KEY, 1],
    ["drops a cut key when the screen closes before Save", "AIza", 0],
  ])("%s", (_case, value, calls) => {
    const onConfigChange = vi.fn();
    render({ config: EMPTY_CONFIG, onConfigChange });
    tick("Google Gemini");
    write("Paste it here (Google Gemini)", value);
    act(() => root.render(null));
    expect(onConfigChange).toHaveBeenCalledTimes(calls);
    if (calls) expect(onConfigChange).toHaveBeenCalledWith(saved(GEMINI));
  });
});

describe("ModelPicker — saved providers", () => {
  it("shows which one is first and which are backups", () => {
    render({ config: saved(GEMINI, GROQ), onConfigChange: vi.fn() });
    const cards = Array.from(container.querySelectorAll(".md-provider-card-head")).map((c) => c.textContent);
    expect(cards).toEqual(["Google Geminifirst", "Groqbackup"]);
  });

  it("says nothing of an order with a single provider", () => {
    render({ config: saved(GEMINI), onConfigChange: vi.fn() });
    expect(container.querySelector(".md-badge")).toBeNull();
  });

  it("makes a backup the first one, keys and models untouched", () => {
    const onConfigChange = vi.fn();
    render({ config: saved(GEMINI, GROQ), onConfigChange });
    click("Make Groq the first one");
    expect(onConfigChange).toHaveBeenCalledWith(saved(GROQ, GEMINI));
  });

  it("removes just the provider asked for", () => {
    const onConfigChange = vi.fn();
    render({ config: saved(GEMINI, GROQ), onConfigChange });
    click("Remove Google Gemini");
    expect(onConfigChange).toHaveBeenCalledWith(saved(GROQ));
  });

  it("adds a provider after the saved ones, offering only the others", () => {
    const onConfigChange = vi.fn();
    render({ config: saved(GEMINI), onConfigChange });
    click("+ Add a provider");
    expect(providerNames()).not.toContain("Google Gemini");
    tick("Groq");
    write("Paste it here (Groq)", KEY);
    click("Save");
    expect(onConfigChange).toHaveBeenCalledExactlyOnceWith(saved(GEMINI, GROQ));
    expect(buttonWith("+ Add a provider")).toBeDefined();
  });

  it("cancelling drops what was pasted", () => {
    const onConfigChange = vi.fn();
    render({ config: saved(GEMINI), onConfigChange });
    click("+ Add a provider");
    tick("Groq");
    write("Paste it here (Groq)", KEY);
    click("Cancel");
    expect(onConfigChange).not.toHaveBeenCalled();
    expect(providerNames()).toEqual(["Google Gemini"]);
  });

  it("offers nothing to add once every provider is saved", () => {
    const ids = ["gemini", "groq", "ollama", "anthropic", "openai"] as const;
    render({ config: saved(...ids.map((provider) => ({ provider, model: "m", apiKeys: [KEY] }))), onConfigChange: vi.fn() });
    expect(container.querySelector(".md-add-more-btn")).toBeNull();
  });

  it("marks a provider an older version saved without a key, and counts it out of the order", () => {
    render({ config: saved({ ...GEMINI, apiKeys: [] }, GROQ), onConfigChange: vi.fn() });
    expect(container.querySelector(".md-badge-missing")?.textContent).toBe("key missing");
    expect(container.querySelector(".md-badge-first")).toBeNull();
    expect(container.querySelector(".md-add-key")).not.toBeNull();
  });
});

describe("ModelPicker — model and extra keys", () => {
  const open = (): void => click("Model and extra keys");

  it("keeps them folded away at first", () => {
    render({ config: saved(GEMINI), onConfigChange: vi.fn() });
    expect(container.querySelector("select")).toBeNull();
    open();
    expect((document.getElementById("md-model-gemini") as HTMLSelectElement).value).toBe(GEMINI.model);
  });

  it("changing the model keeps the key", () => {
    const onConfigChange = vi.fn();
    render({ config: saved(GEMINI), onConfigChange });
    open();
    act(() => selectOption(document.getElementById("md-model-gemini") as HTMLSelectElement, "gemini-3.8-flash"));
    expect(onConfigChange).toHaveBeenCalledWith(saved({ ...GEMINI, model: "gemini-3.8-flash" }));
  });

  it("adds a pooled key after the saved one, and refuses a cut one", () => {
    const onConfigChange = vi.fn();
    render({ config: saved(GEMINI), onConfigChange });
    open();
    const input = container.querySelector(".md-add-key input") as HTMLInputElement;
    act(() => setNativeInputValue(input, "AIza"));
    click("Add");
    expect(onConfigChange).not.toHaveBeenCalled();
    act(() => setNativeInputValue(input, OTHER_KEY));
    click("Add");
    expect(onConfigChange).toHaveBeenCalledWith(saved({ ...GEMINI, apiKeys: [KEY, OTHER_KEY] }));
  });

  it("removes one of several keys, showing no more than its end", () => {
    const onConfigChange = vi.fn();
    render({ config: saved({ ...GEMINI, apiKeys: [KEY, OTHER_KEY] }), onConfigChange });
    open();
    expect(container.innerHTML).not.toContain(OTHER_KEY);
    click("Remove the Google Gemini key ••••wxyz");
    expect(onConfigChange).toHaveBeenCalledWith(saved(GEMINI));
  });

  it("offers no way to remove the only key but removing the provider", () => {
    render({ config: saved(GEMINI), onConfigChange: vi.fn() });
    open();
    expect(container.querySelector(".md-key-row")).not.toBeNull();
    expect(container.querySelector(".md-key-row button")).toBeNull();
  });

  it("editing Ollama's address updates config.ollamaUrl, not a provider entry", () => {
    const onConfigChange = vi.fn();
    const config = saved({ provider: "ollama", model: "llama3.2", apiKeys: [] });
    render({ config, onConfigChange });
    click("Model and address");
    act(() => setNativeInputValue(document.getElementById("md-ollama-url") as HTMLInputElement, "http://example.com:11434"));
    expect(onConfigChange).toHaveBeenCalledWith({ ...config, ollamaUrl: "http://example.com:11434" });
  });
});

describe("ModelPicker — never navigates", () => {
  it("clicking every rendered button never calls window.open", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render({ config: saved({ ...GEMINI, apiKeys: [KEY, OTHER_KEY] }, GROQ), onConfigChange: vi.fn(), externalChatFavorite: "claude" });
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
    expect(container.querySelector(".md-choices legend")?.textContent).toBe("1. בוחרים שירות, אחד או כמה");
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
  const gemini = (apiKeys: string[], model = "gemini-2.0-flash"): AgentConfig => ({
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

    render({ config: gemini([KEY]), onConfigChange: vi.fn() });
    click("Model and extra keys");
    await settle();

    expect(options()).toEqual(["gemini-2.0-flash", "gemini-9-flash"]);
  });

  it.each([
    ["the saved key is too short to ask with", ["AIza"], 0],
    ["the provider refuses the key", [KEY], 1],
  ])("keeps the bundled list when %s", async (_case, apiKeys, requests) => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 401 }));
    globalThis.fetch = fetchMock;

    render({ config: gemini(apiKeys, "gemini-3.5-flash-lite"), onConfigChange: vi.fn() });
    click("Model and extra keys");
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(requests);
    expect(options()).toEqual(["gemini-3.5-flash-lite", "gemini-3.8-flash"]);
  });

  it("asks no provider for its models while they are folded away", async () => {
    const fetchMock = vi.fn(async () => new Response("{}"));
    globalThis.fetch = fetchMock;

    render({ config: gemini([KEY]), onConfigChange: vi.fn() });
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
