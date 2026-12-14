/**
 * Keyed pseudonyms for the AI usage ledger.
 *
 * HMAC-SHA256 with a secret that lives only in this service's environment.
 * Without the secret a digest can be neither reversed nor recomputed from a
 * known member id, which is the whole point: member ids are guessable in
 * bulk, so a plain hash of one is a lookup table, not a pseudonym.
 *
 * The two digests use different domain prefixes, so a member digest can never
 * collide with, or be mistaken for, a request digest.
 */
import { createHmac } from "node:crypto";

/** Name of the environment variable that holds the secret. The value is never logged. */
export const AI_USAGE_KEY_ENV = "AI_USAGE_PSEUDONYM_KEY";

/** Shorter than this is refused: a short key can be brute-forced against known member ids. */
export const AI_USAGE_KEY_MIN_LENGTH = 32;

/** The configured secret, or null when it is absent or too short to be safe. */
export function readAiUsageKey(env: NodeJS.ProcessEnv = process.env): string | null {
  const key = env[AI_USAGE_KEY_ENV];
  if (typeof key !== "string" || key.length < AI_USAGE_KEY_MIN_LENGTH) return null;
  return key;
}

function digest(key: string, domain: string, parts: readonly string[]): string {
  const mac = createHmac("sha256", key);
  mac.update(domain);
  // Length-prefix every part so ("ab","c") and ("a","bc") cannot collide.
  for (const part of parts) mac.update(`\u001f${part.length}:${part}`);
  return mac.digest("hex");
}

/** Stable pseudonym for a member. 64 hex characters. */
export function memberRefFor(key: string, userId: string): string {
  return digest(key, "aforce.ai-usage.member.v1", [userId]);
}

/** Keyed id for one provider call. 64 hex characters. */
export function requestIdFor(key: string, provider: string, providerRequestId: string): string {
  return digest(key, "aforce.ai-usage.request.v1", [provider, providerRequestId]);
}
