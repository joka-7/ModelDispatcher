import { useEffect, useState } from "react";
import { canListModels, listModels, modelOptionsFor, type ProviderCredential } from "modeldispatcher-browser-agent";

/** Long enough that typing a key doesn't fire a request per keystroke. */
const LIST_DELAY_MS = 600;

export interface ModelSelectProps {
  readonly credential: ProviderCredential;
  readonly ollamaUrl: string;
  readonly onChange: (model: string) => void;
}

/** The model `<select>`: the provider's live list once there is a key to ask
 * with, the bundled shortlist until then. The saved model is always an option,
 * so the select never shows a different model than the one in use. */
export function ModelSelect({ credential, ollamaUrl, onChange }: ModelSelectProps): JSX.Element {
  const { provider, model } = credential;
  const apiKey = credential.apiKeys.find((key) => canListModels(provider, key))?.trim() ?? "";
  const source = canListModels(provider, apiKey) ? `${provider}|${apiKey}|${ollamaUrl}` : null;
  const [live, setLive] = useState<{ source: string; models: readonly string[] } | null>(null);

  useEffect(() => {
    if (!source) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      listModels({ provider, model: "", apiKey, ollamaUrl }, controller.signal).then(
        (models) => {
          if (!controller.signal.aborted && models.length > 0) setLive({ source, models });
        },
        // Offline, or a key the provider refuses: the bundled shortlist stays usable.
        () => undefined,
      );
    }, LIST_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [source, provider, apiKey, ollamaUrl]);

  const offered = live && live.source === source ? live.models : modelOptionsFor(provider);
  const options = offered.includes(model) ? offered : [model, ...offered];
  return (
    <select
      id={`md-model-${provider}`}
      className="md-select"
      value={model}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((m) => (
        <option key={m} value={m}>
          {m}
        </option>
      ))}
    </select>
  );
}
