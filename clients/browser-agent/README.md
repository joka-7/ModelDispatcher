# modeldispatcher-browser-agent

A browser-native, bring-your-own-key AI agent core. The client-side sibling
to `model-dispatcher` for apps with **no backend** to run the Python gateway
on: talks directly to Gemini, OpenAI, Anthropic, Groq, or a local Ollama from
the browser, using whatever key(s) the end user supplies. No vendor SDK, no
server, nothing sent anywhere but the provider itself.

`AgentConfig` is a **fallback list**, not a single selection: configure more
than one provider (and more than one pooled key per provider), and
`complete`/`streamComplete`/`streamChat` try each candidate in order,
falling through to the next key or provider on failure instead of failing
the whole request — the same idea as the Python core's fallback chain,
running client-side.

Extracted from four apps (StepByLearn, JobFlowTracker, KanDOne, HighFive)
that had each independently built the same thing — one canonical provider
registry, request/response handling, and streaming parser instead of four
near-duplicate copies.

## Install

```bash
npm install modeldispatcher-browser-agent
```

(Published to the public npm registry — no `.npmrc` or token needed.)

## Usage

```ts
import { loadConfig, complete, streamChat, PROVIDERS, MODEL_OPTIONS } from "modeldispatcher-browser-agent";

// Reads the whole fallback list from localStorage by default (one JSON
// blob under "aiConfig"); pass a ConfigStorage + ConfigKeys to use your
// app's own key name.
const cfg = loadConfig();
// cfg.providers: [{ provider: "gemini", model: "gemini-3.5-flash-lite", apiKeys: ["AIza-..."] }, ...]
// cfg.ollamaUrl: "http://localhost:11434"

// One-shot, full text back — tries cfg.providers in order, and each
// provider's own pooled keys in order, until one succeeds:
const answer = await complete(cfg, "Summarise this in one sentence: ...");

// One-shot, incremental text back:
await streamComplete(cfg, "Write a haiku", { onChunk: (text) => render(text) });

// Multi-turn chat — normalises a raw UI message list (role validation,
// user-first ordering, merging) before dispatching:
await streamChat(cfg, uiMessages, {
  systemInstruction: "You are a helpful assistant.",
  onChunk: (text) => render(text),
});
```

`PROVIDERS` is the canonical registry (name, default model, key placeholder,
where to get a key) and `MODEL_OPTIONS`/`modelOptionsFor(id)` a curated
shortlist of current models per vendor — together enough to render a
provider `<select>` and a model `<select>`, the same shape every app's
`APIKeySettings`/`Settings` screen already builds by hand.

### Pictures

A user turn can carry pictures, in every entry point (`complete`,
`streamComplete`, `streamChat`, `runWithTools`):

```ts
import { complete, imageFromDataUrl } from "modeldispatcher-browser-agent";

const image = imageFromDataUrl(canvas.toDataURL("image/jpeg", 0.85));
await complete(cfg, [{ role: "user", content: "What is in this picture?", images: [image] }]);
```

- **Fallback works the same.** A provider whose model can't see refuses the
  request and the next one gets the picture. Ollama doesn't refuse by itself,
  so its model is looked up first (`/api/show`).
- **Which models see:** the current Gemini, Claude and OpenAI chat models do.
  On Groq and Ollama it depends on the model; the default ones are text-only.
- **Shrink before sending.** Pictures go as they are: providers limit the size
  and number per request, and charge by resolution. About 1500 px on the long
  side is plenty for most questions.
- **`timeoutMs`** raises the 60-second limit per request, which a local model
  looking at a picture can exceed.
- After a picture, `out.messages` from `runWithTools` holds it too, so
  continuing that conversation sends (and pays for) it again.

### Models that get retired

Vendors retire models every few months. Nothing here depends on the bundled
`MODEL_OPTIONS` staying current:

- **`listModels(call, signal?)`** asks the provider, with the user's own key,
  which chat models that key can use now. `<ModelPicker>` uses it as soon as a
  key is entered, and falls back to `MODEL_OPTIONS` when it can't.
- **A request to a retired model recovers by itself.** `complete`,
  `streamComplete`, `streamChat` and `runWithTools` look up the current list,
  retry on the closest successor (same line and size, newest version; up to
  three, as a listed model can still be refused),
  and report it:

```ts
await streamChat(cfg, messages, {
  onChunk: render,
  onModelReplaced: (r) => {
    saveConfig(applyModelReplacement(loadConfig(), r)); // go straight there next time
    notify(`${r.from} was retired, now using ${r.to}`);
  },
});
```

It never switches to a premium tier (`opus`, `pro`) the user hadn't chosen; if
nothing suitable is offered, the original error stands and the next configured
provider is tried.

### Fallback errors

```ts
import { NoProviderConfiguredError, AllProvidersExhaustedError } from "modeldispatcher-browser-agent";

try {
  await complete(cfg, prompt);
} catch (err) {
  if (err instanceof NoProviderConfiguredError) {
    // cfg.providers has nothing usable — send the visitor to AI settings.
  } else if (err instanceof AllProvidersExhaustedError) {
    // Every configured provider/key was tried. err.attempts is
    // [{ provider, error }, ...] for a detailed failure message.
  } else {
    throw err;
  }
}
```

A streaming call (`streamComplete`/`streamChat`) only falls back **before**
the first chunk of a given candidate reaches `onChunk`. Once any text has
streamed, a later failure on that same candidate is thrown immediately
instead of silently retried on the next provider — the caller has already
rendered a partial answer, and switching providers mid-stream would
duplicate or contradict it rather than complete it.

## Tool calling: `runWithTools`

Let the model call functions that run in the browser — reading the user's
own data from the device, looking something up — until it answers. The same
bounded loop as the Python core's `AgentLoop`, with every provider:

```ts
import { loadConfig, runWithTools, type Tool } from "modeldispatcher-browser-agent";

const getHoldings: Tool = {
  spec: {
    name: "get_holdings",
    description: "The user's holdings, read from this device",
    parameters: { type: "object", properties: {} },
  },
  run: async () => JSON.stringify(await store.holdings()),
};

const out = await runWithTools(loadConfig(), [{ role: "user", content: "Am I too concentrated?" }], {
  tools: [getHoldings],
  systemInstruction: "Answer from the user's own data.",
  onToolResult: (call) => showStatus(`Looked at ${call.name}…`),
});
out.text;       // the answer
out.toolsUsed;  // ["get_holdings"]
out.messages;   // the whole conversation, tool turns included, to continue it
```

- **Every provider.** Gemini, OpenAI, Anthropic, Groq and Ollama (a
  tool-capable local model). The history is kept in one neutral form
  (`ToolChatMessage`) and translated to each provider's format per turn, so
  fallback still works: if a provider fails on turn 3, the next one picks up
  the conversation where it stopped.
- **Tools run on the device, one at a time, in the order asked**, so a write
  lands before a later read. Whatever a tool returns is what the model reads;
  if it throws, or the model names a tool that doesn't exist, the model gets
  the error text and can recover instead of the run failing.
- **Bounded.** At most `maxSteps` model turns (default 6). A run that hits the
  limit returns `stopReason: "max_steps"`: the last turn's tools have run, but
  the model never saw their results, and `text` is whatever it said alongside
  asking for them (often empty).
- **A blocked or cut-off reply counts as a failure**, not an answer: a safety
  block, a refusal, or a tool call cut off by the token limit moves the turn to
  the next configured provider, as an HTTP error would.
- **One system prompt.** `systemInstruction` if given, else every system turn
  in `messages`, joined; the same text whichever provider runs.
- **Not streamed.** A turn can end in tool calls rather than text, so there is
  no single text stream; use `onToolResult` to show progress.
- **Schemas.** Keep `parameters` to the JSON Schema subset every provider
  accepts (`type`, `properties`, `required`, `description`, `enum`, `items`).
  Gemini rejects the rest, so `additionalProperties` and `$schema` are dropped
  for it, and a tool with no properties is declared without `parameters`;
  `default`, `const`, `$ref`/`$defs` and `oneOf` are not translated, so avoid
  them. After a fallback into Gemini, calls another provider made carry
  Google's placeholder thought signature.
- **Tools don't receive the abort signal**: an abort takes effect at the next
  provider call.

## No-API-key escape hatch: `openExternalChat`

For a user with no API key configured (or who just doesn't want to set one
up), `openExternalChat` hands their question off to a free, public AI chat
product instead — ChatGPT, Claude, Gemini (via Google Search's AI Mode), or
Groq — opening it in a new tab with the question pre-filled where the
product supports that, and always copying the question to the clipboard too
as a fallback:

```ts
import { openExternalChat, EXTERNAL_CHAT_PROVIDERS } from "modeldispatcher-browser-agent";

const result = await openExternalChat("claude", "Summarise this in one sentence: ...");
// result.prefilled        — true if the question actually made it into the URL
// result.copiedToClipboard — true if it's also on the clipboard, for pasting
```

`EXTERNAL_CHAT_PROVIDERS` lists the five supported products for rendering a
picker, the same way `PROVIDERS` does for the BYOK providers above: ChatGPT,
Claude, Gemini (Google AI Mode's `udm=50` search, the only reliable prefill
target for "ask Google's AI this"), Gemini (the real `gemini.google.com/app`,
under id `geminiApp`, distinct from the AI-Mode entry), and Groq.

**Why this needs a clipboard fallback at all:** the URL query parameters that
pre-fill a provider's chat box (`claude.ai/new?q=...`, `chatgpt.com/?q=...`,
Google Search's `udm=50` AI Mode) are undocumented, reverse-engineered
conventions — not a stable API any vendor promises to keep working. Groq has
no known one at all, so it just opens the plain homepage. `openExternalChat`
always copies the question to the clipboard regardless, so a broken or
removed parameter never means the user's question is lost, just that they
paste instead of finding it already typed in.

## Saving a favorite for the escape hatch: `loadExternalChatFavorite`

`openExternalChat` is an *action* — it navigates the instant it's called, so
it belongs on a button next to wherever the user is actually about to ask
something, never inside a settings screen (clicking a settings option should
never itself open a new tab). What *does* belong in settings is letting the
visitor pick and save **which** free product they'd reach for, ahead of
time — that's what this is for:

```ts
import {
  loadExternalChatFavorite,
  saveExternalChatFavorite,
} from "modeldispatcher-browser-agent";

// Settings screen: save the pick. No network call, no navigation.
saveExternalChatFavorite("claude");

// Wherever the user composes a question: read it back to decide what
// the "ask externally" button should say/do.
const favorite = loadExternalChatFavorite(); // "claude" | null
if (favorite) {
  await openExternalChat(favorite, currentQuestion);
}
```

Deliberately separate storage from `loadConfig`/`saveConfig` (BYOK
provider/key/model) — picking a favorite here has nothing to do with which
BYOK provider is configured, and a settings screen commonly offers both as
independent, unrelated choices.

## Making it optional per app: `resolveDispatcherFeatures`

Adopting this doesn't have to be all-or-nothing on day one. Two independent,
developer-set flags — never a switch an end user sees — decide what an app
actually turns on:

```ts
// modeldispatcher.config.ts — your app's own config module, not exported to users
import { resolveDispatcherFeatures } from "modeldispatcher-browser-agent";

export const dispatcherFeatures = resolveDispatcherFeatures({
  ui: import.meta.env.VITE_MODEL_DISPATCHER_UI !== "false",
  dispatch: import.meta.env.VITE_MODEL_DISPATCHER_DISPATCH !== "false",
});
```

```tsx
function AiSettingsScreen() {
  // .ui: render <ModelPicker>/<AskExternallyButton>, or this app's own settings screen.
  return dispatcherFeatures.ui ? <ModelPicker {...props} /> : <LegacyAiSettings />;
}

async function askAi(question: string) {
  // .dispatch: route through complete()'s fallback dispatch, or this app's own call path.
  return dispatcherFeatures.dispatch ? complete(loadConfig(), question) : legacyAskAi(question);
}
```

Both default to `true` — resolving with no overrides at all turns everything
on — so an app opts *out* per feature during a gradual rollout rather than
opting in from a cold start. This package never reads environment variables
itself (every bundler exposes them differently); your app's config module
resolves its own env var and passes the boolean in. Full pattern, including
the non-Vite env var forms: [`docs/USAGE.md`](../../docs/USAGE.md).

## What's in scope, what isn't

This package owns the generic "talk to a provider" plumbing: provider
configs, request/response translation, SSE/NDJSON stream parsing, retry on
429/5xx, cross-provider/cross-key fallback dispatch, timeout/abort handling,
Ollama URL validation, chat-history normalisation, and the tool-calling loop
(translating tool calls and results per provider). It deliberately does
**not** know about any app's actual
prompts or business logic (job-search coaching, trip parsing, whatever) —
that stays in each app, calling through this the same way
`services/llm_model_dispatcher.py` in AppMyTrip calls through the Python
gateway without the gateway knowing what a "trip" is.

## Testing

```bash
npm run typecheck
npm test
```

All tests run against mocked `fetch`/`ReadableStream`/`window.open`/
clipboard — no real network, no real API key needed.
