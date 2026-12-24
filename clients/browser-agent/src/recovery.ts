/**
 * What to do when a provider says the configured model no longer exists:
 * look up what it offers now, switch to the closest one, and carry on.
 */

import { ModelUnavailableError } from "./http.js";
import { listModels, pickReplacement } from "./models.js";
import type { ProviderCallConfig, RequestOptions } from "./types.js";

export interface RecoveredCall<T> {
  readonly value: T;
  /** The candidate that actually answered, with its replacement model if any. */
  readonly candidate: ProviderCallConfig;
}

/**
 * Run one attempt; if its model was retired, run it once more on the closest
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
    const to = pickReplacement(candidate.model, available);
    if (!to) throw err;
    const replacement = { ...candidate, model: to };
    const value = await call(replacement);
    options.onModelReplaced?.({ provider: candidate.provider, from: candidate.model, to });
    return { value, candidate: replacement };
  }
}
