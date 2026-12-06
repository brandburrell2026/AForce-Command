/**
 * Event Activation — point of sale (PURE).
 *
 * - Carts can only hold the two approved products.
 * - Discounts must come from the founder-approved list; ad-hoc % is rejected.
 * - Tax is a configurable basis-point rate per event location (to be confirmed
 *   by finance; the defaults are placeholders, not tax advice).
 * - Every order carries a client-generated idempotency key. Submitting the
 *   same key twice returns the original order and never creates a second
 *   charge or a second inventory withdrawal (offline queue replays are safe).
 * - Refunds require a role with `pos.refund` and reference the original order.
 * - No card data ever touches this module: payment is a provider reference
 *   (Shopify POS / Stripe Terminal) recorded after the provider confirms.
 */

import { assertSellable, type Product, type ProductId } from './catalog';
import type { EventId, Movement } from './inventory';
import { canWithdraw } from './inventory';
import { applyBps } from './money';

export interface CartLine { product: ProductId; qty: number }

export interface Discount { code: string; label: string; bps: number; approvedBy: string }

export interface TaxConfig { event: EventId; label: string; bps: number; confirmed: boolean }

export const DEFAULT_TAX: Record<'sb-la' | 'nba-phx', TaxConfig> = {
  // Placeholders pending finance confirmation of the venue's exact rate.
  'sb-la': { event: 'sb-la', label: 'Los Angeles sales tax (placeholder 9.50%)', bps: 950, confirmed: false },
  'nba-phx': { event: 'nba-phx', label: 'Phoenix sales tax (placeholder 8.60%)', bps: 860, confirmed: false },
};

export interface Totals { subtotal: number; discount: number; taxable: number; tax: number; total: number }

export function addToCart(cart: readonly CartLine[], product: string, qty = 1): CartLine[] {
  assertSellable(product);
  if (!Number.isInteger(qty) || qty === 0) return [...cart];
  const next = cart.map((l) => ({ ...l }));
  const line = next.find((l) => l.product === product);
  if (line) line.qty = Math.max(0, line.qty + qty);
  else if (qty > 0) next.push({ product, qty });
  return next.filter((l) => l.qty > 0);
}

export function cartTotals(
  cart: readonly CartLine[],
  catalog: Readonly<Record<ProductId, Product>>,
  taxBps: number,
  discount?: Discount | null,
): Totals {
  const subtotal = cart.reduce((s, l) => s + catalog[l.product].priceCents * l.qty, 0);
  const disc = discount ? applyBps(subtotal, discount.bps) : 0;
  const taxable = subtotal - disc;
  const tax = applyBps(taxable, taxBps);
  return { subtotal, discount: disc, taxable, tax, total: taxable + tax };
}

export function validateDiscount(code: string | null | undefined, approved: readonly Discount[]): Discount | null {
  if (!code) return null;
  const d = approved.find((x) => x.code.toUpperCase() === code.toUpperCase());
  if (!d) throw new Error(`Discount "${code}" is not on the approved list.`);
  if (d.bps <= 0 || d.bps > 5000) throw new Error('Approved discounts must be between 0% and 50%.');
  return d;
}

export type PaymentStatus = 'sandbox' | 'pending' | 'captured' | 'refunded' | 'partially_refunded';

export interface Order {
  id: string;
  idempotencyKey: string;
  at: string;
  event: EventId;
  salesperson: string;
  lines: CartLine[];
  totals: Totals;
  discountCode: string | null;
  attribution: string | null;
  payment: { provider: 'shopify_pos' | 'stripe_terminal' | 'sandbox'; ref: string | null; status: PaymentStatus };
  receiptEmail: string | null; // only if customer asked for a digital receipt
  refundedCents: number;
}

export interface OrderStore { orders: Order[]; movements: Movement[] }

export interface SubmitInput {
  idempotencyKey: string;
  at: string;
  event: EventId;
  salesperson: string;
  cart: readonly CartLine[];
  catalog: Readonly<Record<ProductId, Product>>;
  taxBps: number;
  discount: Discount | null;
  attribution?: string | null;
  receiptEmail?: string | null;
  livePaymentsEnabled: boolean;
}

export interface SubmitResult { store: OrderStore; order: Order; duplicate: boolean }

export function submitOrder(store: OrderStore, input: SubmitInput): SubmitResult {
  if (!input.idempotencyKey || input.idempotencyKey.length < 8) throw new Error('Missing idempotency key.');
  const existing = store.orders.find((o) => o.idempotencyKey === input.idempotencyKey);
  if (existing) return { store, order: existing, duplicate: true };
  if (input.cart.length === 0) throw new Error('Cart is empty.');
  if (input.event === 'reserve') throw new Error('Sales must be attributed to an event, not the reserve.');
  for (const l of input.cart) assertSellable(l.product);

  const outflows: Movement[] = input.cart.map((l, i) => ({
    id: `mv_${input.idempotencyKey}_${i}`, at: input.at, product: l.product, event: input.event,
    pool: 'retail', kind: 'sell', qty: -l.qty, status: 'verified', ref: input.idempotencyKey, by: input.salesperson,
  }));
  let probe = store.movements;
  for (const m of outflows) {
    if (!canWithdraw(probe, m)) throw new Error(`Not enough verified retail stock for ${m.product} at this event.`);
    probe = [...probe, m];
  }

  const order: Order = {
    id: `ord_${input.idempotencyKey}`,
    idempotencyKey: input.idempotencyKey,
    at: input.at,
    event: input.event,
    salesperson: input.salesperson,
    lines: input.cart.map((l) => ({ ...l })),
    totals: cartTotals(input.cart, input.catalog, input.taxBps, input.discount),
    discountCode: input.discount?.code ?? null,
    attribution: input.attribution ?? null,
    payment: input.livePaymentsEnabled
      ? { provider: 'shopify_pos', ref: null, status: 'pending' }
      : { provider: 'sandbox', ref: `sandbox_${input.idempotencyKey}`, status: 'sandbox' },
    receiptEmail: input.receiptEmail ?? null,
    refundedCents: 0,
  };
  return { store: { orders: [...store.orders, order], movements: probe }, order, duplicate: false };
}

export function refundOrder(
  store: OrderStore,
  orderId: string,
  opts: { at: string; by: string; canRefund: boolean; restock: boolean; reason: string },
): OrderStore {
  if (!opts.canRefund) throw new Error('Refunds require authorization (pos.refund).');
  if (!opts.reason.trim()) throw new Error('A refund reason is required.');
  const o = store.orders.find((x) => x.id === orderId);
  if (!o) throw new Error('Order not found.');
  if (o.refundedCents >= o.totals.total) throw new Error('Order already fully refunded.');
  const refunded: Order = { ...o, refundedCents: o.totals.total, payment: { ...o.payment, status: 'refunded' } };
  const restock: Movement[] = opts.restock
    ? o.lines.map((l, i) => ({
        id: `rf_${o.id}_${i}`, at: opts.at, product: l.product, event: o.event, pool: 'retail' as const,
        kind: 'refund' as const, qty: l.qty, status: 'verified' as const, ref: o.id, by: opts.by,
      }))
    : [];
  return { orders: store.orders.map((x) => (x.id === orderId ? refunded : x)), movements: [...store.movements, ...restock] };
}

export function netSales(o: Order): number {
  return Math.round(o.totals.taxable - Math.min(o.refundedCents, o.totals.total) * (o.totals.total ? o.totals.taxable / o.totals.total : 0));
}
