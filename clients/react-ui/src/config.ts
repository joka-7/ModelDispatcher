/** Pure changes to an `AgentConfig`: each returns a new one. */

import {
  isProviderConfigured,
  PROVIDERS,
  type AgentConfig,
  type ProviderCredential,
  type ProviderId,
} from "modeldispatcher-browser-agent";

/** One ticked provider and what was pasted for it: a key, or the address of a local one. */
export interface ProviderDraft {
  readonly provider: ProviderId;
  readonly value: string;
}

/** Whole and copied without spaces. Every provider's keys are longer than this. */
export function looksLikeKey(value: string): boolean {
  return /^[\x21-\x7e]{20,}$/.test(value.trim());
}

export function isDraftComplete({ provider, value }: ProviderDraft): boolean {
  return PROVIDERS[provider].noKey ? value.trim().length > 0 : looksLikeKey(value);
}

/** Append the drafts in the order they were ticked: the first one is asked first. */
export function addProviders(config: AgentConfig, drafts: readonly ProviderDraft[]): AgentConfig {
  return drafts.reduce((next, { provider, value }) => {
    if (isProviderConfigured(next, provider)) return next;
    const { defaultModel, noKey } = PROVIDERS[provider];
    const credential: ProviderCredential = { provider, model: defaultModel, apiKeys: noKey ? [] : [value.trim()] };
    return {
      providers: [...next.providers, credential],
      ollamaUrl: provider === "ollama" ? value.trim() : next.ollamaUrl,
    };
  }, config);
}

export function changeProvider(
  config: AgentConfig,
  provider: ProviderId,
  patch: Partial<ProviderCredential>,
): AgentConfig {
  return { ...config, providers: config.providers.map((p) => (p.provider === provider ? { ...p, ...patch } : p)) };
}

export function removeProvider(config: AgentConfig, provider: ProviderId): AgentConfig {
  return { ...config, providers: config.providers.filter((p) => p.provider !== provider) };
}

export function makeFirst(config: AgentConfig, provider: ProviderId): AgentConfig {
  const isIt = (p: ProviderCredential): boolean => p.provider === provider;
  return { ...config, providers: [...config.providers.filter(isIt), ...config.providers.filter((p) => !isIt(p))] };
}

/** Whether the dispatcher can use this entry: it skips a provider that has no key yet. */
export function isUsable({ provider, apiKeys }: ProviderCredential): boolean {
  return PROVIDERS[provider].noKey === true || apiKeys.some((key) => key.trim().length > 0);
}
