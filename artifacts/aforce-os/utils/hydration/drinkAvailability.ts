/**
 * Which drink categories a build may offer for logging (stop-ship SS-26,
 * founder decision 2026-11-18).
 *
 * Alcohol has no age or regional-eligibility check anywhere in the app, so
 * the member-facing drink picker must not offer it in an ordinary production
 * build. It stays available in local development and internal TestFlight
 * builds, where Night Out work is tested. When an eligibility check exists,
 * this is the one place to route it through.
 *
 * Two layers use it. The pickers and search hide the category. The write
 * path (`services/realApi.ts`) refuses it again with
 * `assertDrinkCategoryLoggable`, so a scan result, a One Breath phrase or any
 * future caller cannot send an age-restricted drink from a build that may not
 * offer one. The server refuses these entries too (Sprint 003,
 * `api-server/src/lib/alcoholEntryPolicy.ts`).
 */
import { CATEGORY_ORDER, type DrinkCategoryId } from '../../data/drinkCatalog';
import { currentUnlockContext, type UnlockContext } from '../../featureFlags/flags';

/** Categories that need an age / jurisdiction eligibility check before logging. */
export const AGE_RESTRICTED_DRINK_CATEGORIES: readonly DrinkCategoryId[] = ['alcohol'];

export function ageRestrictedDrinksAvailable(ctx: UnlockContext = currentUnlockContext()): boolean {
  return ctx.dev || ctx.internalTestflight;
}

export function isDrinkCategoryAvailable(
  categoryId: DrinkCategoryId,
  ctx: UnlockContext = currentUnlockContext(),
): boolean {
  if (!AGE_RESTRICTED_DRINK_CATEGORIES.includes(categoryId)) return true;
  return ageRestrictedDrinksAvailable(ctx);
}

/** `CATEGORY_ORDER` without the categories this build may not offer. */
export function availableCategoryOrder(ctx: UnlockContext = currentUnlockContext()): DrinkCategoryId[] {
  return CATEGORY_ORDER.filter((id) => isDrinkCategoryAvailable(id, ctx));
}

/** Categories to hide from search results in this build. */
export function unavailableDrinkCategories(ctx: UnlockContext = currentUnlockContext()): DrinkCategoryId[] {
  return CATEGORY_ORDER.filter((id) => !isDrinkCategoryAvailable(id, ctx));
}

/**
 * Thrown before any request is made. Nothing was sent and nothing was saved,
 * so `isDefinitiveRejection` treats it as a refusal, never as "outcome unknown".
 */
export class DrinkCategoryUnavailableError extends Error {
  constructor(what: string) {
    super(`${what} is not available in this build. Nothing was saved.`);
    this.name = 'DrinkCategoryUnavailableError';
  }
}

/** Refuses an age-restricted category at the write path. Unknown ids pass: the server owns that list. */
export function assertDrinkCategoryLoggable(
  categoryId: string,
  ctx: UnlockContext = currentUnlockContext(),
): void {
  if ((AGE_RESTRICTED_DRINK_CATEGORIES as readonly string[]).includes(categoryId) && !ageRestrictedDrinksAvailable(ctx)) {
    throw new DrinkCategoryUnavailableError('This drink category');
  }
}

/** Every Social drink entry (`/social/drink`) is an alcohol entry, so the same rule applies to all of them. */
export function assertSocialDrinkLoggable(ctx: UnlockContext = currentUnlockContext()): void {
  if (!ageRestrictedDrinksAvailable(ctx)) throw new DrinkCategoryUnavailableError('Social drink logging');
}
