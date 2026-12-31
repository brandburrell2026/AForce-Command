/**
 * Whether this server accepts an alcohol entry (stop-ship SS-26, Master
 * Directive M64, beta trace B-S6).
 *
 * AForce has no age or regional-eligibility check: no date of birth, no
 * verified age, no jurisdiction rule. Until one exists, a deployed server
 * refuses every alcohol entry from every member, whatever build sent it. The
 * app already hides the category in store builds; that is presentation, and
 * a request can be written by hand. This is the boundary.
 *
 * FAILS CLOSED. An entry is accepted only when `NODE_ENV` is exactly
 * `development` or `test`, which is a developer's own machine. Production,
 * staging, a missing value and anything misspelt all refuse.
 *
 * There is deliberately no operator switch here. M64 lists alcohol without an
 * age check among the items that must be fixed and cannot be accepted in
 * writing, so one environment variable must not be able to reopen it. When an
 * eligibility check is built and approved, it replaces the body of
 * `alcoholEntriesAccepted` and takes the member as an argument.
 *
 * Pure, with no database or network import, so it is testable offline.
 */

/** Recorded-drink categories that need an age / jurisdiction check. */
export const AGE_RESTRICTED_RECORDED_DRINK_CATEGORIES: readonly string[] = ["alcohol"];

/** Stable machine-readable code for the refusal body. */
export const ALCOHOL_ENTRY_REFUSED_CODE = "alcohol_entry_unavailable";

/** The one value the decision reads. A missing value refuses. */
export type AlcoholPolicyEnv = { readonly NODE_ENV?: string | undefined };

export function alcoholEntriesAccepted(env: AlcoholPolicyEnv = process.env): boolean {
  return env.NODE_ENV === "development" || env.NODE_ENV === "test";
}

/** True when a `/drinks` write must be refused because of its category. */
export function recordedDrinkCategoryRefused(
  categoryId: string,
  env: AlcoholPolicyEnv = process.env,
): boolean {
  return AGE_RESTRICTED_RECORDED_DRINK_CATEGORIES.includes(categoryId) && !alcoholEntriesAccepted(env);
}
