/**
 * Readers that turn each provider's usage block into the ledger's three
 * counts, and a wrapper that meters a chat-completions client.
 *
 * Only token counts and the provider's call id are read. The request and the
 * reply are never inspected.
 */
import type { AiUsageEvent, AiUsageRecorder } from "./recorder";

type Counts = Pick<AiUsageEvent, "inputTokens" | "cachedInputTokens" | "outputTokens">;

const UNKNOWN: Counts = { inputTokens: null, cachedInputTokens: null, outputTokens: null };
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** OpenAI chat completions: `prompt_tokens` already includes the cached part. */
export function openAiCounts(usage: unknown): Counts {
  if (!usage || typeof usage !== "object") return UNKNOWN;
  const u = usage as { prompt_tokens?: unknown; completion_tokens?: unknown; prompt_tokens_details?: unknown };
  const input = num(u.prompt_tokens);
  const output = num(u.completion_tokens);
  if (input === null || output === null) return UNKNOWN;
  const details = u.prompt_tokens_details as { cached_tokens?: unknown } | null | undefined;
  return { inputTokens: input, cachedInputTokens: num(details?.cached_tokens) ?? 0, outputTokens: output };
}

/** Anthropic messages: `input_tokens` EXCLUDES cache reads and cache writes. */
export function anthropicCounts(usage: unknown): Counts {
  if (!usage || typeof usage !== "object") return UNKNOWN;
  const u = usage as {
    input_tokens?: unknown;
    output_tokens?: unknown;
    cache_read_input_tokens?: unknown;
    cache_creation_input_tokens?: unknown;
  };
  const input = num(u.input_tokens);
  const output = num(u.output_tokens);
  if (input === null || output === null) return UNKNOWN;
  const cacheRead = num(u.cache_read_input_tokens) ?? 0;
  const cacheWrite = num(u.cache_creation_input_tokens) ?? 0;
  return { inputTokens: input + cacheRead + cacheWrite, cachedInputTokens: cacheRead, outputTokens: output };
}

/**
 * Starts a ledger write and lets go of it. The recorder is written never to
 * reject; the catch is here so that a recorder that breaks that promise still
 * cannot surface as an unhandled rejection in a member's request.
 */
export function fireAndForget(write: Promise<unknown>): void {
  write.catch(() => {});
}

interface ChatLike<A extends { model: string }, R> {
  chat: { completions: { create(args: A, options?: { signal?: AbortSignal }): Promise<R> } };
}

/**
 * Wraps a chat-completions client so every call writes one ledger row.
 * The write is not awaited: the caller gets the provider's answer (or error)
 * exactly as before, at the same time as before.
 */
export function meterChatClient<A extends { model: string }, R, C extends ChatLike<A, R>>(
  client: C,
  ctx: { userId: string; feature: string; provider: string },
  recorder: AiUsageRecorder,
): C {
  if (!recorder.enabled()) return client;
  const inner = client.chat.completions;
  const create = async (args: A, options?: { signal?: AbortSignal }): Promise<R> => {
    const base = { userId: ctx.userId, provider: ctx.provider, feature: ctx.feature, model: args.model };
    let result: R;
    try {
      result = await inner.create.call(inner, args, options);
    } catch (err) {
      // A call refused before it left this process (for example by an
      // operator kill switch) never reached the provider. It is not a failed
      // provider call and must not be counted as one.
      if ((err as { providerNotCalled?: unknown } | null)?.providerNotCalled === true) throw err;
      fireAndForget(
        recorder.record({
          ...base,
          providerRequestId: null,
          ...UNKNOWN,
          status: "error",
          errorCode: options?.signal?.aborted ? "upstream_timeout" : "upstream_error",
        }),
      );
      throw err;
    }
    const r = result as { id?: unknown; usage?: unknown } | null;
    fireAndForget(
      recorder.record({
        ...base,
        providerRequestId: typeof r?.id === "string" ? r.id : null,
        ...openAiCounts(r?.usage),
        status: "ok",
        errorCode: null,
      }),
    );
    return result;
  };
  return { ...client, chat: { ...client.chat, completions: { ...inner, create } } } as C;
}
