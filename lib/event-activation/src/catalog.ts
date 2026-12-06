/**
 * Event Activation — product catalog (PURE).
 *
 * February 2027 activations sell exactly TWO physical products, both
 * Watermelon Surge + Chlorella. Anything else is rejected by `assertSellable`
 * so no multipack, bundle, kit, merch or other flavor can enter a cart,
 * an inventory record or a wholesale order.
 *
 * All money is integer cents. Prices are founder-configurable; these are the
 * initial values from the activation brief, pending founder approval.
 */

export type ProductId = 'ws-rtd-can' | 'ws-sticks-20';

export interface Product {
  id: ProductId;
  /** Label printed on the POS button. */
  posLabel: string;
  name: string;
  /** Retail unit sold. */
  retailUnit: 'can' | 'box20';
  /** Unit used for complimentary sampling. */
  samplingUnit: 'can' | 'stick';
  /** Sampling units contained in one retail unit (1 for cans, 20 for a box). */
  samplingUnitsPerRetailUnit: number;
  priceCents: number;
  /** Existing Shopify variant id — must be confirmed, never invented. */
  shopifyVariantId: string | null;
  sku: string | null;
}

export const HERO_FLAVOR = 'Watermelon Surge + Chlorella';

export const DEFAULT_PRODUCTS: Readonly<Record<ProductId, Product>> = Object.freeze({
  'ws-rtd-can': {
    id: 'ws-rtd-can',
    posLabel: 'WATERMELON SURGE DRINK',
    name: 'Watermelon Surge + Chlorella — 11 oz ready-to-drink can',
    retailUnit: 'can',
    samplingUnit: 'can',
    samplingUnitsPerRetailUnit: 1,
    priceCents: 499,
    shopifyVariantId: null,
    sku: null,
  },
  'ws-sticks-20': {
    id: 'ws-sticks-20',
    posLabel: 'WATERMELON SURGE 20 STICKS',
    name: 'Watermelon Surge + Chlorella — hydration sticks, sealed 20-count box',
    retailUnit: 'box20',
    samplingUnit: 'stick',
    samplingUnitsPerRetailUnit: 20,
    priceCents: 5499,
    shopifyVariantId: null,
    sku: null,
  },
});

export const PRODUCT_IDS: readonly ProductId[] = ['ws-rtd-can', 'ws-sticks-20'];

export function isSellable(id: string): id is ProductId {
  return (PRODUCT_IDS as readonly string[]).includes(id);
}

export function assertSellable(id: string): asserts id is ProductId {
  if (!isSellable(id)) {
    throw new Error(`Product "${id}" is not an approved activation product. Only the two Watermelon Surge products may be sold.`);
  }
}

/** Founder price change — validated, returns a new catalog. */
export function withPrice(
  catalog: Readonly<Record<ProductId, Product>>,
  id: string,
  priceCents: number,
): Record<ProductId, Product> {
  assertSellable(id);
  if (!Number.isInteger(priceCents) || priceCents <= 0 || priceCents > 100_000) {
    throw new Error('Price must be a positive whole number of cents under $1,000.');
  }
  return { ...catalog, [id]: { ...catalog[id], priceCents } };
}
