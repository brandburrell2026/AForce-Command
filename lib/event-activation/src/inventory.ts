/**
 * Event Activation — two-product inventory ledger (PURE).
 *
 * Inventory is an append-only list of movements. Balances are always derived,
 * never stored, so nothing can be double-counted.
 *
 * Pools keep sampling and retail stock apart:
 *   - RTD cans:  sampling cans and retail cans are separate pools of cans.
 *   - Sticks:    sampling pool counts INDIVIDUAL sticks; retail pool counts
 *                SEALED 20-count boxes. A box is never counted as sticks and
 *                a stick is never counted toward boxes. Converting boxes to
 *                sampling sticks is an explicit `break_box` movement (−1 box,
 *                +20 sticks).
 *
 * Quantity status:
 *   - `proposed`  planning allocation only — NEVER counted as on hand.
 *   - `verified`  physically received and counted (Fred / ops).
 */

import type { ProductId } from './catalog';

export type EventId = 'sb-la' | 'nba-phx' | 'reserve';
export type Pool = 'sampling' | 'retail';
export type MovementKind =
  | 'receive'      // verified stock arrives at a location
  | 'allocate'     // planning allocation (proposed only)
  | 'transfer'     // move between events/pools
  | 'sell'         // retail sale (POS)
  | 'refund'       // authorized refund restocks retail
  | 'sample'       // complimentary distribution
  | 'damage'
  | 'break_box';   // sticks only: 1 retail box -> 20 sampling sticks

export interface Lot {
  lot: string;
  expires: string; // ISO date
  warehouse: string;
  landedCostCents: number; // per retail unit (per can / per box)
}

export interface Movement {
  id: string;
  at: string;
  product: ProductId;
  event: EventId;
  pool: Pool;
  kind: MovementKind;
  /** Signed quantity in the pool's unit (cans, sticks, or boxes). */
  qty: number;
  status: 'proposed' | 'verified';
  lot?: string;
  ref?: string; // order id, transfer id
  by?: string;
}

export interface PoolBalance {
  proposed: number;
  onHand: number;
  sold: number;
  sampled: number;
  damaged: number;
}

export function unitOf(product: ProductId, pool: Pool): 'can' | 'stick' | 'box20' {
  if (product === 'ws-rtd-can') return 'can';
  return pool === 'sampling' ? 'stick' : 'box20';
}

export function balance(movs: readonly Movement[], product: ProductId, event: EventId | 'all', pool: Pool): PoolBalance {
  const b: PoolBalance = { proposed: 0, onHand: 0, sold: 0, sampled: 0, damaged: 0 };
  for (const m of movs) {
    if (m.product !== product || m.pool !== pool) continue;
    if (event !== 'all' && m.event !== event) continue;
    if (m.status === 'proposed') {
      if (m.kind === 'allocate') b.proposed += m.qty;
      continue;
    }
    b.onHand += m.qty;
    if (m.kind === 'sell') b.sold += -m.qty;
    if (m.kind === 'refund') b.sold -= m.qty;
    if (m.kind === 'sample') b.sampled += -m.qty;
    if (m.kind === 'damage') b.damaged += -m.qty;
  }
  return b;
}

/** Validate a new verified outflow against verified on-hand. */
export function canWithdraw(movs: readonly Movement[], m: Pick<Movement, 'product' | 'event' | 'pool' | 'qty'>): boolean {
  if (m.qty >= 0) return true;
  return balance(movs, m.product, m.event, m.pool).onHand + m.qty >= 0;
}

let seq = 0;
const nid = (p: string) => `${p}_${(seq++).toString(36)}`;

export function breakBox(movs: readonly Movement[], event: EventId, at: string, by: string, ref: string = nid('brk')): Movement[] {
  const b = balance(movs, 'ws-sticks-20', event, 'retail');
  if (b.onHand < 1) throw new Error('No sealed box on hand to break for sampling.');
  return [
    { id: nid('mv'), at, product: 'ws-sticks-20', event, pool: 'retail', kind: 'break_box', qty: -1, status: 'verified', ref, by },
    { id: nid('mv'), at, product: 'ws-sticks-20', event, pool: 'sampling', kind: 'break_box', qty: 20, status: 'verified', ref, by },
  ];
}

/** Total manufactured sticks implied by a set of counts (boxes×20 + loose). */
export function totalSticks(boxes: number, looseSticks: number): number {
  return boxes * 20 + looseSticks;
}

export interface Threshold { product: ProductId; pool: Pool; min: number }

export interface InventoryAlert {
  product: ProductId;
  event: EventId;
  pool: Pool;
  onHand: number;
  min: number;
  notify: string[];
}

export function lowStockAlerts(movs: readonly Movement[], thresholds: readonly Threshold[], events: readonly EventId[]): InventoryAlert[] {
  const out: InventoryAlert[] = [];
  for (const e of events) {
    for (const t of thresholds) {
      const bal = balance(movs, t.product, e, t.pool);
      const anyVerified = movs.some((m) => m.event === e && m.product === t.product && m.pool === t.pool && m.status === 'verified');
      if (anyVerified && bal.onHand <= t.min) {
        out.push({ product: t.product, event: e, pool: t.pool, onHand: bal.onHand, min: t.min, notify: ['fred', 'admins'] });
      }
    }
  }
  return out;
}

/** Initial planning allocation from the activation brief (all `proposed`). */
export const PLAN_ALLOCATION: ReadonlyArray<{ event: EventId; product: ProductId; pool: Pool; qty: number }> = [
  { event: 'sb-la', product: 'ws-rtd-can', pool: 'sampling', qty: 6000 },
  { event: 'sb-la', product: 'ws-sticks-20', pool: 'sampling', qty: 6000 },
  { event: 'sb-la', product: 'ws-rtd-can', pool: 'retail', qty: 3000 },
  { event: 'sb-la', product: 'ws-sticks-20', pool: 'retail', qty: 500 },
  { event: 'nba-phx', product: 'ws-rtd-can', pool: 'sampling', qty: 4000 },
  { event: 'nba-phx', product: 'ws-sticks-20', pool: 'sampling', qty: 4000 },
  { event: 'nba-phx', product: 'ws-rtd-can', pool: 'retail', qty: 2000 },
  { event: 'nba-phx', product: 'ws-sticks-20', pool: 'retail', qty: 350 },
  { event: 'reserve', product: 'ws-rtd-can', pool: 'sampling', qty: 1500 },
  { event: 'reserve', product: 'ws-sticks-20', pool: 'sampling', qty: 1500 },
  { event: 'reserve', product: 'ws-sticks-20', pool: 'retail', qty: 100 },
];

export function planMovements(at: string): Movement[] {
  return PLAN_ALLOCATION.map((a, i) => ({
    id: `plan_${i}`, at, product: a.product, event: a.event, pool: a.pool,
    kind: 'allocate' as const, qty: a.qty, status: 'proposed' as const, by: 'plan',
  }));
}

export function planTotals() {
  let cans = 0, boxes = 0, loose = 0;
  for (const a of PLAN_ALLOCATION) {
    if (a.product === 'ws-rtd-can') cans += a.qty;
    else if (a.pool === 'retail') boxes += a.qty;
    else loose += a.qty;
  }
  return { cans, boxes, looseSticks: loose, totalSticks: totalSticks(boxes, loose) };
}
