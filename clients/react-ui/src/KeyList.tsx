import { PROVIDERS, type AgentConfig } from "modeldispatcher-browser-agent";
import { listEntries, moveEntryUp, removeEntry, type KeyEntry } from "./config.js";
import type { ModelPickerStrings } from "./i18n.js";

export interface KeyListProps {
  readonly config: AgentConfig;
  readonly onConfigChange: (config: AgentConfig) => void;
  readonly strings: ModelPickerStrings;
}

const SHOWN_KEY_END = 4;

/** Enough of a key to tell two apart. A key too short to hide the rest shows nothing. */
function maskKey(key: string): string {
  return key.length >= SHOWN_KEY_END * 3 ? `•••• ${key.slice(-SHOWN_KEY_END)}` : "••••";
}

/** Every key on a line of its own, in the order they are tried. */
export function KeyList({ config, onConfigChange, strings: s }: KeyListProps): JSX.Element {
  const entries = listEntries(config);
  const usable = entries.filter((entry) => entry.isUsable);

  function detailOf({ provider, key }: KeyEntry): string {
    if (key !== null) return maskKey(key);
    return PROVIDERS[provider].noKey ? config.ollamaUrl : "";
  }

  return (
    <ol className="md-key-list">
      {entries.map((entry) => {
        const { name } = PROVIDERS[entry.provider];
        const detail = detailOf(entry);
        const label = detail ? `${name} ${detail}` : name;
        const place = usable.indexOf(entry) + 1;
        return (
          <li className="md-key-row" key={`${entry.provider}/${entry.key ?? ""}`}>
            <span className={place === 1 ? "md-key-place md-key-place-first" : "md-key-place"}>{place || "–"}</span>
            <span className="md-key-name">
              <span className="md-provider-name">{name}</span>
              {detail && <bdi className="md-key-detail">{detail}</bdi>}
            </span>
            {!entry.isUsable && <span className="md-badge md-badge-missing">{s.missingKeyBadge}</span>}
            {usable.length > 1 && place === 1 && <span className="md-badge md-badge-first">{s.firstBadge}</span>}
            {place > 1 && <span className="md-badge">{s.backupBadge}</span>}
            <span className="md-key-actions">
              {place > 1 && (
                <button
                  type="button"
                  className="md-icon-btn md-icon-btn-accent"
                  aria-label={s.moveUpLabel(label)}
                  onClick={() => onConfigChange(moveEntryUp(config, entry))}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 19V5M6 11l6-6 6 6" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                className="md-icon-btn md-remove-btn"
                aria-label={s.removeLabel(label)}
                onClick={() => onConfigChange(removeEntry(config, entry))}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                </svg>
              </button>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
