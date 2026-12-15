/**
 * Price table for cost ESTIMATES in the AI usage ledger.
 *
 * Figures are US dollars per one million tokens, which is the same number as
 * millionths of a dollar per token — so cost in micro-dollars is simply
 * tokens × price.
 *
 * Source: the provider's published standard-tier prices, read 2026-12-14.
 * They are list prices. The invoice is the truth; this is an estimate for
 * budgets and alerts, and every row records which table produced it.
 *
 * A model that is not listed has NO estimate (null). It is never priced at
 * zero and never priced by guessing from a similar name.
 */
export const AI_PRICE_VERSION = "list-2026-12-14";

interface TokenPrice {
  input: number;
  cachedInput: number;
  output: number;
}

const PRICES: Readonly<Record<string, TokenPrice>> = {
  "openai:gpt-5.4": { input: 2.5, cachedInput: 0.25, output: 15 },
  "openai:gpt-5.4-mini": { input: 0.75, cachedInput: 0.075, output: 4.5 },
  "openai:gpt-5.4-nano": { input: 0.2, cachedInput: 0.02, output: 1.25 },
};

export interface CostEstimate {
  microUsd: number | null;
  priceVersion: string | null;
}

export function estimateCostMicroUsd(
  provider: string,
  model: string,
  tokens: { inputTokens: number; cachedInputTokens: number; outputTokens: number },
): CostEstimate {
  const price = PRICES[`${provider}:${model}`];
  if (!price) return { microUsd: null, priceVersion: null };
  const uncached = Math.max(0, tokens.inputTokens - tokens.cachedInputTokens);
  const micro =
    uncached * price.input + tokens.cachedInputTokens * price.cachedInput + tokens.outputTokens * price.output;
  return { microUsd: Math.round(micro), priceVersion: AI_PRICE_VERSION };
}
