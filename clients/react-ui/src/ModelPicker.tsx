/**
 * The one AI model/agent settings screen every app renders identically.
 *
 * Purely presentational and controlled, matching the KeyWizard convention in
 * `templates/vercel-app`: it owns no persistence and knows nothing about
 * `localStorage` or any app's business logic, only `AgentConfig` in and a
 * changed `AgentConfig` out. Wire it to `loadConfig`/`saveConfig` from
 * `modeldispatcher-browser-agent` (or your own store) at the call site.
 *
 * With nothing saved it opens on three steps: tick one or more providers,
 * open each one's site for a key, paste it. After that it lists what is
 * saved. `config.providers` is a fallback *list*: the dispatcher tries each
 * in order, so the first is the one in use and the rest are backups. Models
 * and extra pooled keys are there, folded away, since few people need them.
 *
 * Settings only: nothing rendered here ever calls `openExternalChat`. Picking
 * a favorite free AI app just saves *which* product the user would reach for;
 * the button that actually opens it belongs wherever the user is composing a
 * question, via {@link AskExternallyButton}, not here.
 */

import { useState } from "react";
import {
  EXTERNAL_CHAT_PROVIDERS,
  PROVIDERS,
  type AgentConfig,
  type ExternalChatProviderId,
} from "modeldispatcher-browser-agent";
import { isUsable } from "./config.js";
import { Disclosure } from "./Disclosure.js";
import { dirFor, resolveStrings, type Locale } from "./i18n.js";
import { ProviderCard, type ProviderRole } from "./ProviderCard.js";
import { ProviderSetup } from "./ProviderSetup.js";

const DEFAULT_GLOSSARY_URL = "https://joka-7.github.io/ModelDispatcher/ai-glossary.html";

export interface ModelPickerProps {
  /** The active fallback list. Controlled — this component never mutates it. */
  config: AgentConfig;
  /** Called with the full, updated config on any provider/model/key/URL change. */
  onConfigChange: (config: AgentConfig) => void;
  /** The saved "ask externally" favorite, or `null` if none is picked yet
   * (see `loadExternalChatFavorite` in `modeldispatcher-browser-agent`). */
  externalChatFavorite: ExternalChatProviderId | null;
  /** Called when the user picks or clears a favorite. Persist it yourself
   * (e.g. with `saveExternalChatFavorite`) — this component only reports the
   * choice and never opens anything itself. */
  onExternalChatFavoriteChange: (favorite: ExternalChatProviderId | null) => void;
  /** Where "New to AI agents?" links. Defaults to this project's own glossary. */
  glossaryUrl?: string;
  /** UI language for this component's own labels/buttons/hints. Provider
   * names stay in English regardless (see `i18n.ts`).
   * Defaults to English. Hebrew renders the picker's own markup `dir="rtl"`. */
  locale?: Locale;
}

const EXTERNAL_CHAT_LIST = Object.values(EXTERNAL_CHAT_PROVIDERS);
const PROVIDER_COUNT = Object.keys(PROVIDERS).length;

export function ModelPicker({
  config,
  onConfigChange,
  externalChatFavorite,
  onExternalChatFavoriteChange,
  glossaryUrl = DEFAULT_GLOSSARY_URL,
  locale = "en",
}: ModelPickerProps): JSX.Element {
  const [isAdding, setIsAdding] = useState(false);
  const s = resolveStrings(locale).picker;
  const hasProviders = config.providers.length > 0;
  const usable = config.providers.filter(isUsable);
  const favoriteLabel =
    hasProviders || externalChatFavorite
      ? s.favoriteSummary(externalChatFavorite ? EXTERNAL_CHAT_PROVIDERS[externalChatFavorite].name : s.favoriteNone)
      : s.favoriteWithoutKey;

  function roleOf(index: number): ProviderRole {
    const credential = config.providers[index];
    if (!credential || usable.length < 2 || !usable.includes(credential)) return null;
    return credential === usable[0] ? "first" : "backup";
  }

  return (
    <div className="md-picker" dir={dirFor(locale)}>
      {hasProviders && !isAdding ? (
        <>
          <p className="md-heading">{s.savedHeading}</p>
          {config.providers.map((credential, index) => (
            <ProviderCard
              key={credential.provider}
              credential={credential}
              role={roleOf(index)}
              config={config}
              onConfigChange={onConfigChange}
              strings={s}
            />
          ))}
          {usable.length > 1 && <p className="md-lead">{s.fallbackHint}</p>}
          {config.providers.length < PROVIDER_COUNT && (
            <button type="button" className="md-add-more-btn" onClick={() => setIsAdding(true)}>
              {s.addProviderButton}
            </button>
          )}
        </>
      ) : (
        <ProviderSetup
          config={config}
          onConfigChange={onConfigChange}
          onClose={() => setIsAdding(false)}
          canCancel={hasProviders}
          strings={s}
        />
      )}

      <Disclosure label={favoriteLabel}>
        <div className="md-favorite" role="radiogroup" aria-label={s.favoriteGroupAriaLabel}>
          <div className="md-favorite-options">
            <label className="md-favorite-option">
              <input
                type="radio"
                name="md-external-chat-favorite"
                checked={externalChatFavorite === null}
                onChange={() => onExternalChatFavoriteChange(null)}
              />
              {s.favoriteNone}
            </label>
            {EXTERNAL_CHAT_LIST.map((p) => (
              <label key={p.id} className="md-favorite-option">
                <input
                  type="radio"
                  name="md-external-chat-favorite"
                  checked={externalChatFavorite === p.id}
                  onChange={() => onExternalChatFavoriteChange(p.id)}
                />
                {p.name}
              </label>
            ))}
          </div>
          <p className="md-favorite-hint">{s.favoriteHint}</p>
        </div>
      </Disclosure>

      <a className="md-glossary-link" href={glossaryUrl} target="_blank" rel="noreferrer">
        {s.glossaryLinkText}
      </a>
    </div>
  );
}
