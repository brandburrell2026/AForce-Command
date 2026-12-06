// SYNTHETIC development data. Every record here is invented for the demo and
// labelled as such in the UI. Planning targets/allocations come from the
// activation brief; nothing in this file is an actual result.
import { DEFAULT_PRODUCTS, CAMPAIGN_TARGETS, planMovements, attributionCode, DEFAULT_TAX } from '@workspace/event-activation';

let s = 7;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];

export const TEAM = [
  { id: 'brandon', name: 'Brandon Burrell', title: 'Founder & CEO', role: 'founder', duties: ['Executive leadership', 'Fundraising oversight', 'Investor presentations', 'AFORCE OS positioning', 'Strategic partnerships', 'Final financial approvals'] },
  { id: 'julius', name: 'Julius Burrell', title: 'Co-founder & COO', role: 'founder', duties: ['Executive oversight', 'Fundraising', 'Operational accountability', 'Strategic relationships', 'Activation execution'] },
  { id: 'adam', name: 'Adam', title: 'Activation Revenue Lead', role: 'revenue_lead', duties: ['Sponsorship acquisition', 'Commercial partnerships', 'Direct sales strategy', 'Wholesale opportunities', 'Revenue forecasting', 'Customer acquisition strategy', 'ROI accountability', 'Fundraising support', 'Weekly revenue reporting'] },
  { id: 'peter', name: 'Peter Ingwersen', title: 'Advisor — premium brand', role: 'marketing', duties: ['Premium brand positioning', 'International investor introductions', 'Strategic brand partnerships', 'International commercial relationships'] },
  { id: 'kristel', name: 'Kristel van Kleef', title: 'Advisor — creative & experiential', role: 'marketing', duties: ['Creative and experiential strategy', 'Brand positioning', 'Strategic partnerships', 'Investor introductions'] },
  { id: 'kendra', name: 'Kendra Bracken-Ferguson', title: 'Advisor — sports & entertainment', role: 'marketing', duties: ['Sports and entertainment relationships', 'Influencer strategy', 'Media opportunities', 'Sponsorship introductions', 'Investor introductions'] },
  { id: 'fred', name: 'Fred Collins', title: 'Fractional COO — operations & finance', role: 'finance_admin', duties: ['Manufacturing readiness', 'Product inventory', 'Logistics', 'Distribution', 'Fulfillment', 'Financial reporting', 'Commercial operational readiness'] },
];

export const EXTERNAL = [
  { name: 'Atoya Burleson', kind: 'Potential collaborator', status: 'No agreement on file' },
  { name: 'Nate Burleson', kind: 'Potential collaborator', status: 'No agreement on file' },
  { name: 'The Ladies Playbook', kind: 'Potential collaboration (Super Bowl)', status: 'Subject to agreement' },
  { name: 'Athletes', kind: 'Pool', status: 'None confirmed' },
  { name: 'Creators', kind: 'Pool', status: 'None confirmed' },
  { name: 'Event producers', kind: 'Pool', status: 'None confirmed' },
];

const ROLE_FOR_VIEW = { brandon: 'founder', julius: 'founder', adam: 'revenue_lead', fred: 'finance_admin', ops: 'ops_manager', mkt: 'marketing', ba: 'brand_ambassador', sales: 'sales' };
export const VIEWERS = [
  { id: 'brandon', label: 'Brandon — Founder' }, { id: 'julius', label: 'Julius — Founder' },
  { id: 'adam', label: 'Adam — Revenue Lead' }, { id: 'fred', label: 'Fred — Finance Admin' },
  { id: 'ops', label: 'Ops Manager' }, { id: 'mkt', label: 'Marketing' },
  { id: 'ba', label: 'Brand Ambassador' }, { id: 'sales', label: 'Sales' },
].map((v) => ({ ...v, role: ROLE_FOR_VIEW[v.id] }));

export function freshState({ synthetic = true } = {}) {
  s = 7;
  const now = '2026-12-06';
  const st = {
    v: 1,
    synthetic,
    createdAt: now,
    flags: { livePayments: false, publishContent: false, marketingSends: false, offline: false },
    catalog: JSON.parse(JSON.stringify(DEFAULT_PRODUCTS)),
    landed: { 'ws-rtd-can': 140, 'ws-sticks-20': 1400 }, // ASSUMPTION — Fred to confirm landed cost
    sampleCost: { can: 140, stick: 70 },
    tax: JSON.parse(JSON.stringify(DEFAULT_TAX)),
    discounts: [{ code: 'LOCKIN10', label: '10% event offer (proposed)', bps: 1000, approvedBy: 'pending founder approval' }],
    targets: { ...CAMPAIGN_TARGETS },
    thresholds: [
      { product: 'ws-rtd-can', pool: 'retail', min: 300 }, { product: 'ws-sticks-20', pool: 'retail', min: 40 },
      { product: 'ws-rtd-can', pool: 'sampling', min: 500 }, { product: 'ws-sticks-20', pool: 'sampling', min: 500 },
    ],
    movements: planMovements(now),
    lots: [],
    orders: [],
    queue: [],
    ownerAlloc: [
      { owner: 'brandon', label: 'Brandon and Julius', cents: 10_000_000 },
      { owner: 'adam', label: 'Adam', cents: 7_500_000 },
      { owner: 'peter', label: 'Peter Ingwersen', cents: 4_000_000 },
      { owner: 'kendra', label: 'Kendra Bracken-Ferguson', cents: 3_500_000 },
      { owner: 'kristel', label: 'Kristel van Kleef', cents: 3_000_000 },
      { owner: 'fred', label: 'Fred Collins', cents: 2_000_000 },
    ],
    investors: [],
    sponsors: [],
    wholesale: [],
    subs: [],
    expenses: [],
    sources: [],
    meetings: [],
    content: [
      { id: 'c1', item: 'Hero campaign films', target: 2, done: 0 }, { id: 'c2', item: 'Activation recap films', target: 2, done: 0 },
      { id: 'c3', item: 'Athlete & creator interviews', target: 30, done: 0 }, { id: 'c4', item: 'Short-form videos', target: 100, done: 0 },
      { id: 'c5', item: 'Professional photographs', target: 300, done: 0 }, { id: 'c6', item: 'Founder interviews', target: 10, done: 0 },
      { id: 'c7', item: 'Creator collaborations', target: 50, done: 0 }, { id: 'c8', item: 'Live broadcasts', target: 8, done: 0 },
    ],
    posts: [],
    creators: [],
    issues: [],
    samples: { 'sb-la': 0, 'nba-phx': 0 },
    osRegs: { 'sb-la': 0, 'nba-phx': 0 },
    leads: { 'sb-la': 0, 'nba-phx': 0 },
    impressions: 0,
    audit: [],
  };
  // Sources (attribution codes) exist in both modes — they are configuration.
  const src = [
    ['sb-la', 'event', 'Lock In House main'], ['sb-la', 'event', 'Hydration Bar'], ['sb-la', 'sponsor', 'Presenting Partner'],
    ['nba-phx', 'event', 'Performance Is Universal main'], ['nba-phx', 'event', 'Hydration Bar'], ['nba-phx', 'creator', 'Creator Studio'],
  ];
  st.sources = src.map(([event, type, name]) => ({ code: attributionCode(event, type, name), event, type, name, scans: 0, visits: 0, optIns: 0, orders: 0, newCustomers: 0, subs: 0, osRegs: 0, revenueCents: 0 }));
  if (synthetic) addSynthetic(st);
  return st;
}

function addSynthetic(st) {
  const ev = ['sb-la', 'nba-phx'];
  // Verified receipts equal to the plan for both events (synthetic).
  const plan = st.movements.filter((m) => m.kind === 'allocate');
  for (const p of plan) {
    st.movements.push({ ...p, id: `syn_rcv_${p.id}`, kind: 'receive', status: 'verified', at: '2027-02-09', by: 'fred' });
  }
  st.lots = [
    { product: 'ws-rtd-can', lot: 'SYN-BH-2701', expires: '2027-12-03', warehouse: 'ShipBob — Wichita origin', landedCostCents: 140 },
    { product: 'ws-sticks-20', lot: 'SYN-IL-2701', expires: '2027-12-03', warehouse: 'ShipBob — New Jersey origin', landedCostCents: 1400 },
  ];
  // Simulated Super Bowl days 1–3 sales (synthetic).
  const days = ['2027-02-11', '2027-02-12', '2027-02-13'];
  const staff = ['adam', 'ba1', 'ba2', 'sales1'];
  let n = 0;
  for (const d of days) {
    const count = 150 + Math.floor(rnd() * 70);
    for (let i = 0; i < count; i++) {
      const lines = [];
      const r = rnd();
      if (r < 0.78) lines.push({ product: 'ws-rtd-can', qty: 1 + Math.floor(rnd() * 2) });
      if (r > 0.62) lines.push({ product: 'ws-sticks-20', qty: 1 });
      const sub = lines.reduce((a, l) => a + st.catalog[l.product].priceCents * l.qty, 0);
      const tax = Math.round(sub * 0.095);
      const key = `syn${String(++n).padStart(6, '0')}`;
      const src = pick(st.sources.filter((x) => x.event === 'sb-la'));
      st.orders.push({ id: `ord_${key}`, idempotencyKey: key, at: `${d}T${String(11 + Math.floor(rnd() * 9)).padStart(2, '0')}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}`, event: 'sb-la', salesperson: pick(staff), lines, totals: { subtotal: sub, discount: 0, taxable: sub, tax, total: sub + tax }, discountCode: null, attribution: src.code, payment: { provider: 'sandbox', ref: `sandbox_${key}`, status: 'sandbox' }, receiptEmail: null, refundedCents: 0 });
      lines.forEach((l, j) => st.movements.push({ id: `mv_${key}_${j}`, at: d, product: l.product, event: 'sb-la', pool: 'retail', kind: 'sell', qty: -l.qty, status: 'verified', ref: key, by: 'pos' }));
      src.revenueCents += sub;
      src.orders += 1;
    }
    const sc = 1200 + Math.floor(rnd() * 500), ss = 900 + Math.floor(rnd() * 400);
    st.movements.push({ id: `smp_c_${d}`, at: d, product: 'ws-rtd-can', event: 'sb-la', pool: 'sampling', kind: 'sample', qty: -sc, status: 'verified', by: 'ops' });
    st.movements.push({ id: `smp_s_${d}`, at: d, product: 'ws-sticks-20', event: 'sb-la', pool: 'sampling', kind: 'sample', qty: -ss, status: 'verified', by: 'ops' });
    st.samples['sb-la'] += sc + ss;
  }
  for (const x of st.sources) {
    if (x.event !== 'sb-la') continue;
    x.scans = 900 + Math.floor(rnd() * 900); x.visits = Math.floor(x.scans * 0.74); x.optIns = Math.floor(x.visits * 0.31);
    x.newCustomers = Math.floor(x.orders * 0.82); x.subs = Math.floor(x.orders * 0.06); x.osRegs = Math.floor(x.visits * 0.22);
  }
  st.osRegs['sb-la'] = st.sources.reduce((a, x) => a + x.osRegs, 0);
  st.leads['sb-la'] = st.sources.reduce((a, x) => a + x.optIns, 0);
  st.impressions = 1_340_000;
  st.subs = Array.from({ length: st.sources.reduce((a, x) => a + x.subs, 0) }, (_, i) => ({ id: `sub${i}`, source: pick(st.sources).code, event: 'sb-la', monthlyCents: 4999, startedAt: pick(days), active: true }));

  const stages = ['identified', 'introduced', 'meeting_scheduled', 'meeting_completed', 'due_diligence', 'verbal_commitment', 'documentation_pending', 'documents_executed', 'funds_received', 'declined'];
  const owners = ['brandon', 'julius', 'adam', 'peter', 'kendra', 'kristel', 'fred'];
  st.investors = Array.from({ length: 14 }, (_, i) => {
    const stage = stages[Math.min(9, Math.floor(rnd() * 10))];
    const prop = [1_000_000, 2_500_000, 5_000_000, 2_000_000, 1_500_000][i % 5];
    const signed = ['documents_executed', 'funds_received'].includes(stage) ? prop : 0;
    return { id: `inv${i + 1}`, investor: `Synthetic Prospect ${String(i + 1).padStart(2, '0')}`, owner: owners[i % owners.length], introDate: `2026-12-${String(1 + i).padStart(2, '0')}`, proposedCents: prop, stage, meetings: stage === 'identified' ? [] : ['2026-12-10'], nextAction: stage === 'funds_received' ? 'Send thank-you + investor update' : 'Follow up on deck questions', followUp: `2026-12-${String(12 + (i % 15)).padStart(2, '0')}`, docs: signed ? 'executed' : stage === 'documentation_pending' ? 'sent' : 'none', signedCents: signed, receivedCents: stage === 'funds_received' ? prop : 0, notes: 'Synthetic record for development.' };
  });
  st.sponsors = [
    { id: 'sp1', company: 'Synthetic Recovery Co.', contact: 'partnerships@example.com', industry: 'Recovery tech', pkg: 'presenting', owner: 'adam', proposedCents: 5_000_000, negotiation: 'negotiating', contract: 'drafted', invoice: 'not_invoiced', collectedCents: 0, deliverables: ['Pavilion naming', 'Content Studio co-brand'], access: 'Both events', contentRights: '12 months, organic only', postEventReport: false, events: ['sb-la', 'nba-phx'] },
    { id: 'sp2', company: 'Synthetic Apparel Lab', contact: 'brand@example.com', industry: 'Performance apparel', pkg: 'performance', owner: 'kendra', proposedCents: 2_500_000, negotiation: 'agreed', contract: 'signed', invoice: 'paid', collectedCents: 2_500_000, deliverables: ['Staff uniform credit (not for sale)', 'Lock In Challenge'], access: 'Both events', contentRights: '6 months, organic', postEventReport: false, events: ['sb-la', 'nba-phx'] },
    { id: 'sp3', company: 'Synthetic Wellness Hotel', contact: 'events@example.com', industry: 'Hospitality', pkg: 'experience', owner: 'kristel', proposedCents: 1_000_000, negotiation: 'proposal_sent', contract: 'none', invoice: 'not_invoiced', collectedCents: 0, deliverables: ['Investor Lounge host'], access: 'Super Bowl', contentRights: 'Event week only', postEventReport: false, events: ['sb-la'] },
    { id: 'sp4', company: 'Synthetic Sports Media', contact: 'sales@example.com', industry: 'Media', pkg: 'supporting', owner: 'peter', proposedCents: 500_000, negotiation: 'contacted', contract: 'none', invoice: 'not_invoiced', collectedCents: 0, deliverables: ['Logo on backdrop'], access: 'NBA All-Star', contentRights: 'None', postEventReport: false, events: ['nba-phx'] },
  ];
  st.wholesale = [
    { id: 'w1', account: 'Synthetic Gym Group (12 locations)', owner: 'adam', lines: [{ product: 'ws-sticks-20', qty: 120, unitCents: 3600 }], status: 'booked', collectedCents: 0 },
    { id: 'w2', account: 'Synthetic Corporate Wellness', owner: 'adam', lines: [{ product: 'ws-rtd-can', qty: 960, unitCents: 299 }], status: 'fulfilled', collectedCents: 0 },
  ];
  st.expenses = [
    { id: 'e1', envelope: 'sb', category: 'Pavilion construction', vendor: 'Synthetic Fabrication', quoteCents: 3_800_000, committedCents: 3_800_000, depositCents: 1_900_000, invoicedCents: 1_900_000, paidCents: 0, status: 'deposit_paid', approvedBy: 'brandon', requestedBy: 'julius', date: '2027-01-08' },
    { id: 'e2', envelope: 'sb', category: 'Venue access', vendor: 'Synthetic Venue LA', quoteCents: 2_500_000, committedCents: 2_500_000, depositCents: 0, invoicedCents: 0, paidCents: 0, status: 'committed', approvedBy: 'brandon', requestedBy: 'adam', date: '2027-01-05' },
    { id: 'e3', envelope: 'sb', category: 'Photography', vendor: 'Synthetic Studio', quoteCents: 600_000, committedCents: 0, depositCents: 0, invoicedCents: 0, paidCents: 0, status: 'pending_approval', approvedBy: null, requestedBy: 'kristel', date: '2027-01-10' },
    { id: 'e4', envelope: 'inv', category: 'Product manufacturing', vendor: 'iLabs / Bev-Hub (synthetic quote)', quoteCents: 3_100_000, committedCents: 3_100_000, depositCents: 3_100_000, invoicedCents: 3_100_000, paidCents: 0, status: 'invoiced', approvedBy: 'brandon', requestedBy: 'fred', date: '2026-12-15' },
    { id: 'e5', envelope: 'nba', category: 'Venue access', vendor: 'Synthetic Venue PHX', quoteCents: 1_800_000, committedCents: 0, depositCents: 0, invoicedCents: 0, paidCents: 0, status: 'quoted', approvedBy: null, requestedBy: 'adam', date: '2027-01-12' },
    { id: 'e6', envelope: 'sb', category: 'Staffing', vendor: 'Synthetic Staffing LA', quoteCents: 900_000, committedCents: 900_000, depositCents: 0, invoicedCents: 450_000, paidCents: 450_000, status: 'paid', approvedBy: 'fred', requestedBy: 'julius', date: '2027-02-14' },
  ];
  st.meetings = [
    { id: 'm1', kind: 'investor', with: 'Synthetic Prospect 04', owner: 'brandon', date: '2027-02-12', event: 'sb-la', qualified: true, outcome: 'Requested data room' },
    { id: 'm2', kind: 'investor', with: 'Synthetic Prospect 09', owner: 'peter', date: '2027-02-12', event: 'sb-la', qualified: true, outcome: 'Follow-up call' },
    { id: 'm3', kind: 'partner', with: 'Synthetic Gym Group', owner: 'adam', date: '2027-02-11', event: 'sb-la', qualified: true, outcome: 'Wholesale order booked' },
    { id: 'm4', kind: 'partner', with: 'Synthetic Grocery Buyer', owner: 'adam', date: '2027-02-13', event: 'sb-la', qualified: false, outcome: 'Samples sent' },
  ];
  st.creators = [
    { id: 'cr1', name: 'Synthetic Creator A', handle: '@example_a', event: 'sb-la', release: 'signed', rights: 'Organic 12 mo', code: attributionCode('sb-la', 'creator', 'Synthetic Creator A'), status: 'Content delivered' },
    { id: 'cr2', name: 'Synthetic Athlete B', handle: '@example_b', event: 'sb-la', release: 'pending', rights: '—', code: attributionCode('sb-la', 'creator', 'Synthetic Athlete B'), status: 'Interview recorded — release pending, do not publish' },
  ];
  st.posts = [
    { id: 'p1', date: '2027-01-26', phase: 'Pre-event', platform: 'Instagram', pillar: 'The Pause', title: 'Countdown teaser — The Lock In House', status: 'approved' },
    { id: 'p2', date: '2027-02-11', phase: 'Live', platform: 'TikTok', pillar: 'Watermelon Surge', title: 'First pour at the Hydration Bar', status: 'published' },
    { id: 'p3', date: '2027-02-12', phase: 'Live', platform: 'LinkedIn', pillar: 'Founder vision', title: 'Brandon: why performance is universal', status: 'in_review' },
    { id: 'p4', date: '2027-02-24', phase: 'Post-event', platform: 'YouTube', pillar: 'Performance Is Universal', title: 'Two weekends recap film', status: 'draft' },
  ];
  st.content.forEach((c) => { c.done = Math.floor(c.target * (0.1 + rnd() * 0.35)); });
  st.issues = [{ id: 'i1', date: '2027-02-12', event: 'sb-la', text: 'Refrigeration unit 2 above 40°F for 25 min — product moved', owner: 'fred', resolved: true }];
}
