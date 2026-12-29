import { useEffect, useId, useRef, useState } from "react";
import { PROVIDERS, type AgentConfig, type ProviderId } from "modeldispatcher-browser-agent";
import { addProviders, isDraftComplete, type ProviderDraft } from "./config.js";
import type { ModelPickerStrings } from "./i18n.js";

/** The ones a key can be had for without paying come first, the local one, which takes the most setting up, last. */
const ORDER: readonly ProviderId[] = ["gemini", "groq", "anthropic", "openai", "ollama"];
const HAS_FREE_KEY: readonly ProviderId[] = ["gemini", "groq"];

export interface ProviderSetupProps {
  readonly config: AgentConfig;
  readonly onConfigChange: (config: AgentConfig) => void;
  /** After saving, or on cancelling. */
  readonly onClose: () => void;
  readonly canCancel: boolean;
  readonly strings: ModelPickerStrings;
}

/** Tick one or more providers, follow the link of each, paste its key, save once. */
export function ProviderSetup({
  config,
  onConfigChange,
  onClose,
  canCancel,
  strings: s,
}: ProviderSetupProps): JSX.Element {
  const [drafts, setDrafts] = useState<readonly ProviderDraft[]>([]);
  const [isChecked, setIsChecked] = useState(false);
  const idPrefix = useId();
  const offered = ORDER.filter((id) => !config.providers.some((p) => p.provider === id));

  // Leaving the screen with a whole key pasted and "Save" not pressed keeps the key.
  const unsaved = useRef({ config, drafts, onConfigChange });
  useEffect(() => {
    unsaved.current = { config, drafts, onConfigChange };
  });
  useEffect(
    () => () => {
      const last = unsaved.current;
      const complete = last.drafts.filter(isDraftComplete);
      if (complete.length > 0) last.onConfigChange(addProviders(last.config, complete));
    },
    [],
  );

  function toggle(provider: ProviderId): void {
    setDrafts((now) =>
      now.some((d) => d.provider === provider)
        ? now.filter((d) => d.provider !== provider)
        : [...now, { provider, value: PROVIDERS[provider].noKey ? config.ollamaUrl : "" }],
    );
  }

  function write(provider: ProviderId, value: string): void {
    setDrafts((now) => now.map((d) => (d.provider === provider ? { ...d, value } : d)));
  }

  function close(): void {
    unsaved.current = { ...unsaved.current, drafts: [] };
    setDrafts([]);
    onClose();
  }

  function save(): void {
    const incomplete = drafts.find((draft) => !isDraftComplete(draft));
    if (incomplete) {
      setIsChecked(true);
      document.getElementById(`${idPrefix}-${incomplete.provider}`)?.focus();
      return;
    }
    onConfigChange(addProviders(config, drafts));
    close();
  }

  return (
    <div className="md-setup">
      <p className="md-lead">{s.intro}</p>
      <fieldset className="md-choices">
        <legend className="md-heading">{s.chooseStep}</legend>
        {offered.map((id) => {
          const info = PROVIDERS[id];
          const draft = drafts.find((d) => d.provider === id);
          const inputId = `${idPrefix}-${id}`;
          const isWrong = isChecked && draft !== undefined && !isDraftComplete(draft);
          return (
            <div key={id} className={draft ? "md-provider-card md-provider-card-on" : "md-provider-card"}>
              <label className="md-choice">
                <input type="checkbox" checked={draft !== undefined} onChange={() => toggle(id)} />
                <span className="md-provider-name">{info.name}</span>
                {HAS_FREE_KEY.includes(id) && <span className="md-badge md-badge-free">{s.freeKeyBadge}</span>}
                {info.noKey && <span className="md-badge md-badge-muted">{s.noKeyBadge}</span>}
              </label>
              {draft && (
                <div className="md-steps">
                  <p className="md-step">
                    2.{" "}
                    <a
                      className="md-help-link"
                      href={info.infoUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`${info.noKey ? s.installStep : s.openSiteStep} (${info.name})`}
                    >
                      {info.noKey ? s.installStep : s.openSiteStep}
                    </a>
                  </p>
                  <label className="md-step" htmlFor={inputId}>
                    3. {info.noKey ? s.addressStep : s.pasteStep}
                  </label>
                  <input
                    id={inputId}
                    className="md-input"
                    dir="ltr"
                    type={info.noKey ? "url" : "password"}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={info.placeholder}
                    aria-label={`${info.noKey ? s.addressStep : s.pasteStep} (${info.name})`}
                    aria-invalid={isWrong}
                    {...(isWrong ? { "aria-describedby": `${inputId}-error` } : {})}
                    value={draft.value}
                    onChange={(event) => write(id, event.target.value)}
                  />
                  {isWrong && (
                    <p id={`${inputId}-error`} className="md-error" role="alert">
                      {s.incompleteKey}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </fieldset>
      <button type="button" className="md-add-btn" disabled={drafts.length === 0} onClick={save}>
        {s.save}
      </button>
      {canCancel && (
        <button type="button" className="md-link-btn" onClick={close}>
          {s.cancel}
        </button>
      )}
    </div>
  );
}
