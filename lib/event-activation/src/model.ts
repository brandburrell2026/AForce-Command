/**
 * Event Activation — direct-sales financial model (PURE).
 *
 * Conservative / base / full-sell-through scenarios over the retail
 * allocation. Every input is editable by management. Outputs: revenue,
 * gross profit, gross margin, contribution margin. Taxes are pass-through
 * and excluded from revenue; discounts and returns reduce revenue.
 */

import type { ProductId } from './catalog';
import { applyBps } from './money';

export interface ProductAssumption {
  priceCents: number;
  retailUnits: number;          // allocated retail units (cans / boxes)
  landedCostCents: number;      // per retail unit
}

export interface ModelInputs {
  products: Record<ProductId, ProductAssumption>;
  /** Sampling units given away, costed per sampling unit. */
  sampling: { cans: number; canCostCents: number; sticks: number; stickCostCents: number };
  discountBps: number;          // average discount on sales
  returnsBps: number;
  processingBps: number;        // payment processing % (e.g. 290 = 2.9%)
  processingFixedCents: number; // per transaction
  avgUnitsPerTxn: number;
  staffingCents: number;
  fulfillmentCents: number;
}

export interface ScenarioResult {
  name: string;
  sellThroughBps: number;
  units: Record<ProductId, number>;
  grossSales: number;
  discounts: number;
  returns: number;
  netRevenue: number;
  cogs: number;
  grossProfit: number;
  grossMargin: number;
  processing: number;
  samplingCost: number;
  staffing: number;
  fulfillment: number;
  contribution: number;
  contributionMargin: number;
}

export const SCENARIOS = [
  { name: 'Conservative', sellThroughBps: 4000 },
  { name: 'Base case', sellThroughBps: 7000 },
  { name: 'Full sell-through', sellThroughBps: 10000 },
] as const;

export function runScenario(inp: ModelInputs, name: string, sellThroughBps: number): ScenarioResult {
  const ids = Object.keys(inp.products) as ProductId[];
  const units = {} as Record<ProductId, number>;
  let grossSales = 0, cogs = 0, totalUnits = 0;
  for (const id of ids) {
    const p = inp.products[id];
    const u = Math.floor((p.retailUnits * sellThroughBps) / 10_000);
    units[id] = u;
    totalUnits += u;
    grossSales += u * p.priceCents;
    cogs += u * p.landedCostCents;
  }
  const discounts = applyBps(grossSales, inp.discountBps);
  const returns = applyBps(grossSales - discounts, inp.returnsBps);
  const netRevenue = grossSales - discounts - returns;
  const grossProfit = netRevenue - cogs;
  const txns = inp.avgUnitsPerTxn > 0 ? Math.ceil(totalUnits / inp.avgUnitsPerTxn) : 0;
  const processing = applyBps(netRevenue, inp.processingBps) + txns * inp.processingFixedCents;
  const samplingCost = inp.sampling.cans * inp.sampling.canCostCents + inp.sampling.sticks * inp.sampling.stickCostCents;
  const contribution = grossProfit - processing - samplingCost - inp.staffingCents - inp.fulfillmentCents;
  return {
    name, sellThroughBps, units, grossSales, discounts, returns, netRevenue, cogs, grossProfit,
    grossMargin: netRevenue ? grossProfit / netRevenue : 0,
    processing, samplingCost, staffing: inp.staffingCents, fulfillment: inp.fulfillmentCents,
    contribution, contributionMargin: netRevenue ? contribution / netRevenue : 0,
  };
}

export function runAll(inp: ModelInputs): ScenarioResult[] {
  return SCENARIOS.map((s) => runScenario(inp, s.name, s.sellThroughBps));
}

/** Retail potential straight from the brief: allocation × price, 100% sell-through. */
export function retailPotential(units: number, priceCents: number): number {
  return units * priceCents;
}
