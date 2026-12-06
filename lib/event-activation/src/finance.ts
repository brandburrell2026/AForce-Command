/**
 * Event Activation — fundraising, sponsorship, commercial revenue and budget
 * ledgers (PURE).
 *
 * Hard rules encoded here:
 *  - Investment capital is NEVER operating revenue. It lives in its own ledger
 *    and is excluded from every revenue total.
 *  - Verbal commitments are never cash. Only `funds_received` (with an actual
 *    received amount) counts as capital raised.
 *  - Sponsorship / wholesale track booked → fulfilled → invoiced → collected →
 *    recognized separately.
 *  - Budget lines need an approval before any commitment; no auto-payments.
 *  - Subscriptions are tracked as recurring (MRR/ARR) separately from
 *    immediate product sales.
 */

export const FUNDRAISING_STAGES = [
  'identified', 'introduced', 'meeting_scheduled', 'meeting_completed', 'due_diligence',
  'verbal_commitment', 'documentation_pending', 'documents_executed', 'funds_received', 'declined',
] as const;
export type FundraisingStage = (typeof FUNDRAISING_STAGES)[number];

export interface InvestorRecord {
  id: string;
  investor: string;
  owner: string;              // relationship owner (team member id)
  introDate: string | null;
  proposedCents: number;
  stage: FundraisingStage;
  meetings: string[];
  nextAction: string;
  followUp: string | null;
  docs: 'none' | 'sent' | 'in_review' | 'executed';
  signedCents: number;
  receivedCents: number;
  notes: string;
}

export interface CapitalSummary {
  targetCents: number;
  proposed: number;
  verbal: number;       // verbal-commitment stage, NOT cash
  signed: number;       // executed documents
  received: number;     // cash actually received
  outstanding: number;  // signed − received
  qualifiedMeetings: number;
}

export function capitalSummary(rows: readonly InvestorRecord[], targetCents: number): CapitalSummary {
  let proposed = 0, verbal = 0, signed = 0, received = 0, qualifiedMeetings = 0;
  const after = (s: FundraisingStage, ref: FundraisingStage) => FUNDRAISING_STAGES.indexOf(s) >= FUNDRAISING_STAGES.indexOf(ref);
  for (const r of rows) {
    if (r.stage === 'declined') continue;
    proposed += r.proposedCents;
    if (r.stage === 'verbal_commitment' || r.stage === 'documentation_pending') verbal += r.proposedCents;
    if (after(r.stage, 'documents_executed')) signed += r.signedCents;
    if (r.stage === 'funds_received') received += r.receivedCents;
    if (after(r.stage, 'meeting_completed')) qualifiedMeetings += 1;
  }
  return { targetCents, proposed, verbal, signed, received, outstanding: Math.max(0, signed - received), qualifiedMeetings };
}

export function validateInvestor(r: InvestorRecord): string[] {
  const e: string[] = [];
  if (!r.investor.trim()) e.push('Investor name is required.');
  if (r.proposedCents < 0 || r.signedCents < 0 || r.receivedCents < 0) e.push('Amounts cannot be negative.');
  if (r.receivedCents > 0 && r.stage !== 'funds_received') e.push('Funds can only be recorded as received at the "Funds received" stage.');
  if (r.stage === 'funds_received' && r.receivedCents <= 0) e.push('Enter the actual amount received.');
  if (r.receivedCents > r.signedCents && r.signedCents > 0) e.push('Received cannot exceed the signed amount.');
  if ((r.stage === 'documents_executed' || r.stage === 'funds_received') && r.signedCents <= 0) e.push('Enter the signed investment amount.');
  return e;
}

// ── Sponsorship ────────────────────────────────────────────────────────────

export const SPONSOR_PACKAGES = [
  { id: 'presenting', name: 'Presenting Partner', priceCents: 5_000_000, targetCount: 1 },
  { id: 'performance', name: 'Performance Partner', priceCents: 2_500_000, targetCount: 1 },
  { id: 'experience', name: 'Experience Partner', priceCents: 1_000_000, targetCount: 2 },
  { id: 'supporting', name: 'Supporting Partner', priceCents: 500_000, targetCount: 1 },
] as const;
export type SponsorPackage = (typeof SPONSOR_PACKAGES)[number]['id'];

export type NegotiationStatus = 'prospect' | 'contacted' | 'proposal_sent' | 'negotiating' | 'agreed' | 'lost';
export type ContractStatus = 'none' | 'drafted' | 'sent' | 'signed';
export type InvoiceStatus = 'not_invoiced' | 'invoiced' | 'partially_paid' | 'paid';

export interface SponsorRecord {
  id: string;
  company: string;
  contact: string;
  industry: string;
  pkg: SponsorPackage;
  owner: string;
  proposedCents: number;
  negotiation: NegotiationStatus;
  contract: ContractStatus;
  invoice: InvoiceStatus;
  collectedCents: number;
  deliverables: string[];
  access: string;
  contentRights: string;
  postEventReport: boolean;
  events: Array<'sb-la' | 'nba-phx'>;
}

export function sponsorshipPotential(): number {
  return SPONSOR_PACKAGES.reduce((s, p) => s + p.priceCents * p.targetCount, 0);
}

export function sponsorSummary(rows: readonly SponsorRecord[]) {
  let pipeline = 0, contracted = 0, invoiced = 0, collected = 0;
  for (const r of rows) {
    if (r.negotiation === 'lost') continue;
    pipeline += r.proposedCents;
    if (r.contract === 'signed') contracted += r.proposedCents;
    if (r.invoice !== 'not_invoiced') invoiced += r.proposedCents;
    collected += r.collectedCents;
  }
  return { pipeline, contracted, invoiced, collected };
}

// ── Commercial revenue (sponsorship + direct + wholesale) ─────────────────

export const REVENUE_PLAN = {
  sponsorshipCents: 10_000_000,
  directCents: 7_000_000,
  wholesaleCents: 3_000_000,
} as const;

export interface WholesaleOrder {
  id: string;
  account: string;
  owner: string;
  lines: Array<{ product: 'ws-rtd-can' | 'ws-sticks-20'; qty: number; unitCents: number }>;
  status: 'booked' | 'fulfilled' | 'invoiced' | 'collected' | 'cancelled';
  collectedCents: number;
}

export function wholesaleSummary(rows: readonly WholesaleOrder[]) {
  let booked = 0, fulfilled = 0, collected = 0;
  for (const r of rows) {
    if (r.status === 'cancelled') continue;
    const v = r.lines.reduce((s, l) => s + l.qty * l.unitCents, 0);
    booked += v;
    if (r.status !== 'booked') fulfilled += v;
    collected += r.collectedCents;
  }
  // Revenue is recognized on fulfilment (delivery), not on booking.
  return { booked, fulfilled, recognized: fulfilled, collected };
}

// ── Budget ─────────────────────────────────────────────────────────────────

export const BUDGET_CAP_CENTS = 30_000_000;

export const BUDGET_ENVELOPES = [
  { id: 'sb', label: 'Super Bowl activation', cents: 12_000_000 },
  { id: 'nba', label: 'NBA All-Star activation', cents: 8_000_000 },
  { id: 'inv', label: 'Shared inventory & logistics', cents: 5_000_000 },
  { id: 'post', label: 'Post-event acquisition & marketing', cents: 3_000_000 },
  { id: 'cont', label: 'Contingency reserve', cents: 2_000_000 },
] as const;
export type EnvelopeId = (typeof BUDGET_ENVELOPES)[number]['id'];

export const EXPENSE_CATEGORIES = [
  'Venue access', 'Event production', 'Pavilion construction', 'Creative production', 'Photography',
  'Videography', 'Talent', 'Staffing', 'Travel', 'Accommodation', 'Product manufacturing', 'Refrigeration',
  'Transportation', 'Warehousing', 'Insurance', 'Permits', 'Payment processing', 'Digital marketing', 'Contingency',
] as const;

export type ExpenseStatus = 'quoted' | 'pending_approval' | 'approved' | 'committed' | 'deposit_paid' | 'invoiced' | 'paid' | 'rejected';

export interface Expense {
  id: string;
  envelope: EnvelopeId;
  category: (typeof EXPENSE_CATEGORIES)[number];
  vendor: string;
  quoteCents: number;
  committedCents: number;
  depositCents: number;
  invoicedCents: number;
  paidCents: number;
  status: ExpenseStatus;
  approvedBy: string | null;
  requestedBy: string;
  date: string;
}

const ORDER: ExpenseStatus[] = ['quoted', 'pending_approval', 'approved', 'committed', 'deposit_paid', 'invoiced', 'paid'];

/** Approval gate: nothing moves to committed or later without an approver. */
export function advanceExpense(e: Expense, to: ExpenseStatus, actor: { id: string; canApprove: boolean }): Expense {
  if (to === 'rejected') {
    if (!actor.canApprove) throw new Error('Only a finance approver can reject.');
    return { ...e, status: 'rejected' };
  }
  if (e.status === 'rejected') throw new Error('Rejected expenses cannot move.');
  const from = ORDER.indexOf(e.status), dest = ORDER.indexOf(to);
  if (dest < from) throw new Error('Expenses cannot move backwards.');
  if (to === 'approved') {
    if (!actor.canApprove) throw new Error('Approval requires budget.approve.');
    if (actor.id === e.requestedBy) throw new Error('Requester cannot approve their own expense.');
    return { ...e, status: 'approved', approvedBy: actor.id };
  }
  if (dest >= ORDER.indexOf('committed') && !e.approvedBy) throw new Error('Approve the expense before committing funds.');
  return { ...e, status: to };
}

export function budgetSummary(rows: readonly Expense[]) {
  const by = new Map<EnvelopeId, { approved: number; committed: number; paid: number; invoicedOutstanding: number; actual: number }>();
  for (const env of BUDGET_ENVELOPES) by.set(env.id, { approved: 0, committed: 0, paid: 0, invoicedOutstanding: 0, actual: 0 });
  for (const r of rows) {
    if (r.status === 'rejected' || r.status === 'quoted' || r.status === 'pending_approval') continue;
    const b = by.get(r.envelope)!;
    b.approved += r.quoteCents;
    if (ORDER.indexOf(r.status) >= ORDER.indexOf('committed')) b.committed += r.committedCents;
    b.paid += r.paidCents + r.depositCents;
    b.invoicedOutstanding += Math.max(0, r.invoicedCents - r.paidCents - r.depositCents);
    b.actual += Math.max(r.invoicedCents, r.paidCents + r.depositCents);
  }
  return BUDGET_ENVELOPES.map((env) => {
    const b = by.get(env.id)!;
    return { ...env, ...b, remaining: env.cents - Math.max(b.committed, b.actual), variance: env.cents - b.actual };
  });
}

// ── Subscriptions (kept separate from product revenue) ────────────────────

export interface Subscription { id: string; source: string; event: 'sb-la' | 'nba-phx'; monthlyCents: number; startedAt: string; active: boolean }

export function recurringSummary(rows: readonly Subscription[]) {
  const active = rows.filter((r) => r.active);
  const mrr = active.reduce((s, r) => s + r.monthlyCents, 0);
  return { subscribers: active.length, mrr, arr: mrr * 12 };
}
