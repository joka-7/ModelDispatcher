import { useId, useState } from "react";
import { PROVIDERS, type AgentConfig, type ProviderCredential } from "modeldispatcher-browser-agent";
import { changeProvider, isUsable, looksLikeKey, makeFirst, removeProvider } from "./config.js";
import { Disclosure } from "./Disclosure.js";
import type { ModelPickerStrings } from "./i18n.js";
import { ModelSelect } from "./ModelSelect.js";

/** `null` when there is nothing to fall back to, so an order says nothing. */
export type ProviderRole = "first" | "backup" | null;

export interface ProviderCardProps {
  readonly credential: ProviderCredential;
  readonly role: ProviderRole;
  readonly config: AgentConfig;
  readonly onConfigChange: (config: AgentConfig) => void;
  readonly strings: ModelPickerStrings;
}

const SHOWN_KEY_END = 4;

/** Enough of a key to tell two apart. A key too short to hide the rest shows nothing. */
function maskKey(key: string): string {
  return `••••${key.length >= SHOWN_KEY_END * 3 ? key.slice(-SHOWN_KEY_END) : ""}`;
}

/** One saved provider: its place in the order, and the rest one tap away. */
export function ProviderCard({
  credential,
  role,
  config,
  onConfigChange,
  strings: s,
}: ProviderCardProps): JSX.Element {
  const { provider } = credential;
  const info = PROVIDERS[provider];
  const hasNoKey = !isUsable(credential);
  return (
    <div className="md-provider-card">
      <div className="md-provider-card-head">
        <span className="md-provider-name">{info.name}</span>
        {hasNoKey && <span className="md-badge md-badge-missing">{s.missingKeyBadge}</span>}
        {role === "first" && <span className="md-badge md-badge-first">{s.firstBadge}</span>}
        {role === "backup" && <span className="md-badge md-badge-muted">{s.backupBadge}</span>}
        <button
          type="button"
          className="md-remove-btn"
          aria-label={s.removeProviderLabel(info.name)}
          onClick={() => onConfigChange(removeProvider(config, provider))}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
          </svg>
        </button>
      </div>
      {role === "backup" && (
        <button
          type="button"
          className="md-link-btn"
          aria-label={s.makeFirstLabel(info.name)}
          onClick={() => onConfigChange(makeFirst(config, provider))}
        >
          {s.makeFirst}
        </button>
      )}
      <Disclosure
        key={hasNoKey ? "no-key" : "ready"}
        label={info.noKey ? s.localDetails : s.details}
        isOpenAtFirst={hasNoKey}
      >
        <div className="md-field">
          <label htmlFor={`md-model-${provider}`}>{s.modelLabel}</label>
          <ModelSelect
            credential={credential}
            ollamaUrl={config.ollamaUrl}
            onChange={(model) => onConfigChange(changeProvider(config, provider, { model }))}
          />
        </div>
        {info.noKey ? (
          <div className="md-field">
            <label htmlFor="md-ollama-url">{s.urlLabel(info.name)}</label>
            <input
              id="md-ollama-url"
              className="md-input"
              dir="ltr"
              type="url"
              placeholder={info.placeholder}
              value={config.ollamaUrl}
              onChange={(event) => onConfigChange({ ...config, ollamaUrl: event.target.value })}
            />
          </div>
        ) : (
          <KeyList
            name={info.name}
            placeholder={info.placeholder}
            infoUrl={info.infoUrl}
            keys={credential.apiKeys}
            onChange={(apiKeys) => onConfigChange(changeProvider(config, provider, { apiKeys }))}
            strings={s}
          />
        )}
      </Disclosure>
    </div>
  );
}

interface KeyListProps {
  readonly name: string;
  readonly placeholder: string;
  readonly infoUrl: string;
  readonly keys: readonly string[];
  readonly onChange: (keys: string[]) => void;
  readonly strings: ModelPickerStrings;
}

/** The provider's pooled keys. The last one goes only with the provider itself. */
function KeyList({ name, placeholder, infoUrl, keys, onChange, strings: s }: KeyListProps): JSX.Element {
  const saved = [...new Set(keys)];
  const [draft, setDraft] = useState("");
  const [isWrong, setIsWrong] = useState(false);
  const inputId = useId();

  function add(): void {
    if (!looksLikeKey(draft)) {
      setIsWrong(true);
      return;
    }
    onChange([...new Set([...saved, draft.trim()])]);
    setDraft("");
    setIsWrong(false);
  }

  return (
    <div className="md-field">
      <label htmlFor={inputId}>{s.apiKeyLabel(name, saved.length)}</label>
      {saved.length > 0 && (
        <ul className="md-key-list">
          {saved.map((key) => (
            <li className="md-key-row" key={key}>
              <span dir="ltr">{maskKey(key)}</span>
              {saved.length > 1 && (
                <button
                  type="button"
                  className="md-link-btn"
                  aria-label={s.removeKeyLabel(name, maskKey(key))}
                  onClick={() => onChange(saved.filter((k) => k !== key))}
                >
                  {s.removeKey}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="md-add-key">
        <input
          id={inputId}
          className="md-input"
          dir="ltr"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          aria-invalid={isWrong}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="button" className="md-add-btn" disabled={!draft} onClick={add}>
          {s.addKey}
        </button>
      </div>
      {isWrong && (
        <p className="md-error" role="alert">
          {s.incompleteKey}
        </p>
      )}
      <a className="md-help-link" href={infoUrl} target="_blank" rel="noreferrer">
        {s.openSiteStep}
      </a>
    </div>
  );
}
