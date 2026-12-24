/**
 * What to do when a provider says the configured model no longer exists:
 * look up what it offers now, switch to the closest one, and carry on.
 */

import { ModelUnavailableError } from "./http.js";
import { listModels, rankReplacements } from "./models.js";
import { MODEL_OPTIONS } from "./registry.js";
import type { ProviderCallConfig, RequestOptions } from "./types.js";

/** Providers list some models that a given key still can't call, so the closest
 * stand-in may be refused too. Few enough that a failure stays quick. */
const MAX_STAND_INS = 3;

export interface RecoveredCall<T> {
  readonly value: T;
  /** The candidate that actually answered, with its replacement model if any. */
  readonly candidate: ProviderCallConfig;
}

/**
 * Run one attempt; if its model was retired, run it again on the closest
 * model the key can use. Any other failure, or no stand-in, rethrows the
 * original error so the normal key/provider fallback takes over.
 */
export async function callWithModelRecovery<T>(
  candidate: ProviderCallConfig,
  options: RequestOptions,
  call: (candidate: ProviderCallConfig) => Promise<T>,
): Promise<RecoveredCall<T>> {
  try {
    return { value: await call(candidate), candidate };
  } catch (err) {
    if (!(err instanceof ModelUnavailableError) || options.signal?.aborted) throw err;
    const available = await listModels(candidate, options.signal).catch(() => {
      throw err;
    });
    const standIns = rankReplacements(candidate.model, available, MODEL_OPTIONS[candidate.provider]);
    for (const to of standIns.slice(0, MAX_STAND_INS)) {
      const replacement = { ...candidate, model: to };
      try {
        const value = await call(replacement);
        options.onModelReplaced?.({ provider: candidate.provider, from: candidate.model, to });
        return { value, candidate: replacement };
      } catch (refusal) {
        if (!(refusal instanceof ModelUnavailableError)) throw refusal;
      }
    }
    throw err;
  }
}
