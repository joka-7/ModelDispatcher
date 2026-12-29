/** Pure changes to an `AgentConfig`: each returns a new one. */

import { PROVIDERS, type AgentConfig, type ProviderCredential, type ProviderId } from "modeldispatcher-browser-agent";

/** One line of the list: a key, a local provider that needs none, or a provider that still lacks one. */
export interface KeyEntry {
  readonly provider: ProviderId;
  /** `null` for a provider without a key. */
  readonly key: string | null;
  /** The dispatcher skips a provider that needs a key and has none. */
  readonly isUsable: boolean;
}

/** Whole and copied without spaces. Every provider's keys are longer than this. */
export function looksLikeKey(value: string): boolean {
  return /^[\x21-\x7e]{20,}$/.test(value.trim());
}

function keysOf({ apiKeys }: ProviderCredential): string[] {
  return [...new Set(apiKeys.map((key) => key.trim()).filter((key) => key.length > 0))];
}

/** Every saved key, in the order the dispatcher tries them. */
export function listEntries(config: AgentConfig): KeyEntry[] {
  return config.providers.flatMap((credential): KeyEntry[] => {
    const { provider } = credential;
    if (PROVIDERS[provider].noKey) return [{ provider, key: null, isUsable: true }];
    const keys = keysOf(credential);
    if (keys.length === 0) return [{ provider, key: null, isUsable: false }];
    return keys.map((key) => ({ provider, key, isUsable: true }));
  });
}

export function changeProvider(
  config: AgentConfig,
  provider: ProviderId,
  patch: Partial<ProviderCredential>,
): AgentConfig {
  return { ...config, providers: config.providers.map((p) => (p.provider === provider ? { ...p, ...patch } : p)) };
}

/** Add a key after the provider's others, or set the address of a local provider. */
export function addEntry(config: AgentConfig, provider: ProviderId, value: string): AgentConfig {
  const { defaultModel, noKey } = PROVIDERS[provider];
  const saved = config.providers.find((p) => p.provider === provider);
  const apiKeys = noKey ? [] : [...new Set([...(saved ? keysOf(saved) : []), value.trim()])];
  const next = saved
    ? changeProvider(config, provider, { apiKeys })
    : { ...config, providers: [...config.providers, { provider, model: defaultModel, apiKeys }] };
  return noKey ? { ...next, ollamaUrl: value.trim() } : next;
}

/** The provider goes with its last key. */
export function removeEntry(config: AgentConfig, { provider, key }: KeyEntry): AgentConfig {
  const saved = config.providers.find((p) => p.provider === provider);
  const apiKeys = saved ? keysOf(saved).filter((k) => k !== key) : [];
  return key !== null && apiKeys.length > 0
    ? changeProvider(config, provider, { apiKeys })
    : { ...config, providers: config.providers.filter((p) => p.provider !== provider) };
}

/** Move a key before the provider's previous one. Keys are saved per provider, so the
 * first key of a provider takes them all along, past the usable provider before it. */
export function moveEntryUp(config: AgentConfig, { provider, key }: KeyEntry): AgentConfig {
  const from = config.providers.findIndex((p) => p.provider === provider);
  const credential = config.providers[from];
  if (!credential) return config;
  const keys = keysOf(credential);
  const at = key === null ? 0 : keys.indexOf(key);
  if (at > 0) {
    const others = keys.filter((k) => k !== key);
    return changeProvider(config, provider, {
      apiKeys: [...others.slice(0, at - 1), ...keys.slice(at, at + 1), ...others.slice(at - 1)],
    });
  }
  const before = config.providers.slice(0, from);
  const to = before.map((p) => PROVIDERS[p.provider].noKey === true || keysOf(p).length > 0).lastIndexOf(true);
  if (to < 0) return config;
  return {
    ...config,
    providers: [...before.slice(0, to), credential, ...before.slice(to), ...config.providers.slice(from + 1)],
  };
}
