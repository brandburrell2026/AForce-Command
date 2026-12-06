import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRODUCTS, assertSellable, withPrice, isSellable,
  planTotals, planMovements, balance, breakBox, canWithdraw, lowStockAlerts, type Movement,
  addToCart, cartTotals, submitOrder, refundOrder, validateDiscount, type OrderStore,
  runAll, retailPotential,
  capitalSummary, validateInvestor, sponsorshipPotential, sponsorSummary, advanceExpense, budgetSummary,
  BUDGET_ENVELOPES, BUDGET_CAP_CENTS, REVENUE_PLAN, wholesaleSummary, recurringSummary,
  can, publicSafe, attributionCode, landingUrl, eligibleChannels, canReceiveSample,
  appendAudit, verifyAudit, toCSV, CAMPAIGN_TARGETS, type InvestorRecord, type Expense,
} from '../index';

const recv = (event: Movement['event'], product: Movement['product'], pool: Movement['pool'], qty: number): Movement => ({
  id: `r_${event}_${product}_${pool}`, at: '2027-02-10', product, event, pool, kind: 'receive', qty, status: 'verified',
});

describe('catalog — two products only', () => {
  it('initialises the brief prices', () => {
    expect(DEFAULT_PRODUCTS['ws-rtd-can'].priceCents).toBe(499);
    expect(DEFAULT_PRODUCTS['ws-sticks-20'].priceCents).toBe(5499);
  });
  it('rejects anything else', () => {
    for (const bad of ['ws-6pack', 'berry-blast-can', 'vip-kit', 'merch-tee', 'ws-single-stick']) {
      expect(isSellable(bad)).toBe(false);
      expect(() => assertSellable(bad)).toThrow();
    }
  });
  it('price changes are validated', () => {
    expect(withPrice(DEFAULT_PRODUCTS, 'ws-rtd-can', 549)['ws-rtd-can'].priceCents).toBe(549);
    expect(() => withPrice(DEFAULT_PRODUCTS, 'ws-rtd-can', 4.99)).toThrow();
    expect(() => withPrice(DEFAULT_PRODUCTS, 'bundle', 999)).toThrow();
  });
});

describe('inventory', () => {
  it('plan totals match the brief', () => {
    expect(planTotals()).toEqual({ cans: 16500, boxes: 950, looseSticks: 11500, totalSticks: 30500 });
  });
  it('proposed allocation is never on hand', () => {
    const b = balance(planMovements('2026-12-06'), 'ws-rtd-can', 'sb-la', 'retail');
    expect(b.proposed).toBe(3000);
    expect(b.onHand).toBe(0);
  });
  it('keeps sealed boxes and sampling sticks separate; break_box converts explicitly', () => {
    let m: Movement[] = [recv('sb-la', 'ws-sticks-20', 'retail', 10), recv('sb-la', 'ws-sticks-20', 'sampling', 100)];
    m = [...m, ...breakBox(m, 'sb-la', '2027-02-11', 'fred', 'brk1')];
    expect(balance(m, 'ws-sticks-20', 'sb-la', 'retail').onHand).toBe(9);
    expect(balance(m, 'ws-sticks-20', 'sb-la', 'sampling').onHand).toBe(120);
  });
  it('blocks outflow beyond verified stock and alerts on threshold', () => {
    const m = [recv('nba-phx', 'ws-rtd-can', 'retail', 5)];
    expect(canWithdraw(m, { product: 'ws-rtd-can', event: 'nba-phx', pool: 'retail', qty: -6 })).toBe(false);
    const a = lowStockAlerts(m, [{ product: 'ws-rtd-can', pool: 'retail', min: 10 }], ['nba-phx']);
    expect(a).toHaveLength(1);
    expect(a[0].notify).toContain('fred');
  });
});

describe('POS', () => {
  const base: OrderStore = { orders: [], movements: [recv('sb-la', 'ws-rtd-can', 'retail', 100), recv('sb-la', 'ws-sticks-20', 'retail', 10)] };
  const cart = addToCart(addToCart([], 'ws-rtd-can', 2), 'ws-sticks-20', 1);
  const input = { idempotencyKey: 'key-0001-abc', at: '2027-02-12T18:00', event: 'sb-la' as const, salesperson: 'adam', cart, catalog: DEFAULT_PRODUCTS, taxBps: 950, discount: null, livePaymentsEnabled: false };

  it('computes totals in cents', () => {
    const t = cartTotals(cart, DEFAULT_PRODUCTS, 950);
    expect(t.subtotal).toBe(6497);
    expect(t.tax).toBe(617);
    expect(t.total).toBe(7114);
  });
  it('rejects non-approved products in the cart', () => {
    expect(() => addToCart([], 'ws-6pack', 1)).toThrow();
  });
  it('is idempotent — replaying an offline order never double-charges or double-decrements', () => {
    const a = submitOrder(base, input);
    const b = submitOrder(a.store, input);
    expect(b.duplicate).toBe(true);
    expect(b.store.orders).toHaveLength(1);
    expect(balance(b.store.movements, 'ws-rtd-can', 'sb-la', 'retail').onHand).toBe(98);
    expect(a.order.payment.status).toBe('sandbox');
  });
  it('blocks overselling', () => {
    expect(() => submitOrder(base, { ...input, idempotencyKey: 'key-0002-abc', cart: addToCart([], 'ws-sticks-20', 11) })).toThrow();
  });
  it('requires authorization for refunds and restocks', () => {
    const a = submitOrder(base, input);
    expect(() => refundOrder(a.store, a.order.id, { at: 'x', by: 'sam', canRefund: false, restock: true, reason: 'x' })).toThrow();
    const r = refundOrder(a.store, a.order.id, { at: 'x', by: 'fred', canRefund: true, restock: true, reason: 'damaged can' });
    expect(balance(r.movements, 'ws-rtd-can', 'sb-la', 'retail').onHand).toBe(100);
    expect(() => refundOrder(r, a.order.id, { at: 'x', by: 'fred', canRefund: true, restock: true, reason: 'again' })).toThrow();
  });
  it('only approved discounts apply', () => {
    const approved = [{ code: 'LOCKIN10', label: '10% event', bps: 1000, approvedBy: 'brandon' }];
    expect(validateDiscount('lockin10', approved)?.bps).toBe(1000);
    expect(() => validateDiscount('FREE50', approved)).toThrow();
  });
});

describe('financial model', () => {
  it('reproduces the brief retail potential ($71,691.50)', () => {
    const la = retailPotential(3000, 499) + retailPotential(500, 5499);
    const phx = retailPotential(2000, 499) + retailPotential(350, 5499);
    expect(la).toBe(4_246_500);
    expect(phx).toBe(2_922_650);
    expect(la + phx).toBe(7_169_150);
  });
  it('scenarios are ordered and full sell-through equals potential', () => {
    const r = runAll({
      products: { 'ws-rtd-can': { priceCents: 499, retailUnits: 5000, landedCostCents: 140 }, 'ws-sticks-20': { priceCents: 5499, retailUnits: 850, landedCostCents: 1400 } },
      sampling: { cans: 0, canCostCents: 0, sticks: 0, stickCostCents: 0 },
      discountBps: 0, returnsBps: 0, processingBps: 0, processingFixedCents: 0, avgUnitsPerTxn: 2, staffingCents: 0, fulfillmentCents: 0,
    });
    expect(r[2].grossSales).toBe(7_169_150);
    expect(r[0].netRevenue).toBeLessThan(r[1].netRevenue);
    expect(r[2].grossProfit).toBe(7_169_150 - (5000 * 140 + 850 * 1400));
  });
});

describe('fundraising, sponsorship, budget', () => {
  const inv = (p: Partial<InvestorRecord>): InvestorRecord => ({
    id: 'i', investor: 'X', owner: 'brandon', introDate: null, proposedCents: 0, stage: 'identified', meetings: [],
    nextAction: '', followUp: null, docs: 'none', signedCents: 0, receivedCents: 0, notes: '', ...p,
  });
  it('verbal commitments are never cash', () => {
    const s = capitalSummary([inv({ proposedCents: 10_000_000, stage: 'verbal_commitment' }), inv({ proposedCents: 4_000_000, stage: 'funds_received', signedCents: 4_000_000, receivedCents: 2_500_000 })], 30_000_000);
    expect(s.verbal).toBe(10_000_000);
    expect(s.received).toBe(2_500_000);
    expect(s.outstanding).toBe(1_500_000);
  });
  it('rejects receipts recorded before funds_received', () => {
    expect(validateInvestor(inv({ stage: 'verbal_commitment', receivedCents: 100 }))).not.toHaveLength(0);
  });
  it('sponsorship packages total $100,000', () => {
    expect(sponsorshipPotential()).toBe(10_000_000);
    expect(sponsorSummary([]).collected).toBe(0);
  });
  it('commercial plan totals $200,000 and budget envelopes total the $300,000 cap', () => {
    expect(REVENUE_PLAN.sponsorshipCents + REVENUE_PLAN.directCents + REVENUE_PLAN.wholesaleCents).toBe(CAMPAIGN_TARGETS.commercialRevenueCents);
    expect(BUDGET_ENVELOPES.reduce((s, e) => s + e.cents, 0)).toBe(BUDGET_CAP_CENTS);
  });
  it('expenses cannot be committed without approval, and requesters cannot self-approve', () => {
    const e: Expense = { id: 'e', envelope: 'sb', category: 'Venue access', vendor: 'V', quoteCents: 100, committedCents: 100, depositCents: 0, invoicedCents: 0, paidCents: 0, status: 'pending_approval', approvedBy: null, requestedBy: 'adam', date: '2027-01-05' };
    expect(() => advanceExpense(e, 'committed', { id: 'adam', canApprove: false })).toThrow();
    expect(() => advanceExpense(e, 'approved', { id: 'adam', canApprove: true })).toThrow();
    const ok = advanceExpense(advanceExpense(e, 'approved', { id: 'brandon', canApprove: true }), 'committed', { id: 'fred', canApprove: false });
    expect(ok.status).toBe('committed');
    expect(budgetSummary([ok]).find((b) => b.id === 'sb')!.remaining).toBe(12_000_000 - 100);
  });
  it('wholesale recognises on fulfilment; subscriptions stay separate', () => {
    const w = wholesaleSummary([{ id: 'w', account: 'Gym', owner: 'adam', lines: [{ product: 'ws-sticks-20', qty: 10, unitCents: 3500 }], status: 'booked', collectedCents: 0 }]);
    expect(w.booked).toBe(35000);
    expect(w.recognized).toBe(0);
    expect(recurringSummary([{ id: 's', source: 'x', event: 'sb-la', monthlyCents: 4999, startedAt: '', active: true }]).arr).toBe(59988);
  });
});

describe('access, attribution, consent, audit', () => {
  it('sales staff cannot see investors or approve budget', () => {
    expect(can('sales', 'investors.view')).toBe(false);
    expect(can('brand_ambassador', 'pos.refund')).toBe(false);
    expect(can('finance_admin', 'budget.approve')).toBe(true);
    expect(can('founder', 'investors.edit')).toBe(true);
  });
  it('public display strips investor and customer fields', () => {
    const safe = publicSafe({ revenueToday: 1, capitalRaised: 2, investorName: 'x', customer_email: 'y', drinksSold: 3 });
    expect(Object.keys(safe).sort()).toEqual(['drinksSold', 'revenueToday']);
  });
  it('builds stable attribution codes and landing URLs', () => {
    expect(attributionCode('sb-la', 'creator', 'Maya J. Rivers')).toBe('LA27-CR-MAYA-J-RIVERS');
    const u = new URL(landingUrl('https://joinaforce.com', 'nba-phx', 'PHX27-EV-MAIN'));
    expect(u.pathname).toBe('/universal');
    expect(u.searchParams.get('src')).toBe('PHX27-EV-MAIN');
  });
  it('marketing respects consent; samples never require it', () => {
    expect(eligibleChannels(null)).toEqual([]);
    expect(eligibleChannels({ email: true, sms: false, unsubscribedAt: null, consentText: 't', at: '' })).toEqual(['email']);
    expect(eligibleChannels({ email: true, sms: true, unsubscribedAt: '2027-03-01', consentText: 't', at: '' })).toEqual([]);
    expect(canReceiveSample(null)).toBe(true);
  });
  it('audit log is tamper-evident', () => {
    let log = appendAudit([], { at: 't1', actor: 'brandon', role: 'founder', action: 'price.update', target: 'ws-rtd-can', detail: '499->549' });
    log = appendAudit(log, { at: 't2', actor: 'fred', role: 'ops_manager', action: 'inventory.receive', target: 'ws-rtd-can', detail: '+100' });
    expect(verifyAudit(log)).toBe(true);
    const forged = log.map((e, i) => (i === 0 ? { ...e, detail: '499->199' } : e));
    expect(verifyAudit(forged)).toBe(false);
  });
  it('CSV escapes quotes and blocks formula injection', () => {
    expect(toCSV([{ a: '=SUM(A1)', b: 'x,"y"' }])).toBe(`a,b\n'=SUM(A1),"x,""y"""`);
  });
});
