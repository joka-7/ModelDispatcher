import { useEffect, useId, useRef, useState } from "react";
import { PROVIDERS, type AgentConfig, type ProviderId } from "modeldispatcher-browser-agent";
import { addEntry, listEntries, looksLikeKey } from "./config.js";
import type { ModelPickerStrings } from "./i18n.js";

/** The ones a key can be had for without paying come first, the local one, which takes the most setting up, last. */
const ORDER = ["gemini", "groq", "anthropic", "openai", "ollama"] as const satisfies readonly ProviderId[];
const HAS_FREE_KEY: readonly ProviderId[] = ["gemini", "groq"];

export interface KeyFormProps {
  readonly config: AgentConfig;
  readonly onConfigChange: (config: AgentConfig) => void;
  readonly strings: ModelPickerStrings;
}

interface Message {
  readonly text: string;
  readonly isError: boolean;
}

/** Choose a provider, follow its link, paste the key, add. Then it is empty for the next key. */
export function KeyForm({ config, onConfigChange, strings: s }: KeyFormProps): JSX.Element {
  const [provider, setProvider] = useState<ProviderId>(ORDER[0]);
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const info = PROVIDERS[provider];
  const isError = message?.isError ?? false;

  // Leaving the screen with a whole key pasted and "Add" not pressed keeps the key.
  const unsaved = useRef({ config, provider, value, onConfigChange });
  useEffect(() => {
    unsaved.current = { config, provider, value, onConfigChange };
  });
  useEffect(
    () => () => {
      const last = unsaved.current;
      if (PROVIDERS[last.provider].noKey || !looksLikeKey(last.value)) return;
      last.onConfigChange(addEntry(last.config, last.provider, last.value));
    },
    [],
  );

  function choose(next: ProviderId): void {
    if (PROVIDERS[next].noKey) setValue(config.ollamaUrl);
    else if (info.noKey) setValue("");
    setProvider(next);
    setMessage(null);
  }

  function refuse(text: string): void {
    setMessage({ text, isError: true });
    inputRef.current?.focus();
  }

  function add(): void {
    if (info.noKey ? !value.trim() : !looksLikeKey(value)) {
      refuse(info.noKey ? s.missingAddress : s.incompleteKey);
      return;
    }
    if (listEntries(config).some((e) => e.provider === provider && e.key === value.trim())) {
      refuse(s.knownKey);
      return;
    }
    onConfigChange(addEntry(config, provider, value));
    if (!info.noKey) setValue("");
    setMessage({ text: s.added(info.name), isError: false });
  }

  return (
    <div className="md-key-form">
      <label className="md-step" htmlFor={`${id}-provider`}>
        1. {s.chooseStep}
      </label>
      <select
        id={`${id}-provider`}
        className="md-select"
        value={provider}
        onChange={(event) => {
          const next = ORDER.find((p) => p === event.target.value);
          if (next) choose(next);
        }}
      >
        {ORDER.map((p) => (
          <option key={p} value={p}>
            {PROVIDERS[p].name}
            {HAS_FREE_KEY.includes(p) ? ` (${s.freeKey})` : ""}
            {PROVIDERS[p].noKey ? ` (${s.noKey})` : ""}
          </option>
        ))}
      </select>
      <p className="md-step">
        2.{" "}
        <a className="md-help-link" href={info.infoUrl} target="_blank" rel="noreferrer">
          {info.noKey ? s.installStep : s.openSiteStep}
        </a>
      </p>
      <label className="md-step" htmlFor={`${id}-value`}>
        3. {info.noKey ? s.addressStep : s.pasteStep}
      </label>
      <input
        ref={inputRef}
        id={`${id}-value`}
        className="md-input"
        dir="ltr"
        type={info.noKey ? "url" : "password"}
        autoComplete="off"
        spellCheck={false}
        placeholder={info.placeholder}
        aria-invalid={isError}
        aria-describedby={`${id}-message`}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setMessage(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") add();
        }}
      />
      <p id={`${id}-message`} role="status" className={isError ? "md-message md-message-error" : "md-message"}>
        {message?.text}
      </p>
      <button type="button" className="md-add-btn" onClick={add}>
        {s.add}
      </button>
    </div>
  );
}
