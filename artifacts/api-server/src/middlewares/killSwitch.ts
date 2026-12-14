/**
 * killSwitch — turns an operator flag into a refused request.
 *
 * The four `kill.*` flags in config/featureFlags.ts existed for months with
 * no reader: setting one changed nothing. This is the reader.
 *
 * WHAT IT GUARANTEES
 *
 *   - Checked on EVERY request, so a flag set through `AFORCE_FLAGS` (or
 *     `setFlag`) applies to the next request with no deploy.
 *   - Refuses BEFORE the handler, so nothing downstream runs: no body is
 *     parsed, no provider is called, no row is written. A killed AI route
 *     cannot spend money.
 *   - 503, never 4xx. The caller did nothing wrong and the condition is
 *     temporary; a retry policy keyed on 4xx-vs-5xx must read it that way.
 *
 * WHERE TO MOUNT IT
 *
 *   After authentication, before rate limiting and body parsing. After auth
 *   so an anonymous caller still gets 401 and learns nothing about which
 *   features are switched off. Before the limiter so a refused request does
 *   not consume the member's allowance.
 *
 * Several flags may guard one route (Smart Capture is both "AI" and "scan
 * recognition"); ANY of them being on refuses the request.
 */
import type { RequestHandler } from "express";
import { isEnabled, type FlagKey } from "../config/featureFlags";
import { sendApiError } from "../lib/apiError";
import { incCounter } from "../observability/metrics";

/** The first of `flags` that is switched on, or null when none is. */
export function activeKill(flags: readonly FlagKey[]): FlagKey | null {
  for (const flag of flags) {
    if (isEnabled(flag)) return flag;
  }
  return null;
}

export interface KillSwitchOptions {
  /** Stable machine-readable code for the 503 body. */
  readonly code: string;
  /** Member-facing sentence, for the few routes whose `error` is rendered. */
  readonly error?: string;
}

export function killSwitch(
  flags: FlagKey | readonly FlagKey[],
  options: KillSwitchOptions,
): RequestHandler {
  const list: readonly FlagKey[] = typeof flags === "string" ? [flags] : flags;
  return (req, res, next) => {
    const hit = activeKill(list);
    if (!hit) {
      next();
      return;
    }
    incCounter(`kill_switch.refused.${hit}`);
    res.setHeader("Cache-Control", "no-store");
    sendApiError(req, res, 503, options.code, options.error);
  };
}
