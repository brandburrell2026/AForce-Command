// AFORCE Activation Command Center — founder-review build.
// All business rules live in @workspace/event-activation (tested). This file
// is presentation + workflow wiring only. Data is per-browser and synthetic.
import * as A from '@workspace/event-activation';
import { freshState, TEAM, EXTERNAL, VIEWERS } from './seed.js';

const KEY = 'aforce-activation-cc-v1';
const $ = (c) => A.fmtUSD(c);
const $k = (c) => A.fmtUSD(c, { compact: true });
const N = (n) => Number(n || 0).toLocaleString('en-US');
const P = (x) => `${(x * 100).toFixed(x < 0.1 && x > 0 ? 1 : 0)}%`;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EVN = { 'sb-la': 'Super Bowl · LA', 'nba-phx': 'NBA All-Star · PHX', reserve: 'Shared reserve' };
const PN = { 'ws-rtd-can': 'Drink (11 oz can)', 'ws-sticks-20': 'Sticks (20-ct box)' };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const nowStamp = () => { const d = new Date(); return `${today()}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 20);
const tName = (id) => TEAM.find((t) => t.id === id)?.name || id;

function load() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch { return null; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage unavailable — session only */ } }

let S = load() || freshState();
ensureDefaults();
const UI = { route: 'exec', event: 'all', from: '', to: '', cat: 'all', member: 'all', viewer: 'brandon', cart: [], disc: '', posEvent: 'sb-la', lpSrc: null, receipt: null, rptEvent: 'sb-la', rptDate: '' };
try { Object.assign(UI, JSON.parse(localStorage.getItem(KEY + ':ui') || '{}'), { cart: [], receipt: null }); } catch { /* ignore */ }
const role = () => VIEWERS.find((v) => v.id === UI.viewer)?.role || 'sales';
const can = (p) => A.can(role(), p);

function ensureDefaults() {
  S.readiness ??= [
    ['Staff roster confirmed (LA)', 'sb-la'], ['Staff roster confirmed (PHX)', 'nba-phx'], ['Food handler / permits filed (LA)', 'sb-la'],
    ['Permits filed (PHX)', 'nba-phx'], ['Refrigeration tested', 'sb-la'], ['POS devices charged & signed in (sandbox)', 'sb-la'],
    ['QR signage printed & scanned end-to-end', 'sb-la'], ['Insurance certificate on file', 'sb-la'], ['Media releases printed', 'sb-la'],
    ['Phoenix transfer truck booked', 'nba-phx'],
  ].map(([t, e], i) => ({ id: `r${i}`, text: t, event: e, done: S.synthetic && i < 6 }));
  S.shipments ??= [
    { id: 's1', what: 'RTD cans — full allocation', from: 'Bev-Hub, Wichita KS', to: 'LA staging warehouse', eta: '2027-02-05', status: S.synthetic ? 'delivered' : 'planned', owner: 'fred' },
    { id: 's2', what: 'Stick boxes + sampling sticks', from: 'iLabs / NJ 3PL', to: 'LA staging warehouse', eta: '2027-02-06', status: S.synthetic ? 'delivered' : 'planned', owner: 'fred' },
    { id: 's3', what: 'Pavilion kit + refrigeration (reusable)', from: 'LA venue', to: 'Phoenix venue', eta: '2027-02-16', status: 'planned', owner: 'fred' },
    { id: 's4', what: 'PHX allocation (cans + sticks)', from: 'LA staging / 3PL', to: 'Phoenix venue', eta: '2027-02-16', status: 'planned', owner: 'fred' },
  ];
  S.schedule ??= [
    ['2026-12', 'Establish campaign strategy; confirm fundraising responsibilities', 'brandon'], ['2026-12', 'Create sponsorship materials', 'adam'],
    ['2026-12', 'Confirm manufacturing quantities', 'fred'], ['2026-12', 'Identify activation venues', 'julius'], ['2026-12', 'Build the Activation Command Center', 'brandon'],
    ['2027-01', 'Secure investment capital', 'brandon'], ['2027-01', 'Finalize sponsorships', 'adam'], ['2027-01', 'Confirm product availability', 'fred'],
    ['2027-01', 'Finalize venues, staffing and creative', 'julius'], ['2027-01', 'Complete event sales integrations; test acquisition flows', 'adam'],
    ['2027-02-11', 'Super Bowl — Lock In House opens (Day 1)', 'julius'], ['2027-02-12', 'Private investor preview · founder presentation', 'brandon'],
    ['2027-02-13', 'Athlete performance conversations · creator interviews', 'kendra'], ['2027-02-14', 'Game-day hydration experience · close + reconcile', 'fred'],
    ['2027-02-16', 'Transfer reusable pavilion to Phoenix', 'fred'], ['2027-02-18', 'NBA All-Star — Performance Is Universal opens', 'julius'],
    ['2027-02-19', 'The Lock In Challenge · basketball creator interviews', 'kendra'], ['2027-02-20', 'Women in sports discussion', 'kristel'],
    ['2027-02-21', 'Final day · reconcile · commercial follow-ups', 'adam'], ['2027-03', 'Retention, subscriptions, wholesale conversion', 'adam'],
    ['2027-04', 'Investor follow-up; partnership development', 'brandon'], ['2027-05', 'Campaign ROI assessment', 'fred'],
  ].map(([when, what, owner], i) => ({ id: `sc${i}`, when, what, owner, status: 'proposed' }));
  S.experiences ??= {
    'sb-la': ['AFORCE Hydration Bar', 'Watermelon Surge Product Experience', 'AFORCE OS Demonstration Lab', 'Athlete and Creator Content Studio', 'Investor and Strategic Partner Lounge', 'Consumer Product Sales Station'].map((x) => ({ name: x, ready: false })),
    'nba-phx': ['AFORCE Hydration Bar', 'Watermelon Surge Product Experience', 'AFORCE OS Demonstration Lab', 'Basketball Performance Experience', 'Creator Content Studio', 'Consumer Product Sales Station'].map((x) => ({ name: x, ready: false })),
  };
}

// ── actions & audit ──────────────────────────────────────────────────────
function act(action, target, detail, fn) {
  try {
    fn();
    S.audit = A.appendAudit(S.audit, { at: nowStamp(), actor: UI.viewer, role: role(), action, target: String(target), detail: String(detail).slice(0, 200) });
    save();
    render();
    return true;
  } catch (e) { toast(e.message || String(e)); return false; }
}
let tt;
function toast(m) { let t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); } t.textContent = m; clearTimeout(tt); tt = setTimeout(() => t.remove(), 3600); }

// ── filters & metrics ────────────────────────────────────────────────────
const evOk = (e) => UI.event === 'all' || e === UI.event || (Array.isArray(e) && e.includes(UI.event));
const dOk = (d) => (!UI.from || d.slice(0, 10) >= UI.from) && (!UI.to || d.slice(0, 10) <= UI.to);
const mOk = (o) => UI.member === 'all' || o === UI.member;

function metrics(ev = UI.event) {
  const eOk = (e) => ev === 'all' || e === ev || (Array.isArray(e) && e.includes(ev));
  const orders = S.orders.filter((o) => eOk(o.event) && dOk(o.at) && (UI.member === 'all' || o.salesperson === UI.member));
  const product = orders.reduce((a, o) => a + A.netSales(o), 0);
  const cans = orders.reduce((a, o) => a + o.lines.filter((l) => l.product === 'ws-rtd-can').reduce((b, l) => b + l.qty, 0) * (o.payment.status === 'refunded' ? 0 : 1), 0);
  const boxes = orders.reduce((a, o) => a + o.lines.filter((l) => l.product === 'ws-sticks-20').reduce((b, l) => b + l.qty, 0) * (o.payment.status === 'refunded' ? 0 : 1), 0);
  const cogs = cans * S.landed['ws-rtd-can'] + boxes * S.landed['ws-sticks-20'];
  const sp = A.sponsorSummary(S.sponsors.filter((x) => eOk(x.events) && mOk(x.owner)));
  const wh = A.wholesaleSummary(S.wholesale.filter((x) => mOk(x.owner)));
  const whShare = ev === 'all' ? 1 : 0; // wholesale is campaign-level
  const bud = A.budgetSummary(S.expenses);
  const envFor = ev === 'sb-la' ? ['sb'] : ev === 'nba-phx' ? ['nba'] : bud.map((b) => b.id);
  const spend = bud.filter((b) => envFor.includes(b.id)).reduce((a, b) => a + b.actual, 0);
  const committed = bud.filter((b) => envFor.includes(b.id)).reduce((a, b) => a + b.committed, 0);
  const budCap = bud.filter((b) => envFor.includes(b.id)).reduce((a, b) => a + b.cents, 0);
  const srcs = S.sources.filter((s) => eOk(s.event));
  const sum = (k) => srcs.reduce((a, s) => a + (s[k] || 0), 0);
  const samples = ['ws-rtd-can', 'ws-sticks-20'].reduce((a, p) => a + A.balance(S.movements.filter((m) => dOk(m.at)), p, ev === 'all' ? 'all' : ev, 'sampling').sampled, 0);
  const cap = A.capitalSummary(S.investors.filter((r) => mOk(r.owner)), S.targets.capitalRaisedCents);
  const recur = A.recurringSummary(S.subs.filter((s) => eOk(s.event)));
  const commercialActual = (UI.cat === 'all' || UI.cat === 'product' ? product : 0) + (UI.cat === 'all' || UI.cat === 'sponsorship' ? sp.collected : 0) + (UI.cat === 'all' || UI.cat === 'wholesale' ? wh.recognized * whShare : 0);
  const commitments = (UI.cat === 'all' || UI.cat === 'sponsorship' ? Math.max(0, sp.contracted - sp.collected) : 0) + (UI.cat === 'all' || UI.cat === 'wholesale' ? Math.max(0, wh.booked - wh.recognized) * whShare : 0);
  const newCustomers = sum('newCustomers');
  const meet = S.meetings.filter((m) => eOk(m.event) && m.qualified && mOk(m.owner));
  return {
    orders, product, cans, boxes, cogs, sp, wh: { ...wh, booked: wh.booked * whShare, recognized: wh.recognized * whShare, collected: wh.collected * whShare },
    spend, committed, budCap, remaining: budCap - Math.max(spend, committed), samples, cap, recur, commercialActual, commitments,
    cash: product + sp.collected + wh.collected * whShare, newCustomers, cac: newCustomers ? Math.round(spend / newCustomers) : 0,
    osRegs: sum('osRegs'), scans: sum('scans'), optIns: sum('optIns'), invMeet: meet.filter((m) => m.kind === 'investor').length, partMeet: meet.filter((m) => m.kind === 'partner').length,
    profit: commercialActual - cogs - spend,
    retail: { cans: A.balance(S.movements, 'ws-rtd-can', ev === 'all' ? 'all' : ev, 'retail'), boxes: A.balance(S.movements, 'ws-sticks-20', ev === 'all' ? 'all' : ev, 'retail') },
    alerts: A.lowStockAlerts(S.movements, S.thresholds, ev === 'all' ? ['sb-la', 'nba-phx'] : [ev]),
  };
}

// ── UI atoms ─────────────────────────────────────────────────────────────
const TAG = { act: '<span class="tag t-act">ACTUAL</span>', com: '<span class="tag t-com">COMMITTED</span>', proj: '<span class="tag t-proj">PROJECTION</span>', tgt: '<span class="tag t-tgt">TARGET</span>', syn: '<span class="tag t-bad">SYNTHETIC</span>' };
function kpi(label, value, sub = '', tag = 'act', prog = null, cls = '') {
  const bar = prog === null ? '' : `<div class="bar" role="img" aria-label="${Math.round(Math.min(1, prog.v) * 100)}% of target">${prog.u ? `<u style="left:${Math.min(100, prog.v * 100)}%;width:${Math.max(0, Math.min(100 - prog.v * 100, prog.u * 100))}%"></u>` : ''}<i class="${cls}" style="width:${Math.min(100, prog.v * 100)}%"></i></div>`;
  if (typeof value === 'string' && /^\$[\d,]{5,}\.\d\d$/.test(value)) value = value.slice(0, -3);
  return `<div class="card kpi"><div class="l"><span>${label}</span>${TAG[tag] || ''}</div><div class="v">${value}</div><div class="s">${sub}</div>${bar}</div>`;
}
const head = (kick, title, lede = '') => `<div class="kick">${kick}</div><h1>${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ''}`;
const stTag = (s) => {
  const ok = ['funds_received', 'signed', 'paid', 'agreed', 'approved', 'delivered', 'published', 'done', 'collected', 'fulfilled', 'executed', 'captured'];
  const bad = ['declined', 'lost', 'rejected', 'cancelled', 'refunded'];
  const k = ok.includes(s) ? 't-ok' : bad.includes(s) ? 't-bad' : ['identified', 'prospect', 'none', 'not_invoiced', 'draft', 'quoted', 'planned', 'proposed'].includes(s) ? 't-mute' : 't-warn';
  return `<span class="tag ${k}">${esc(String(s).replace(/_/g, ' '))}</span>`;
};
const denied = (what) => `<div class="band">${head('Restricted', 'You don’t have access to <strong>' + what + '</strong>.', `Signed in as ${esc(VIEWERS.find((v) => v.id === UI.viewer).label)}. Investor, budget and customer data are limited to authorized roles.`)}</div>`;

// ── navigation ───────────────────────────────────────────────────────────
const ROUTES = [
  ['Command', [['exec', 'Executive dashboard', 'dashboard.view'], ['live', 'Live event mode', 'live.view'], ['adam', 'Revenue lead · Adam', 'sponsors.view'], ['team', 'Team & advisors', 'team.view']]],
  ['Activations', [['events', 'Super Bowl & All-Star', 'dashboard.view'], ['schedule', 'Event schedule', 'team.view'], ['logistics', 'Logistics', 'inventory.view'], ['design', 'Pavilion concepts', 'team.view']]],
  ['Money', [['fund', 'Fundraising', 'investors.view'], ['meetings', 'Investor & partner meetings', 'sponsors.view'], ['sponsors', 'Sponsorships', 'sponsors.view'], ['model', 'Financial model', 'budget.view'], ['budget', 'Budget', 'budget.view']]],
  ['Sell', [['pos', 'Event POS', 'pos.sell'], ['inventory', 'Inventory', 'inventory.view'], ['acq', 'Customer acquisition', 'dashboard.view'], ['os', 'AFORCE OS demo', 'live.view']]],
  ['Brand & reports', [['content', 'Content & creators', 'content.edit'], ['reports', 'Daily reports', 'reports.export'], ['post', 'Post-event performance', 'dashboard.view'], ['security', 'Security & readiness', 'audit.view']]],
];
const allowed = (r) => { for (const [, items] of ROUTES) for (const [id, , p] of items) if (id === r) return can(p); return false; };

function renderNav() {
  const alerts = metrics('all').alerts.length;
  document.getElementById('nav').innerHTML = ROUTES.map(([g, items]) => {
    const vis = items.filter(([, , p]) => can(p));
    if (!vis.length) return '';
    return `<h6>${g}</h6>` + vis.map(([id, label]) => `<button data-go="${id}" ${UI.route === id ? 'aria-current="page"' : ''}><span>${label}</span>${id === 'inventory' && alerts ? '<span class="dot" aria-label="alerts"></span>' : ''}</button>`).join('');
  }).join('');
}
function renderTop() {
  const ev = [['all', 'Combined'], ['sb-la', 'Super Bowl'], ['nba-phx', 'NBA All-Star']];
  document.getElementById('top').innerHTML = `
    <div class="seg" role="group" aria-label="Event">${ev.map(([k, l]) => `<button data-ev="${k}" aria-pressed="${UI.event === k}">${l}</button>`).join('')}</div>
    <label class="row" style="gap:6px;font-size:13px">From <input type="date" id="fFrom" value="${UI.from}" min="2026-12-01" max="2027-05-31"></label>
    <label class="row" style="gap:6px;font-size:13px">To <input type="date" id="fTo" value="${UI.to}" min="2026-12-01" max="2027-05-31"></label>
    <select id="fCat" aria-label="Revenue category">${[['all', 'All revenue'], ['product', 'Product sales'], ['sponsorship', 'Sponsorship'], ['wholesale', 'Wholesale']].map(([k, l]) => `<option value="${k}" ${UI.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select id="fMem" aria-label="Team member"><option value="all">All team</option>${TEAM.map((t) => `<option value="${t.id}" ${UI.member === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
    <span class="grow"></span>
    ${S.synthetic ? '<span class="chip syn" title="Every figure in this build is invented for development">● SYNTHETIC DATA</span>' : '<span class="chip off">Planning data only</span>'}
    <span class="chip off">Live payments OFF</span>
    <select id="viewer" aria-label="View as role (demo — production uses Clerk roles)">${VIEWERS.map((v) => `<option value="${v.id}" ${UI.viewer === v.id ? 'selected' : ''}>View as: ${esc(v.label)}</option>`).join('')}</select>`;
}

// ── pages ────────────────────────────────────────────────────────────────
const P_ = {};

P_.exec = () => {
  const m = metrics(), T = S.targets;
  const evLbl = UI.event === 'all' ? 'Combined campaign' : EVN[UI.event];
  const tgtRev = UI.event === 'all' ? T.commercialRevenueCents : A.EVENTS[UI.event].revenueTargetCents;
  const pctRev = m.commercialActual / tgtRev;
  return `<section class="band">${head(`Executive dashboard · ${evLbl}`, `<strong>${$k(m.commercialActual)}</strong> of ${$k(tgtRev)} commercial revenue`, `Capital raised is tracked separately and never counted as revenue. ${S.synthetic ? 'Figures below are synthetic development data, simulating Super Bowl days 1–3.' : ''}`)}
    <div class="legend" style="margin-bottom:14px">${TAG.act} verified results ${TAG.com} signed/booked, not yet collected ${TAG.proj} model output ${TAG.tgt} planning target · hatched bar = committed</div>
    <div class="grid g4">
      ${kpi('Capital raised (cash received)', $(m.cap.received), `Signed ${$k(m.cap.signed)} · verbal ${$k(m.cap.verbal)} (not cash) · target ${$k(T.capitalRaisedCents)}`, 'act', { v: m.cap.received / T.capitalRaisedCents, u: (m.cap.signed - m.cap.received) / T.capitalRaisedCents }, 'b')}
      ${kpi('Commercial revenue', $(m.commercialActual), `+ ${$k(m.commitments)} committed · target ${$k(tgtRev)}`, 'act', { v: pctRev, u: m.commitments / tgtRev }, 'r')}
      ${kpi('Sponsorship revenue (collected)', $(m.sp.collected), `Contracted ${$k(m.sp.contracted)} · pipeline ${$k(m.sp.pipeline)}`, 'act', { v: m.sp.collected / T.sponsorshipCents, u: (m.sp.contracted - m.sp.collected) / T.sponsorshipCents })}
      ${kpi('Product sales (net of tax)', $(m.product), `${N(m.cans)} drinks · ${N(m.boxes)} stick boxes · plan $70.0K`, 'act', { v: m.product / A.REVENUE_PLAN.directCents })}
      ${kpi('Wholesale orders', $(m.wh.recognized), `Booked ${$k(m.wh.booked)} · collected ${$k(m.wh.collected)} · plan $30.0K`, 'act', { v: m.wh.recognized / A.REVENUE_PLAN.wholesaleCents, u: (m.wh.booked - m.wh.recognized) / A.REVENUE_PLAN.wholesaleCents })}
      ${kpi('Total collected cash', $(m.cash), 'Product + sponsorship + wholesale. Excludes capital and sales tax.', 'act')}
      ${kpi('Outstanding commitments', $(m.commitments), 'Signed sponsorships and booked wholesale not yet collected', 'com')}
      ${kpi('Campaign expenses (actual)', $(m.spend), `Committed ${$k(m.committed)} of ${$k(m.budCap)} budget`, 'act', { v: m.spend / m.budCap, u: (m.committed - m.spend) / m.budCap })}
      ${kpi('Remaining budget', $(m.remaining), 'Budget − max(committed, actual)', 'act')}
      ${kpi('Retail inventory available', `${N(m.retail.cans.onHand)} · ${N(m.retail.boxes.onHand)}`, 'Cans · sealed 20-ct boxes (verified only)', 'act')}
      ${kpi('Samples distributed', N(m.samples), `Target ${N(T.samplingInteractions)} interactions`, 'act', { v: m.samples / T.samplingInteractions }, 'g')}
      ${kpi('New paying customers', N(m.newCustomers), `CAC ${m.cac ? $(m.cac) : '—'} · target ${N(T.newPayingCustomers)}`, 'act', { v: m.newCustomers / T.newPayingCustomers })}
      ${kpi('AFORCE OS registrations', N(m.osRegs), `Target ${N(T.osBetaRegistrations)}`, 'act', { v: m.osRegs / T.osBetaRegistrations }, 'b')}
      ${kpi('Recurring subscribers', N(m.recur.subscribers), `MRR ${$(m.recur.mrr)} · tracked apart from product sales`, 'act', { v: m.recur.subscribers / T.recurringSubscribers })}
      ${kpi('Qualified meetings', `${m.invMeet} · ${m.partMeet}`, `Investor (target ${T.investorMeetings}) · partnership (target ${T.partnershipMeetings})`, 'act', { v: (m.invMeet + m.partMeet) / (T.investorMeetings + T.partnershipMeetings) })}
      ${kpi('Social impressions', N(S.impressions), `Target ${N(T.socialImpressions)} · manual entry until analytics is connected`, 'act', { v: S.impressions / T.socialImpressions })}
    </div></section>
    <section class="band"><div class="grid g2">
      <div class="card dark"><div class="kpi"><div class="l"><span>Activation profitability</span><span class="tag t-mute">ACTUAL TO DATE</span></div>
        <div class="v" style="color:${m.profit < 0 ? '#ff8a7a' : '#7de0a4'}">${$(m.profit)}</div>
        <div class="s" style="color:#a9a59d">Commercial revenue ${$k(m.commercialActual)} − product COGS ${$k(m.cogs)} (landed-cost assumption) − campaign spend ${$k(m.spend)}. Campaign spend is front-loaded; most revenue lands during event week.</div></div></div>
      <div class="card"><h3>Operational alerts</h3>${m.alerts.length ? m.alerts.map((a) => `<div class="warnbox" style="margin:6px 0">${PN[a.product]} · ${a.pool} · ${EVN[a.event]}: ${N(a.onHand)} left (threshold ${N(a.min)}). Fred and admins notified.</div>`).join('') : '<div class="okbox">No inventory below threshold.</div>'}
      ${S.issues.filter((i) => !i.resolved).map((i) => `<div class="warnbox" style="margin:6px 0">${esc(i.text)}</div>`).join('')}</div>
    </div></section>
    <section class="band"><h2>Event split</h2><div class="grid g2">${['sb-la', 'nba-phx'].map((e) => { const x = metrics(e); const t = A.EVENTS[e]; return `<div class="card"><div class="row sp"><h3>${t.identity}</h3><span class="note">${t.city} · ${t.start.slice(5)}–${t.end.slice(5)}</span></div>
      <div class="grid g3">${kpi('Revenue', $k(x.commercialActual), `target ${$k(t.revenueTargetCents)}`, '', { v: x.commercialActual / t.revenueTargetCents }, 'r')}${kpi('Samples', N(x.samples), '')}${kpi('OS regs', N(x.osRegs), '')}</div></div>`; }).join('')}</div></section>`;
};

P_.live = () => `<section class="band">${head('Live event mode', 'Tablet & screen <strong>scoreboard</strong>', 'Public-safe: shows no investor, capital, budget or customer-level data. Open it full-screen on the executive display.')}
  <div class="row"><button class="btn red" data-a="liveOpen" data-ev="sb-la">Open full screen — Super Bowl</button><button class="btn" data-a="liveOpen" data-ev="nba-phx">Open full screen — NBA All-Star</button></div></section>
  <section class="band"><div class="live" style="position:static;border-radius:18px">${liveHTML(UI.event === 'nba-phx' ? 'nba-phx' : 'sb-la').replace(/<button[^>]*liveClose[^>]*>Close<\/button>/, '')}</div></section>`;

function liveHTML(ev) {
  const all = metrics(ev);
  const days = [...new Set(all.orders.map((o) => o.at.slice(0, 10)))].sort();
  const day = days.includes(today()) ? today() : days[days.length - 1] || A.EVENTS[ev].start;
  const o = all.orders.filter((x) => x.at.startsWith(day));
  const rev = o.reduce((a, x) => a + A.netSales(x), 0);
  const cans = o.reduce((a, x) => a + x.lines.filter((l) => l.product === 'ws-rtd-can').reduce((b, l) => b + l.qty, 0), 0);
  const boxes = o.reduce((a, x) => a + x.lines.filter((l) => l.product === 'ws-sticks-20').reduce((b, l) => b + l.qty, 0), 0);
  const smp = S.movements.filter((m) => m.event === ev && m.kind === 'sample' && m.at.startsWith(day)).reduce((a, m) => a - m.qty, 0);
  const dailyTarget = Math.round((A.REVENUE_PLAN.directCents * (A.EVENTS[ev].revenueTargetCents / A.CAMPAIGN_TARGETS.commercialRevenueCents)) / 4);
  const ready = S.readiness.filter((r) => r.event === ev);
  const sched = S.schedule.filter((s) => s.when >= day && s.when.length > 7).slice(0, 4);
  const safe = A.publicSafe({ revenueToday: rev, drinksSold: cans, boxesSold: boxes, samples: smp });
  return `<div class="row sp"><div><div class="row" style="gap:8px"><span class="pulse"></span><b>${esc(A.EVENTS[ev].identity)}</b></div><div class="note">${esc(A.EVENTS[ev].city)} · ${day} ${S.synthetic ? '· SYNTHETIC DATA' : ''}</div></div><button class="btn ghost" style="color:#fff;border-color:#fff" data-a="liveClose">Close</button></div>
  <div class="grid g2" style="margin-top:20px;align-items:end"><div><div class="note">Today’s product revenue</div><div class="big">${$(safe.revenueToday)}</div><div class="bar" style="height:12px;margin-top:14px"><i style="width:${Math.min(100, (rev / dailyTarget) * 100)}%;background:var(--red)"></i></div><div class="note" style="margin-top:6px">${P(rev / dailyTarget)} of daily target ${$(dailyTarget)}</div></div>
  <div class="grid g2">${kpi('Drinks sold', N(safe.drinksSold), '', '')}${kpi('20-stick boxes sold', N(safe.boxesSold), '', '')}${kpi('Samples today', N(safe.samples), '', '')}${kpi('Customers acquired', N(all.newCustomers), 'event to date', '')}</div></div>
  <div class="grid g4" style="margin-top:16px">${kpi('Cans left (retail)', N(all.retail.cans.onHand), '', '')}${kpi('Boxes left (retail)', N(all.retail.boxes.onHand), '', '')}${kpi('AFORCE OS registrations', N(all.osRegs), '', '')}${kpi('Sponsorship progress', P(all.sp.contracted / A.CAMPAIGN_TARGETS.sponsorshipCents), 'contracted vs campaign target', '')}</div>
  <div class="grid g3" style="margin-top:16px"><div class="card"><h3>Staffing & readiness</h3><div class="big" style="font-size:44px">${ready.filter((r) => r.done).length}/${ready.length}</div><div class="note">checklist items complete</div></div>
  <div class="card"><h3>Up next</h3>${sched.map((s) => `<div style="padding:6px 0;border-bottom:1px solid #262626"><span class="mono note">${esc(s.when)}</span><br>${esc(s.what)}</div>`).join('') || '<div class="note">No programming scheduled.</div>'}</div>
  <div class="card"><h3>Alerts</h3>${all.alerts.map((a) => `<div style="color:#ff8a7a;padding:4px 0">${PN[a.product]} ${a.pool}: ${N(a.onHand)} left</div>`).join('') || '<div class="note">All clear.</div>'}</div></div>
  <p class="note" style="margin-top:24px">PAUSE · HYDRATE · <span style="color:var(--red)">LOCK IN</span> · PERFORM — PERFORMANCE IS NON-NEGOTIABLE™</p>`;
}

P_.adam = () => {
  const m = metrics('all');
  const W = { prospect: 0.05, contacted: 0.1, proposal_sent: 0.25, negotiating: 0.5, agreed: 0.9, lost: 0 };
  const weighted = S.sponsors.filter((s) => s.contract !== 'signed').reduce((a, s) => a + s.proposedCents * (W[s.negotiation] || 0), 0);
  const forecast = m.commercialActual + m.commitments + weighted;
  const weeks = {};
  for (const o of S.orders) { const d = new Date(o.at.slice(0, 10)); const wk = new Date(d - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); weeks[wk] = (weeks[wk] || 0) + A.netSales(o); }
  const cats = [['Corporate sponsorships', m.sp.collected, m.sp.contracted - m.sp.collected, A.REVENUE_PLAN.sponsorshipCents], ['Direct product sales', m.product, 0, A.REVENUE_PLAN.directCents], ['Wholesale & corporate orders', m.wh.recognized, m.wh.booked - m.wh.recognized, A.REVENUE_PLAN.wholesaleCents]];
  return `<section class="band">${head('Activation revenue lead · Adam', `Forecast <strong>${$k(forecast)}</strong> against the $200K plan`, 'Forecast = actual + committed + stage-weighted sponsorship pipeline (prospect 5%, contacted 10%, proposal 25%, negotiating 50%, agreed 90%). Weights are editable assumptions, not commitments.')}
  <div class="grid g4">${kpi('Actual commercial revenue', $(m.commercialActual), '', 'act', { v: m.commercialActual / 20_000_000 }, 'r')}${kpi('Committed', $(m.commitments), '', 'com')}${kpi('Weighted pipeline', $(Math.round(weighted)), '', 'proj')}${kpi('Gap to $200K', $(Math.max(0, 20_000_000 - forecast)), 'after forecast', 'proj')}</div></section>
  <section class="band"><h2>Revenue plan by category</h2><div class="scroll"><table class="stack"><thead><tr><th>Category</th><th class="n">Actual</th><th class="n">Committed</th><th class="n">Plan</th><th>Progress</th></tr></thead><tbody>${cats.map(([c, a, k, p]) => `<tr><td>${c}</td><td class="n">${$(a)}</td><td class="n">${$(k)}</td><td class="n">${$(p)}</td><td style="min-width:160px"><div class="bar"><u style="left:${Math.min(100, (a / p) * 100)}%;width:${Math.min(100, (k / p) * 100)}%"></u><i class="r" style="width:${Math.min(100, (a / p) * 100)}%"></i></div></td></tr>`).join('')}</tbody></table></div></section>
  <section class="band"><div class="grid g2"><div><h2>Weekly revenue report</h2><table><thead><tr><th>Week of</th><th class="n">Product sales</th></tr></thead><tbody>${Object.entries(weeks).sort().map(([w, v]) => `<tr><td class="mono">${w}</td><td class="n">${$(v)}</td></tr>`).join('') || '<tr><td colspan="2" class="note">No sales recorded yet.</td></tr>'}</tbody></table></div>
  <div><h2>ROI accountability</h2><table><tbody><tr><td>Campaign spend (actual)</td><td class="n">${$(m.spend)}</td></tr><tr><td>Commercial revenue (actual)</td><td class="n">${$(m.commercialActual)}</td></tr><tr><td>Revenue ÷ spend</td><td class="n">${m.spend ? (m.commercialActual / m.spend).toFixed(2) + '×' : '—'}</td></tr><tr><td>Customer acquisition cost</td><td class="n">${m.cac ? $(m.cac) : '—'}</td></tr><tr><td>Wholesale accounts</td><td class="n">${S.wholesale.length}</td></tr></tbody></table>
  <div class="row" style="margin-top:12px">${can('sponsors.edit') ? '<button class="btn sm" data-a="addWholesale">Add wholesale order</button>' : ''}<button class="btn sm ghost" data-go="sponsors">Sponsorship CRM</button></div></div></div></section>
  <section class="band"><h2>Wholesale & corporate orders</h2><p class="note">Approved products only. Revenue is recognized on fulfilment; booked, fulfilled and collected are tracked separately.</p><div class="scroll"><table class="stack"><thead><tr><th>Account</th><th>Lines</th><th class="n">Value</th><th>Status</th><th class="n">Collected</th><th></th></tr></thead><tbody>${S.wholesale.map((w) => `<tr><td>${esc(w.account)}</td><td>${w.lines.map((l) => `${N(l.qty)} × ${PN[l.product]} @ ${$(l.unitCents)}`).join('<br>')}</td><td class="n">${$(w.lines.reduce((a, l) => a + l.qty * l.unitCents, 0))}</td><td>${stTag(w.status)}</td><td class="n">${$(w.collectedCents)}</td><td>${can('sponsors.edit') && w.status !== 'collected' && w.status !== 'cancelled' ? `<button class="btn sm ghost" data-a="advWholesale" data-id="${w.id}">Advance</button>` : ''}</td></tr>`).join('')}</tbody></table></div></section>`;
};

P_.team = () => {
  const rows = TEAM.map((t) => {
    const inv = S.investors.filter((r) => r.owner === t.id);
    const cap = A.capitalSummary(inv, 0);
    const alloc = S.ownerAlloc.find((a) => a.owner === t.id || (t.id === 'julius' && a.owner === 'brandon'));
    const sp = S.sponsors.filter((s) => s.owner === t.id);
    const mt = S.meetings.filter((m) => m.owner === t.id);
    const tasks = S.schedule.filter((s) => s.owner === t.id);
    return `<div class="card"><div class="row sp"><div><h3 style="margin:0">${esc(t.name)}</h3><div class="note">${esc(t.title)}</div></div><span class="tag t-mute">${t.role.replace('_', ' ')}</span></div>
    <ul style="margin:10px 0;padding-left:18px;font-size:13.5px">${t.duties.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
    <table><tbody>${can('investors.view') && alloc ? `<tr><td>Capital received vs allocation${alloc.label.includes('and') ? ' (shared)' : ''}</td><td class="n">${$k(cap.received)} / ${$k(alloc.cents)}</td></tr>` : ''}<tr><td>Sponsors owned</td><td class="n">${sp.length} · ${$k(sp.reduce((a, s) => a + s.proposedCents, 0))}</td></tr><tr><td>Meetings logged</td><td class="n">${mt.length}</td></tr><tr><td>Schedule items owned</td><td class="n">${tasks.length}</td></tr></tbody></table></div>`;
  });
  return `<section class="band">${head('Team & advisors', 'Who owns <strong>what</strong>', 'Advisor accountability is measured on what each person owns: introductions, sponsors, meetings and schedule items.')}<div class="grid g3">${rows.join('')}</div></section>
  <section class="band"><h2>Potential external collaborators</h2><p class="note">Not confirmed participants. Nobody moves to “confirmed” without a documented agreement.</p><table class="stack"><thead><tr><th>Name</th><th>Type</th><th>Status</th></tr></thead><tbody>${EXTERNAL.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.kind)}</td><td><span class="tag t-warn">${esc(x.status)}</span></td></tr>`).join('')}</tbody></table></section>`;
};

P_.events = () => ['sb-la', 'nba-phx'].map((e) => {
  const t = A.EVENTS[e], m = metrics(e);
  const prog = e === 'sb-la' ? ['Private investor preview', 'Athlete performance conversations', 'Ladies Playbook collaboration — subject to agreement', 'Sports & wellness creator interviews', 'Founder presentations', 'Game-day hydration experience'] : ['The Lock In Challenge', 'Basketball creator interviews', 'Athlete performance conversations', 'Women in sports discussions', 'Consumer hydration experiences'];
  return `<section class="band">${head(`${t.name} · ${t.city} · Feb ${t.start.slice(8)}–${t.end.slice(8)}, 2027 (proposed)`, `<strong>${t.identity.replace('AFORCE — ', '')}</strong>`, `Commercial revenue target ${$(t.revenueTargetCents)} · actual ${$(m.commercialActual)}.`)}
  <div class="warnbox" style="margin-bottom:14px">No official ${t.league} affiliation, sponsorship or endorsement is implied. Do not use league marks, team marks, “official” language or game footage without written authorization.</div>
  <div class="grid g2"><div class="card"><h3>Activation experiences</h3>${S.experiences[e].map((x, i) => `<label class="row" style="padding:8px 0;border-bottom:1px solid var(--line);gap:10px"><input type="checkbox" data-a="expToggle" data-ev="${e}" data-i="${i}" ${x.ready ? 'checked' : ''} ${can('schedule.edit') ? '' : 'disabled'} style="width:20px;height:20px;min-height:0"> ${esc(x.name)} ${x.ready ? '<span class="tag t-ok">ready</span>' : '<span class="tag t-mute">not ready</span>'}</label>`).join('')}</div>
  <div class="card"><h3>Potential programming</h3><ul style="padding-left:18px">${prog.map((p) => `<li>${esc(p)}</li>`).join('')}</ul><p class="note">All programming is proposed until talent and partner agreements are signed.</p><button class="btn sm ghost" data-go="schedule">Open schedule</button></div></div></section>`;
}).join('');

P_.schedule = () => `<section class="band">${head('Event production schedule', 'December 2026 → <strong>May 2027</strong>', 'Click an item to edit its owner, date or status.')}
  ${can('schedule.edit') ? '<button class="btn sm" data-a="addSched">Add item</button>' : ''}
  <div class="timeline" style="margin-top:12px">${[...S.schedule].sort((a, b) => a.when.localeCompare(b.when)).map((s) => `<div class="tl ${can('schedule.edit') ? 'click' : ''}" ${can('schedule.edit') ? `data-a="editSched" data-id="${s.id}" role="button" tabindex="0"` : ''}><div class="when">${esc(s.when)}</div><div class="row sp"><span>${esc(s.what)} <span class="note">· ${esc(tName(s.owner))}</span></span>${stTag(s.status)}</div></div>`).join('')}</div></section>`;

P_.logistics = () => `<section class="band">${head('Logistics', 'Product moves <strong>LA → Phoenix</strong>', 'One reusable pavilion set travels between events. Ship origins: sticks from New Jersey, drinks from Wichita.')}
  <div class="scroll"><table class="stack"><thead><tr><th>Shipment</th><th>From → To</th><th>ETA</th><th>Owner</th><th>Status</th><th></th></tr></thead><tbody>${S.shipments.map((s) => `<tr><td>${esc(s.what)}</td><td>${esc(s.from)} → ${esc(s.to)}</td><td class="mono">${esc(s.eta)}</td><td>${esc(tName(s.owner))}</td><td>${stTag(s.status)}</td><td>${can('inventory.edit') && s.status !== 'delivered' ? `<button class="btn sm ghost" data-a="shipAdv" data-id="${s.id}">Advance</button>` : ''}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="band"><h2>Staffing & operational readiness</h2><div class="grid g2">${['sb-la', 'nba-phx'].map((e) => `<div class="card"><h3>${EVN[e]}</h3>${S.readiness.filter((r) => r.event === e).map((r) => `<label class="row" style="gap:10px;padding:7px 0;border-bottom:1px solid var(--line)"><input type="checkbox" data-a="readyToggle" data-id="${r.id}" ${r.done ? 'checked' : ''} ${can('schedule.edit') ? '' : 'disabled'} style="width:20px;height:20px;min-height:0">${esc(r.text)}</label>`).join('')}</div>`).join('')}</div></section>
  <section class="band"><h2>Operational issues log</h2>${can('schedule.edit') ? '<button class="btn sm" data-a="addIssue">Log issue</button>' : ''}<table class="stack" style="margin-top:10px"><thead><tr><th>Date</th><th>Event</th><th>Issue</th><th>Owner</th><th>Status</th></tr></thead><tbody>${S.issues.map((i) => `<tr><td class="mono">${esc(i.date)}</td><td>${EVN[i.event]}</td><td>${esc(i.text)}</td><td>${esc(tName(i.owner))}</td><td>${i.resolved ? stTag('done') : `<button class="btn sm ghost" data-a="resolveIssue" data-id="${i.id}">Mark resolved</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="note">No issues logged.</td></tr>'}</tbody></table></section>`;

P_.design = () => {
  const zones = [
    ['Pavilion exterior', '20×20 ft modular box, AFORCE Black skin, 1.2 m Signal Red light line at eye height, THE LOCK IN HOUSE (LA) / PERFORMANCE IS UNIVERSAL (PHX) fascia on swappable panels. Same frame both cities.'],
    ['Hydration Bar', '16 ft bar, black stone-look laminate, red under-glow. Two refrigerated reach-ins behind, chilled Watermelon Surge cans pyramid at center, sticks poured into cold water at the counter.'],
    ['Product display', 'Backlit can wall (Watermelon Surge only) beside a stacked wall of sealed 20-count stick boxes — official packaging as shipped, never mocked up.'],
    ['Point-of-sale station', 'Two tablets on swivel mounts with the two-button POS, contactless reader, and printed price card: Drink $4.99 · 20 Sticks $54.99 (pending founder approval).'],
    ['AFORCE OS demo station', 'Two 55" portrait screens running approved beta flows on demo accounts only — no real customer data on screen. QR to beta registration.'],
    ['Investor meeting area', 'Enclosed lounge corner, acoustic curtain, four seats, no public screens; access by invitation.'],
    ['Creator content studio', '8×8 ft cyc corner with key + rim light, red LED ring, can and box hero plinth, release-form station at entry.'],
    ['Photography backdrop', 'Matte black step-and-repeat with N–И monogram and PERFORMANCE IS NON-NEGOTIABLE™. No league or team marks.'],
    ['Digital signage', 'Ritual loop: PAUSE · HYDRATE · LOCK IN · PERFORM; One Breath film; live sample counter (public-safe).'],
    ['Staff apparel (uniform only)', 'Black tee and overshirt, small red N–И on chest, LOCK IN on back. Operational uniform — not merchandise, not for sale.'],
    ['QR code signage', 'Event-specific QR cards on bar, POS, OS station and backdrop; each carries its own attribution code. Copy: “Scan for your Watermelon Surge.” Samples never require sign-up.'],
  ];
  return `<section class="band">${head('Creative pavilion concepts', 'One modular <strong>Performance Pavilion</strong>, two cities', 'Built on the existing touring set model (artifacts/aforce-activation-set, SketchUp) and the locked brand system. Concept direction for quoting — not construction documents.')}
  <div class="card dark" style="padding:0;overflow:hidden"><svg viewBox="0 0 1000 420" role="img" aria-label="Pavilion front elevation concept" style="display:block;width:100%;height:auto">
    <defs><linearGradient id="fl" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1b1b1b"/><stop offset="1" stop-color="#050505"/></linearGradient><radialGradient id="can" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff7a66"/><stop offset=".55" stop-color="#C1281B"/><stop offset="1" stop-color="#4a0a04"/></radialGradient><linearGradient id="glow" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#C1281B" stop-opacity=".7"/><stop offset="1" stop-color="#C1281B" stop-opacity="0"/></linearGradient></defs>
    <rect width="1000" height="420" fill="#0b0b0b"/><rect y="340" width="1000" height="80" fill="url(#fl)"/>
    <rect x="140" y="70" width="720" height="270" fill="#141414" stroke="#2a2a2a"/>
    <rect x="140" y="70" width="720" height="54" fill="#0D0D0D"/><text x="500" y="105" fill="#F2F0EB" font-family="Inter" font-weight="300" font-size="26" text-anchor="middle" letter-spacing="6">THE LOCK IN HOUSE</text>
    <rect x="140" y="124" width="720" height="4" fill="#C1281B"/>
    <g>${Array.from({ length: 6 }, (_, r) => Array.from({ length: 9 }, (_, c) => `<rect x="${170 + c * 22}" y="${154 + r * 26}" width="16" height="22" rx="3" fill="url(#can)"/>`).join('')).join('')}</g>
    <text x="268" y="142" fill="#9a968e" font-family="Inter" font-size="12" text-anchor="middle">CAN WALL · WATERMELON SURGE</text>
    <rect x="400" y="150" width="200" height="120" rx="6" fill="#050505" stroke="#333"/><text x="500" y="200" fill="#F2F0EB" font-family="Inter" font-size="15" text-anchor="middle" font-weight="300">PAUSE · HYDRATE ·</text><text x="500" y="222" fill="#C1281B" font-family="Inter" font-size="15" text-anchor="middle" font-weight="700">LOCK IN</text><text x="500" y="244" fill="#F2F0EB" font-family="Inter" font-size="15" text-anchor="middle" font-weight="300">· PERFORM</text>
    <g>${Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => `<rect x="${640 + c * 40}" y="${150 + r * 30}" width="34" height="24" fill="#1d1d1d" stroke="#C1281B" stroke-width="1"/>`).join('')).join('')}</g>
    <text x="737" y="142" fill="#9a968e" font-family="Inter" font-size="12" text-anchor="middle">20-COUNT STICK BOX WALL</text>
    <rect x="380" y="286" width="240" height="54" fill="#1a1a1a"/><rect x="380" y="336" width="240" height="22" fill="url(#glow)"/><text x="500" y="318" fill="#F2F0EB" font-family="Inter" font-size="13" text-anchor="middle" letter-spacing="3">HYDRATION BAR</text>
    <text x="500" y="395" fill="#6e6a63" font-family="Inter" font-size="12" text-anchor="middle">Front elevation · concept · not to scale</text></svg></div>
  <div class="grid g3" style="margin-top:16px">${zones.map(([t, d]) => `<div class="card"><h3>${t}</h3><p style="margin:0;font-size:14px">${d}</p></div>`).join('')}</div></section>`;
};

P_.fund = () => {
  if (!can('investors.view')) return denied('fundraising');
  const c = A.capitalSummary(S.investors, S.targets.capitalRaisedCents);
  const byStage = A.FUNDRAISING_STAGES.map((st) => [st, S.investors.filter((r) => r.stage === st)]);
  return `<section class="band">${head('Fundraising · restricted', `<strong>${$k(c.received)}</strong> received of the ${$k(S.targets.capitalRaisedCents)} activation raise`, 'Investment proceeds are capital — never operating revenue. Verbal commitments are never recorded as cash. Founders control terms, negotiation and closing; this system does not solicit, automate outreach or compute transaction-based compensation.')}
  <div class="grid g4">${kpi('Funds received', $(c.received), '', 'act', { v: c.received / c.targetCents, u: c.outstanding / c.targetCents }, 'b')}${kpi('Documents executed', $(c.signed), `Outstanding balance ${$(c.outstanding)}`, 'com')}${kpi('Verbal commitments', $(c.verbal), 'Not cash — needs documents', 'proj')}${kpi('Qualified investor meetings', N(c.qualifiedMeetings), `Target ${S.targets.investorMeetings}`, 'act', { v: c.qualifiedMeetings / S.targets.investorMeetings })}</div></section>
  <section class="band"><h2>Planning allocations by relationship owner</h2><p class="note">Internal planning allocations pending individual agreement — not commitments.</p><div class="scroll"><table class="stack"><thead><tr><th>Owner</th><th class="n">Allocation ${TAG.tgt}</th><th class="n">Received</th><th class="n">Signed</th><th class="n">Pipeline</th><th>Progress</th></tr></thead><tbody>${S.ownerAlloc.map((a) => { const own = a.owner === 'brandon' ? ['brandon', 'julius'] : [a.owner]; const r = A.capitalSummary(S.investors.filter((x) => own.includes(x.owner)), a.cents); return `<tr><td>${esc(a.label)}</td><td class="n">${$(a.cents)}</td><td class="n">${$(r.received)}</td><td class="n">${$(r.signed)}</td><td class="n">${$(r.proposed)}</td><td style="min-width:140px"><div class="bar"><u style="left:${Math.min(100, (r.received / a.cents) * 100)}%;width:${Math.min(100, (r.outstanding / a.cents) * 100)}%"></u><i class="b" style="width:${Math.min(100, (r.received / a.cents) * 100)}%"></i></div></td></tr>`; }).join('')}<tr><td><b>Total</b></td><td class="n"><b>${$(S.ownerAlloc.reduce((a, x) => a + x.cents, 0))}</b></td><td class="n"><b>${$(c.received)}</b></td><td class="n"><b>${$(c.signed)}</b></td><td class="n"><b>${$(c.proposed)}</b></td><td></td></tr></tbody></table></div></section>
  <section class="band"><div class="row sp"><h2>Pipeline</h2>${can('investors.edit') ? '<button class="btn sm" data-a="editInv">Add prospective investor</button>' : ''}</div>
  <div class="row" style="gap:6px;margin-bottom:14px">${byStage.map(([s, r]) => `<span class="tag ${s === 'funds_received' ? 't-ok' : s === 'declined' ? 't-bad' : 't-mute'}">${s.replace(/_/g, ' ')} · ${r.length}</span>`).join('')}</div>
  <div class="scroll"><table class="stack"><thead><tr><th>Investor</th><th>Owner</th><th>Stage</th><th class="n">Proposed</th><th class="n">Signed</th><th class="n">Received</th><th>Docs</th><th>Next action</th><th>Follow-up</th></tr></thead><tbody>${S.investors.filter((r) => mOk(r.owner)).map((r) => `<tr class="${can('investors.edit') ? 'click' : ''}" ${can('investors.edit') ? `data-a="editInv" data-id="${r.id}" tabindex="0"` : ''}><td>${esc(r.investor)}</td><td>${esc(tName(r.owner))}</td><td>${stTag(r.stage)}</td><td class="n">${$(r.proposedCents)}</td><td class="n">${$(r.signedCents)}</td><td class="n">${$(r.receivedCents)}</td><td>${stTag(r.docs)}</td><td>${esc(r.nextAction)}</td><td class="mono">${esc(r.followUp || '—')}</td></tr>`).join('')}</tbody></table></div></section>`;
};

P_.meetings = () => {
  const vis = S.meetings.filter((m) => evOk(m.event) && (m.kind === 'partner' || can('investors.view')));
  return `<section class="band">${head('Investor & partnership meetings', `<strong>${vis.filter((m) => m.qualified && m.kind === 'investor').length}</strong> qualified investor · <strong>${vis.filter((m) => m.qualified && m.kind === 'partner').length}</strong> partnership`, `Targets: ${S.targets.investorMeetings} investor and ${S.targets.partnershipMeetings} partnership meetings. Investor meetings are visible only to authorized roles.`)}
  ${can('sponsors.edit') || can('investors.edit') ? '<button class="btn sm" data-a="addMeeting">Log meeting</button>' : ''}
  <div class="scroll" style="margin-top:12px"><table class="stack"><thead><tr><th>Date</th><th>Type</th><th>With</th><th>Owner</th><th>Event</th><th>Qualified</th><th>Outcome</th></tr></thead><tbody>${vis.map((m) => `<tr><td class="mono">${esc(m.date)}</td><td>${m.kind === 'investor' ? 'Investor' : 'Partnership'}</td><td>${esc(m.with)}</td><td>${esc(tName(m.owner))}</td><td>${EVN[m.event]}</td><td>${m.qualified ? stTag('done') : stTag('no')}</td><td>${esc(m.outcome)}</td></tr>`).join('') || '<tr><td colspan="7" class="note">No meetings logged.</td></tr>'}</tbody></table></div></section>`;
};

P_.sponsors = () => {
  const s = A.sponsorSummary(S.sponsors);
  return `<section class="band">${head('Sponsorship CRM', `<strong>${$k(s.contracted)}</strong> contracted of the $100K target`, 'Packages may only include rights AFORCE is contractually authorized to provide. No league, team or venue rights unless AFORCE holds them in writing.')}
  <div class="grid g4">${A.SPONSOR_PACKAGES.map((p) => { const filled = S.sponsors.filter((x) => x.pkg === p.id && x.contract === 'signed').length; return kpi(p.name, $(p.priceCents), `${filled} of ${p.targetCount} signed`, 'tgt', { v: filled / p.targetCount }, 'r'); }).join('')}</div>
  <div class="grid g4" style="margin-top:14px">${kpi('Pipeline', $(s.pipeline), '', 'proj')}${kpi('Contracted', $(s.contracted), '', 'com')}${kpi('Invoiced', $(s.invoiced), '', 'com')}${kpi('Collected', $(s.collected), '', 'act')}</div></section>
  <section class="band"><div class="row sp"><h2>Sponsors</h2>${can('sponsors.edit') ? '<button class="btn sm" data-a="editSp">Add sponsor</button>' : ''}</div>
  <div class="scroll"><table class="stack"><thead><tr><th>Company</th><th>Package</th><th>Owner</th><th class="n">Value</th><th>Negotiation</th><th>Contract</th><th>Invoice</th><th class="n">Collected</th><th>Events</th><th></th></tr></thead><tbody>${S.sponsors.filter((x) => evOk(x.events) && mOk(x.owner)).map((x) => `<tr><td><b>${esc(x.company)}</b><br><span class="note">${esc(x.industry)} · ${esc(x.contact)}</span></td><td>${esc(A.SPONSOR_PACKAGES.find((p) => p.id === x.pkg).name)}</td><td>${esc(tName(x.owner))}</td><td class="n">${$(x.proposedCents)}</td><td>${stTag(x.negotiation)}</td><td>${stTag(x.contract)}</td><td>${stTag(x.invoice)}</td><td class="n">${$(x.collectedCents)}</td><td>${x.events.map((e) => EVN[e]).join('<br>')}</td><td class="row" style="gap:6px">${can('sponsors.edit') ? `<button class="btn sm ghost" data-a="editSp" data-id="${x.id}">Edit</button>` : ''}<button class="btn sm ghost" data-a="proposal" data-id="${x.id}">Proposal</button></td></tr>`).join('')}</tbody></table></div></section>`;
};

P_.model = () => {
  const M = (S.model ??= { canUnits: 5000, boxUnits: 850, disc: 300, ret: 100, proc: 290, procFix: 10, upt: 1.6, staff: 2_400_000, fulfil: 600_000 });
  const inp = { products: { 'ws-rtd-can': { priceCents: S.catalog['ws-rtd-can'].priceCents, retailUnits: M.canUnits, landedCostCents: S.landed['ws-rtd-can'] }, 'ws-sticks-20': { priceCents: S.catalog['ws-sticks-20'].priceCents, retailUnits: M.boxUnits, landedCostCents: S.landed['ws-sticks-20'] } }, sampling: { cans: 10000, canCostCents: S.sampleCost.can, sticks: 10000, stickCostCents: S.sampleCost.stick }, discountBps: M.disc, returnsBps: M.ret, processingBps: M.proc, processingFixedCents: M.procFix, avgUnitsPerTxn: M.upt, staffingCents: M.staff, fulfillmentCents: M.fulfil };
  const res = A.runAll(inp);
  const ed = can('pricing.edit');
  const f = (k, l, v, step = 1, unit = '') => `<label>${l}<input type="number" step="${step}" data-m="${k}" value="${v}" ${ed ? '' : 'disabled'}><span>${unit}</span></label>`;
  const rows = [['Gross sales', 'grossSales'], ['Discounts', 'discounts'], ['Returns', 'returns'], ['Net revenue', 'netRevenue'], ['COGS (landed)', 'cogs'], ['Gross profit', 'grossProfit'], ['Payment processing', 'processing'], ['Sampling product cost', 'samplingCost'], ['Staffing', 'staffing'], ['Fulfillment', 'fulfillment'], ['Contribution', 'contribution']];
  return `<section class="band">${head('Activation financial model', 'Direct sales: <strong>three scenarios</strong>', 'Brief reference: 100% sell-through of the retail allocation = $71,691.50 (LA $42,465 + PHX $29,226.50), before tax, discounts, returns and fees. Sampling cost uses the full 20,000-unit plan.')}
  <div class="card"><div class="form" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
    ${f('price_can', 'Drink price ($)', (S.catalog['ws-rtd-can'].priceCents / 100).toFixed(2), 0.01, 'founder approval')}${f('price_box', '20-stick box price ($)', (S.catalog['ws-sticks-20'].priceCents / 100).toFixed(2), 0.01, 'founder approval')}
    ${f('canUnits', 'Retail cans allocated', M.canUnits)}${f('boxUnits', 'Retail boxes allocated', M.boxUnits)}
    ${f('landed_can', 'Landed cost / can ($)', (S.landed['ws-rtd-can'] / 100).toFixed(2), 0.01, 'assumption — Fred to confirm')}${f('landed_box', 'Landed cost / box ($)', (S.landed['ws-sticks-20'] / 100).toFixed(2), 0.01, 'assumption — Fred to confirm')}
    ${f('disc', 'Avg discount (bps)', M.disc, 10, '300 = 3%')}${f('ret', 'Returns (bps)', M.ret, 10)}${f('proc', 'Processing (bps)', M.proc, 1, '290 = 2.9%')}${f('procFix', 'Processing per txn (¢)', M.procFix)}
    ${f('upt', 'Units per transaction', M.upt, 0.1)}${f('staff', 'Staffing ($)', M.staff / 100, 100)}${f('fulfil', 'Fulfillment ($)', M.fulfil / 100, 100)}
  </div>${ed ? '' : '<p class="note">Read-only for your role.</p>'}</div></section>
  <section class="band"><div class="scroll"><table><thead><tr><th>${TAG.proj}</th>${res.map((r) => `<th class="n">${r.name}<br><span class="note">${r.sellThroughBps / 100}% sell-through</span></th>`).join('')}</tr></thead><tbody>
  <tr><td>Drinks sold</td>${res.map((r) => `<td class="n">${N(r.units['ws-rtd-can'])}</td>`).join('')}</tr><tr><td>20-stick boxes sold</td>${res.map((r) => `<td class="n">${N(r.units['ws-sticks-20'])}</td>`).join('')}</tr>
  ${rows.map(([l, k]) => `<tr><td>${['netRevenue', 'grossProfit', 'contribution'].includes(k) ? `<b>${l}</b>` : l}</td>${res.map((r) => `<td class="n" style="${r[k] < 0 ? 'color:var(--red)' : ''}">${['discounts', 'returns', 'cogs', 'processing', 'samplingCost', 'staffing', 'fulfillment'].includes(k) ? '−' : ''}${$(r[k])}</td>`).join('')}</tr>`).join('')}
  <tr><td>Gross margin</td>${res.map((r) => `<td class="n">${P(r.grossMargin)}</td>`).join('')}</tr><tr><td>Contribution margin</td>${res.map((r) => `<td class="n">${P(r.contributionMargin)}</td>`).join('')}</tr></tbody></table></div>
  <p class="note">Sales tax is pass-through and excluded. Event production, venue and creative costs sit in the Budget, not in contribution.</p></section>`;
};

P_.budget = () => {
  if (!can('budget.view')) return denied('the budget');
  const b = A.budgetSummary(S.expenses);
  const tot = b.reduce((a, x) => ({ c: a.c + x.cents, k: a.k + x.committed, ac: a.ac + x.actual, o: a.o + x.invoicedOutstanding, d: a.d + x.paid }), { c: 0, k: 0, ac: 0, o: 0, d: 0 });
  const NEXT = { quoted: 'pending_approval', pending_approval: 'approved', approved: 'committed', committed: 'deposit_paid', deposit_paid: 'invoiced', invoiced: 'paid' };
  return `<section class="band">${head('Campaign budget', `<strong>${$k(tot.ac)}</strong> spent · ${$k(tot.k)} committed of ${$k(A.BUDGET_CAP_CENTS)}`, 'Every expense needs an approver before money is committed, and a requester can’t approve their own. Nothing here pays a vendor: payments are made outside the system and recorded after the fact.')}
  <div class="scroll"><table class="stack"><thead><tr><th>Envelope</th><th class="n">Approved budget</th><th class="n">Committed</th><th class="n">Paid / deposits</th><th class="n">Outstanding invoices</th><th class="n">Actual</th><th class="n">Remaining</th><th class="n">Variance</th></tr></thead><tbody>${b.map((x) => `<tr><td>${x.label}</td><td class="n">${$(x.cents)}</td><td class="n">${$(x.committed)}</td><td class="n">${$(x.paid)}</td><td class="n">${$(x.invoicedOutstanding)}</td><td class="n">${$(x.actual)}</td><td class="n">${$(x.remaining)}</td><td class="n" style="${x.variance < 0 ? 'color:var(--red)' : ''}">${$(x.variance)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="n"><b>${$(tot.c)}</b></td><td class="n"><b>${$(tot.k)}</b></td><td class="n"><b>${$(tot.d)}</b></td><td class="n"><b>${$(tot.o)}</b></td><td class="n"><b>${$(tot.ac)}</b></td><td class="n"><b>${$(tot.c - Math.max(tot.k, tot.ac))}</b></td><td></td></tr></tbody></table></div></section>
  <section class="band"><div class="row sp"><h2>Expenses & approvals</h2>${can('budget.request') ? '<button class="btn sm" data-a="addExp">Request expense</button>' : ''}</div>
  <div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Envelope</th><th>Category</th><th>Vendor</th><th class="n">Quote</th><th>Status</th><th>Requested / approved</th><th></th></tr></thead><tbody>${S.expenses.map((e) => { const nx = NEXT[e.status]; const needAp = nx === 'approved'; const ok = nx && (needAp ? can('budget.approve') && UI.viewer !== e.requestedBy : can('budget.request') || can('budget.approve')); return `<tr><td class="mono">${esc(e.date)}</td><td>${A.BUDGET_ENVELOPES.find((x) => x.id === e.envelope).label}</td><td>${esc(e.category)}</td><td>${esc(e.vendor)}</td><td class="n">${$(e.quoteCents)}</td><td>${stTag(e.status)}</td><td>${esc(tName(e.requestedBy))}${e.approvedBy ? ` / ${esc(tName(e.approvedBy))}` : ''}</td><td class="row" style="gap:6px">${nx ? `<button class="btn sm ${needAp ? 'red' : 'ghost'}" data-a="advExp" data-id="${e.id}" data-to="${nx}" ${ok ? '' : 'disabled title="Not permitted for your role"'}>${needAp ? 'Approve' : '→ ' + nx.replace('_', ' ')}</button>` : ''}${e.status === 'pending_approval' && can('budget.approve') ? `<button class="btn sm ghost" data-a="advExp" data-id="${e.id}" data-to="rejected">Reject</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div></section>`;
};

P_.pos = () => {
  const ev = UI.posEvent, tax = S.tax[ev];
  let disc = null, discErr = '';
  try { disc = A.validateDiscount(UI.disc, S.discounts); } catch (e) { discErr = e.message; }
  const t = A.cartTotals(UI.cart, S.catalog, tax.bps, disc);
  const recent = S.orders.filter((o) => o.event === ev).slice(-6).reverse();
  return `<section class="band"><div class="row sp"><div>${head('Event point of sale', `<strong>${EVN[ev]}</strong>`)}</div>
    <div class="row"><div class="seg" role="group" aria-label="POS event">${['sb-la', 'nba-phx'].map((e) => `<button data-a="posEv" data-ev="${e}" aria-pressed="${ev === e}">${EVN[e]}</button>`).join('')}</div>
    <label class="row" style="gap:6px;font-size:13px"><input type="checkbox" data-a="offline" ${S.flags.offline ? 'checked' : ''} style="width:18px;height:18px;min-height:0"> Simulate offline</label></div></div>
    ${S.queue.length ? `<div class="warnbox" style="margin-bottom:12px">${S.queue.length} order(s) queued offline. <button class="btn sm" data-a="sync">Sync now</button> Replays are idempotent: an order already recorded is not charged twice.</div>` : ''}
  <div class="pos"><div><div class="grid g2">${A.PRODUCT_IDS.map((id) => { const p = S.catalog[id]; const left = A.balance(S.movements, id, ev, 'retail').onHand; return `<button class="pbtn" data-a="addCart" data-p="${id}" aria-label="Add ${p.posLabel}"><small>${id === 'ws-rtd-can' ? 'Single 11 oz can · chilled' : 'Sealed 20-count box'}</small><b>${p.posLabel}</b><span class="num">${$(p.priceCents)}</span><small>${N(left)} in stock</small></button>`; }).join('')}</div>
    <p class="note" style="margin-top:12px">Only these two products can be sold. Salesperson: <b>${esc(VIEWERS.find((v) => v.id === UI.viewer).label)}</b>. Payments: <b>sandbox</b> — live payments stay off until founders approve and the Shopify POS integration is confirmed. No card data is ever stored here.</p></div>
  <div class="card"><h3>Cart</h3>${UI.cart.length ? UI.cart.map((l) => `<div class="cartline"><div><b>${S.catalog[l.product].posLabel}</b><div class="note">${$(S.catalog[l.product].priceCents)} each</div></div><div class="qty"><button data-a="qty" data-p="${l.product}" data-d="-1" aria-label="Remove one">−</button><span class="mono" style="min-width:28px;text-align:center">${l.qty}</span><button data-a="qty" data-p="${l.product}" data-d="1" aria-label="Add one">+</button></div></div>`).join('') : '<p class="note">Tap a product to start.</p>'}
    <div class="row" style="margin:12px 0"><input id="disc" placeholder="Approved discount code" value="${esc(UI.disc)}" style="flex:1"><button class="btn sm ghost" data-a="applyDisc">Apply</button></div>${discErr ? `<div class="err">${esc(discErr)}</div>` : ''}
    <table><tbody><tr><td>Subtotal</td><td class="n">${$(t.subtotal)}</td></tr>${t.discount ? `<tr><td>Discount ${esc(disc.code)}</td><td class="n">−${$(t.discount)}</td></tr>` : ''}<tr><td>${esc(tax.label)}${tax.confirmed ? '' : ' <span class="tag t-warn">confirm rate</span>'}</td><td class="n">${$(t.tax)}</td></tr><tr><td><b>Total</b></td><td class="n"><b style="font-size:20px">${$(t.total)}</b></td></tr></tbody></table>
    <label style="display:block;margin-top:10px;font-size:13px">Digital receipt email (optional — receipt only, not marketing)<input id="rcpt" type="email" style="width:100%" placeholder="name@example.com"></label>
    <button class="btn red" style="width:100%;margin-top:12px;min-height:52px;font-size:16px" data-a="charge" ${UI.cart.length && !discErr ? '' : 'disabled'}>${S.flags.offline ? 'Queue order (offline)' : `Charge ${$(t.total)} · sandbox`}</button>
    ${UI.receipt ? `<div class="okbox" style="margin-top:12px"><b>Order confirmed</b> · ${esc(UI.receipt.id)}<br>${$(UI.receipt.totals.total)} · ${esc(UI.receipt.payment.status)}${UI.receipt.dup ? ' · duplicate submission ignored' : ''}<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-a="resubmit">Resubmit same order (duplicate test)</button></div></div>` : ''}</div></div></section>
  <section class="band"><h2>Recent transactions</h2><div class="scroll"><table class="stack"><thead><tr><th>Time</th><th>Order</th><th>Items</th><th>Staff</th><th class="n">Total</th><th>Payment</th><th></th></tr></thead><tbody>${recent.map((o) => `<tr><td class="mono">${esc(o.at.replace('T', ' '))}</td><td class="mono">${esc(o.id.slice(0, 16))}</td><td>${o.lines.map((l) => `${l.qty} × ${PN[l.product]}`).join(', ')}</td><td>${esc(o.salesperson)}</td><td class="n">${$(o.totals.total)}</td><td>${stTag(o.payment.status)}</td><td>${o.payment.status !== 'refunded' ? `<button class="btn sm ghost" data-a="refund" data-id="${o.id}" ${can('pos.refund') ? '' : 'disabled title="Refunds need authorization"'}>Refund</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="note">No transactions yet.</td></tr>'}</tbody></table></div></section>`;
};

P_.inventory = () => {
  const ed = can('inventory.edit');
  const rows = [];
  for (const e of ['sb-la', 'nba-phx', 'reserve']) for (const p of A.PRODUCT_IDS) for (const pool of ['sampling', 'retail']) {
    const b = A.balance(S.movements, p, e, pool);
    if (!b.proposed && !b.onHand && !b.sold && !b.sampled) continue;
    rows.push(`<tr><td>${EVN[e]}</td><td>${PN[p]}</td><td>${pool}</td><td>${A.unitOf(p, pool) === 'box20' ? 'sealed boxes' : A.unitOf(p, pool) + 's'}</td><td class="n">${N(b.proposed)}</td><td class="n"><b>${N(b.onHand)}</b></td><td class="n">${N(b.sold)}</td><td class="n">${N(b.sampled)}</td><td class="n">${N(b.damaged)}</td></tr>`);
  }
  const pt = A.planTotals();
  const al = A.lowStockAlerts(S.movements, S.thresholds, ['sb-la', 'nba-phx', 'reserve']);
  return `<section class="band">${head('Two-product inventory', `Plan: <strong>${N(pt.cans)}</strong> cans · <strong>${N(pt.boxes)}</strong> sealed boxes · <strong>${N(pt.looseSticks)}</strong> sampling sticks`, `${N(pt.totalSticks)} manufactured sticks in total (boxes × 20 + loose). Planned quantities are never counted as available until received and verified. Sealed boxes and sampling sticks are separate pools; opening a box for sampling is an explicit, logged move.`)}
  ${al.map((a) => `<div class="warnbox" style="margin-bottom:6px">Low stock — ${PN[a.product]} ${a.pool} at ${EVN[a.event]}: ${N(a.onHand)} (threshold ${N(a.min)}). Alert sent to Fred and admins.</div>`).join('')}
  ${ed ? `<div class="row" style="margin:10px 0"><button class="btn sm" data-a="mv" data-k="receive">Receive verified stock</button><button class="btn sm ghost" data-a="mv" data-k="transfer">Transfer</button><button class="btn sm ghost" data-a="mv" data-k="sample">Record samples</button><button class="btn sm ghost" data-a="mv" data-k="damage">Record damage</button><button class="btn sm ghost" data-a="mv" data-k="break_box">Open a box for sampling</button></div>` : '<p class="note">View only for your role.</p>'}
  <div class="scroll"><table class="stack"><thead><tr><th>Location</th><th>Product</th><th>Pool</th><th>Unit</th><th class="n">Planned ${TAG.tgt}</th><th class="n">On hand (verified)</th><th class="n">Sold</th><th class="n">Sampled</th><th class="n">Damaged</th></tr></thead><tbody>${rows.join('')}</tbody></table></div></section>
  <section class="band"><div class="grid g2"><div><h2>Lots</h2><table class="stack"><thead><tr><th>Product</th><th>Lot</th><th>Expires</th><th>Warehouse</th><th class="n">Landed / unit</th></tr></thead><tbody>${S.lots.map((l) => `<tr><td>${PN[l.product]}</td><td class="mono">${esc(l.lot)}</td><td class="mono">${esc(l.expires)}</td><td>${esc(l.warehouse)}</td><td class="n">${$(l.landedCostCents)}</td></tr>`).join('') || '<tr><td colspan="5" class="note">No lots received yet.</td></tr>'}</tbody></table></div>
  <div><h2>Alert thresholds</h2><table><tbody>${S.thresholds.map((t, i) => `<tr><td>${PN[t.product]} · ${t.pool}</td><td class="n"><input type="number" min="0" data-a="thr" data-i="${i}" value="${t.min}" ${ed ? '' : 'disabled'} style="width:110px;text-align:right"></td></tr>`).join('')}</tbody></table></div></div></section>`;
};

function qrSVG(text) {
  if (typeof window.qrcode !== 'function') return '<p class="note">QR library unavailable offline — use the URL.</p>';
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}
P_.acq = () => {
  const srcs = S.sources.filter((s) => evOk(s.event));
  const sel = S.sources.find((s) => s.code === UI.lpSrc) || srcs[0] || S.sources[0];
  const url = A.landingUrl('https://joinaforce.com', sel.event, sel.code);
  return `<section class="band">${head('Customer acquisition', 'Every scan is <strong>attributed</strong>', 'Each event, creator, ambassador, commercial partner and sponsor gets its own code. Email and SMS need explicit opt-in. Samples never require sign-up.')}
  <div class="row" style="margin-bottom:12px">${can('content.edit') || can('sponsors.edit') ? '<button class="btn sm" data-a="addSrc">Create attribution code</button>' : ''}</div>
  <div class="scroll"><table class="stack"><thead><tr><th>Code</th><th>Type</th><th>Event</th><th class="n">Scans</th><th class="n">Visits</th><th class="n">Opt-ins</th><th class="n">Orders</th><th class="n">New customers</th><th class="n">Subs</th><th class="n">OS regs</th><th class="n">Revenue</th><th class="n">Rev / scan</th></tr></thead><tbody>${srcs.map((s) => { const r = A.funnelRates(s); return `<tr class="click" data-a="pickSrc" data-code="${esc(s.code)}" tabindex="0"><td class="mono">${esc(s.code)}</td><td>${esc(s.type.replace('_', ' '))}</td><td>${EVN[s.event]}</td><td class="n">${N(s.scans)}</td><td class="n">${N(s.visits)}</td><td class="n">${N(s.optIns)}</td><td class="n">${N(s.orders)}</td><td class="n">${N(s.newCustomers)}</td><td class="n">${N(s.subs)}</td><td class="n">${N(s.osRegs)}</td><td class="n">${$(s.revenueCents)}</td><td class="n">${s.scans ? $(Math.round(r.revenuePerScan)) : '—'}</td></tr>`; }).join('')}</tbody></table></div></section>
  <section class="band"><div class="grid g2" style="align-items:start"><div><h2>QR code · ${esc(sel.code)}</h2><div class="card" style="max-width:280px;background:#fff">${qrSVG(url)}</div><p class="mono" style="font-size:12px;word-break:break-all">${esc(url)}</p>
    <div class="row"><button class="btn sm ghost" data-a="copy" data-t="${esc(url)}">Copy URL</button><button class="btn sm ghost" data-a="dlQR">Download QR (SVG)</button></div>
    <p class="note">The /lockin and /universal pages need to be built on joinaforce.com (or as a Shopify page) before printing. The preview on the right is the spec.</p></div>
  <div><h2>Landing page preview</h2><form class="lp" data-form="lp"><div class="row sp"><span class="nn" style="font-size:16px">N<s></s><i>N</i></span><span class="note">${esc(A.EVENTS[sel.event].identity.replace('AFORCE — ', ''))}</span></div>
    <h4>Performance is <b>non-negotiable.</b></h4><p style="font-size:13px;color:#c9c5bd;margin:0 0 8px">Watermelon Surge + Chlorella. PAUSE · HYDRATE · <span style="color:var(--red)">LOCK IN</span> · PERFORM.</p>
    ${A.PRODUCT_IDS.map((id) => `<div class="p"><div><b>${S.catalog[id].posLabel}</b><div style="font-size:12px;color:#9a968e">${id === 'ws-rtd-can' ? '11 oz can' : 'Sealed box of 20 sticks'}</div></div><span class="mono">${$(S.catalog[id].priceCents)}</span></div>`).join('')}
    <p style="font-size:11.5px;color:#9a968e">Ingredients & nutrition: approved panel to be inserted from the iLabs / Bev-Hub label files. Approved claims only.</p>
    <label><input type="checkbox" name="os"> Join the AFORCE OS beta</label>
    <label><input type="checkbox" name="email"> Email me AFORCE updates and offers. Unsubscribe any time.</label>
    <label><input type="checkbox" name="sms"> Text me updates (msg & data rates may apply; reply STOP to opt out).</label>
    <label><input type="checkbox" name="buy"> Simulate: visitor buys online</label>
    <button class="btn">Submit (simulated visit)</button><p style="font-size:11px;color:#77736c;margin:8px 0 0">Your free sample doesn’t require sign-up.</p></form></div></div></section>`;
};

P_.os = () => {
  const F = [
    ['Hydration tracking', 'Beta (wave 1 from Jan 4, 2027)', 'ok', 'Demo on demo accounts, labelled “Beta”.'],
    ['Performance preparation & the AFORCE ritual', 'Beta', 'ok', 'Show the ritual flow: Pause → Hydrate → Lock In → Perform.'],
    ['HydroState', 'Engine in beta; camera/visual surface held off (hydrostate_visual_enabled = false) pending legal review', 'warn', 'Show the state/insight only — no camera surface.'],
    ['HydroScan', 'Release status to confirm with engineering', 'bad', 'Do not demonstrate as released unless engineering confirms it is in the event build.'],
    ['One Breath', 'In build — confirm event-build status', 'warn', 'Use the One Breath film on signage; demo in-app only if confirmed in the build.'],
  ];
  const r = metrics();
  return `<section class="band">${head('AFORCE OS demonstration lab', `<strong>${N(r.osRegs)}</strong> registrations of ${N(S.targets.osBetaRegistrations)}`, 'AFORCE OS public launch is April 2027, so at both events visitors join the beta waitlist. Never present unreleased functionality as released. Never show customer health information or individual hydration records on public displays — demo accounts only.')}
  <div class="scroll"><table class="stack"><thead><tr><th>Feature</th><th>Status (from internal notes — confirm before event)</th><th>Demo rule</th></tr></thead><tbody>${F.map(([f, s, k, rule]) => `<tr><td><b>${f}</b></td><td><span class="tag t-${k}">${esc(s)}</span></td><td>${esc(rule)}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="band"><div class="grid g3">${['sb-la', 'nba-phx'].map((e) => kpi(`Registrations · ${EVN[e]}`, N(metrics(e).osRegs), 'via attributed QR codes', 'act', { v: metrics(e).osRegs / (S.targets.osBetaRegistrations / 2) }, 'b')).join('')}${kpi('Beta inbox', 'beta@joinaforce.com', 'sign-ups route here today', '')}</div></section>`;
};

P_.content = () => {
  const ph = ['Pre-event', 'Live', 'Post-event'];
  return `<section class="band">${head('Content & creators', 'Pre-event → live → <strong>post-event</strong>', 'Nothing publishes without authorization. Every athlete, creator and guest on camera needs a signed media release before use. Approved product and health claims only.')}
  <div class="grid g4">${S.content.map((c) => `<div class="card kpi"><div class="l"><span>${esc(c.item)}</span></div><div class="v">${c.done}<span class="note"> / ${c.target}</span></div><div class="bar"><i class="r" style="width:${Math.min(100, (c.done / c.target) * 100)}%"></i></div>${can('content.edit') ? `<div class="row" style="margin-top:8px;gap:6px"><button class="btn sm ghost" data-a="cnt" data-id="${c.id}" data-d="-1" aria-label="Decrease">−</button><button class="btn sm ghost" data-a="cnt" data-id="${c.id}" data-d="1" aria-label="Increase">+</button></div>` : ''}</div>`).join('')}</div></section>
  <section class="band"><div class="row sp"><h2>Content calendar</h2>${can('content.edit') ? '<button class="btn sm" data-a="addPost">Add post</button>' : ''}</div>
  <p class="note">Platforms: Instagram, TikTok, LinkedIn, YouTube, AFORCE website, email. Pillars: Performance Is Non-Negotiable · Performance Is Universal · The Pause · Watermelon Surge · Athlete preparation · Everyday performance · AFORCE OS · Founder vision · Community · Consumer experiences.</p>
  ${ph.map((p) => `<h3 style="margin-top:16px">${p}</h3><div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Platform</th><th>Pillar</th><th>Post</th><th>Status</th><th></th></tr></thead><tbody>${S.posts.filter((x) => x.phase === p).sort((a, b) => a.date.localeCompare(b.date)).map((x) => `<tr><td class="mono">${esc(x.date)}</td><td>${esc(x.platform)}</td><td>${esc(x.pillar)}</td><td>${esc(x.title)}</td><td>${stTag(x.status)}</td><td>${x.status === 'in_review' && can('content.publish_approve') ? `<button class="btn sm red" data-a="approvePost" data-id="${x.id}">Approve</button>` : x.status === 'draft' && can('content.edit') ? `<button class="btn sm ghost" data-a="reviewPost" data-id="${x.id}">Send for review</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="note">Nothing planned yet.</td></tr>'}</tbody></table></div>`).join('')}</section>
  <section class="band"><div class="row sp"><h2>Athletes & creators</h2>${can('content.edit') ? '<button class="btn sm" data-a="addCreator">Add creator</button>' : ''}</div><p class="note">Target: ${S.targets.athleteCreatorRelationships} relationships. Each creator gets an attribution code.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Name</th><th>Handle</th><th>Event</th><th>Media release</th><th>Usage rights</th><th>Code</th><th>Status</th></tr></thead><tbody>${S.creators.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.handle)}</td><td>${EVN[c.event]}</td><td>${stTag(c.release)}</td><td>${esc(c.rights)}</td><td class="mono">${esc(c.code)}</td><td>${esc(c.status)}</td></tr>`).join('') || '<tr><td colspan="7" class="note">No creators yet.</td></tr>'}</tbody></table></div></section>`;
};

function dailyReport(ev, day) {
  const evs = ev === 'all' ? ['sb-la', 'nba-phx'] : [ev];
  const o = S.orders.filter((x) => evs.includes(x.event) && x.at.startsWith(day));
  const rev = o.reduce((a, x) => a + A.netSales(x), 0);
  const cans = o.reduce((a, x) => a + x.lines.filter((l) => l.product === 'ws-rtd-can').reduce((b, l) => b + l.qty, 0), 0);
  const boxes = o.reduce((a, x) => a + x.lines.filter((l) => l.product === 'ws-sticks-20').reduce((b, l) => b + l.qty, 0), 0);
  const smp = S.movements.filter((m) => evs.includes(m.event) && m.kind === 'sample' && m.at.startsWith(day)).reduce((a, m) => a - m.qty, 0);
  const cogs = cans * S.landed['ws-rtd-can'] + boxes * S.landed['ws-sticks-20'];
  const exp = S.expenses.filter((e) => e.date === day && (ev === 'all' || e.envelope === (ev === 'sb-la' ? 'sb' : 'nba'))).reduce((a, e) => a + Math.max(e.invoicedCents, e.paidCents + e.depositCents), 0);
  const proc = Math.round(rev * 0.029) + o.length * 10;
  const inv = (p, pool) => evs.reduce((a, e) => a + A.balance(S.movements, p, e, pool).onHand, 0);
  const srcs = S.sources.filter((s) => evs.includes(s.event));
  const daysWithSales = new Set(S.orders.filter((x) => evs.includes(x.event)).map((x) => x.at.slice(0, 10))).size || 1;
  const share = (k) => Math.round(srcs.reduce((a, s) => a + s[k], 0) / daysWithSales);
  const subs = S.subs.filter((s) => evs.includes(s.event) && s.startedAt === day).length;
  const sp = S.sponsors.filter((s) => s.events.some((e) => evs.includes(e))).reduce((a, s) => a + s.collectedCents, 0);
  const meet = S.meetings.filter((m) => evs.includes(m.event) && m.date === day);
  return [
    ['Total revenue (product, net of tax)', $(rev)], ['Individual drinks sold', N(cans)], ['20-count stick boxes sold', N(boxes)], ['Complimentary samples distributed', N(smp)],
    ['Inventory remaining — retail cans', N(inv('ws-rtd-can', 'retail'))], ['Inventory remaining — sealed boxes', N(inv('ws-sticks-20', 'retail'))], ['Inventory remaining — sampling cans / sticks', `${N(inv('ws-rtd-can', 'sampling'))} / ${N(inv('ws-sticks-20', 'sampling'))}`],
    ['New customers (daily average from attribution)', N(share('newCustomers'))], ['Subscription conversions', N(subs)], ['AFORCE OS registrations (daily average)', N(share('osRegs'))],
    ['Sponsorship revenue collected (to date)', $(sp)], ['Investor meetings', N(meet.filter((m) => m.kind === 'investor').length)], ['Commercial meetings', N(meet.filter((m) => m.kind === 'partner').length)],
    ['Daily operating expenses', $(exp)], ['Gross profit', $(rev - cogs)], ['Contribution margin', rev ? P((rev - cogs - proc - exp) / rev) : '—'],
    ['Operational problems', S.issues.filter((i) => i.date === day && evs.includes(i.event)).map((i) => i.text + (i.resolved ? ' (resolved)' : '')).join('; ') || 'None logged'],
    ['Required next-day actions', S.schedule.filter((s) => s.when > day && s.when.length > 7).slice(0, 2).map((s) => s.what).join('; ') || '—'],
  ];
}
P_.reports = () => {
  const days = [...new Set(S.orders.map((o) => o.at.slice(0, 10)))].sort();
  const day = UI.rptDate || days[days.length - 1] || A.EVENTS['sb-la'].start;
  const rows = dailyReport(UI.rptEvent, day);
  return `<section class="band">${head('Daily activation report', `${UI.rptEvent === 'all' ? 'Combined campaign' : EVN[UI.rptEvent]} · <strong>${esc(day)}</strong>`, 'Generated from the ledgers: nothing is typed in by hand. Gross profit uses landed-cost assumptions until Fred confirms them.')}
  <div class="row noprint" style="margin-bottom:14px"><div class="seg">${[['sb-la', 'Super Bowl'], ['nba-phx', 'NBA All-Star'], ['all', 'Combined']].map(([k, l]) => `<button data-a="rptEv" data-ev="${k}" aria-pressed="${UI.rptEvent === k}">${l}</button>`).join('')}</div><input type="date" id="rptDate" value="${day}"><button class="btn sm" data-a="csv">Export CSV</button><button class="btn sm ghost" data-a="pdf">Export PDF</button><button class="btn sm ghost" data-a="copyRpt">Copy as text</button></div>
  <div class="card"><table><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td class="n" style="white-space:normal">${esc(v)}</td></tr>`).join('')}</tbody></table>${S.synthetic ? '<p class="note">Synthetic development data.</p>' : ''}</div></section>`;
};

P_.post = () => {
  const m = metrics(), T = S.targets, eligible = S.sources.filter((s) => evOk(s.event)).reduce((a, s) => a + s.optIns, 0);
  const tg = [['Investment capital raised', m.cap.received, T.capitalRaisedCents, true, 'capitalRaisedCents'], ['Commercial revenue', m.commercialActual, T.commercialRevenueCents, true, 'commercialRevenueCents'], ['Sponsorship revenue', m.sp.collected, T.sponsorshipCents, true, 'sponsorshipCents'], ['Sampling interactions', m.samples, T.samplingInteractions, false, 'samplingInteractions'], ['Qualified consumer leads', m.optIns, T.qualifiedLeads, false, 'qualifiedLeads'], ['AFORCE OS beta registrations', m.osRegs, T.osBetaRegistrations, false, 'osBetaRegistrations'], ['New paying customers', m.newCustomers, T.newPayingCustomers, false, 'newPayingCustomers'], ['Recurring subscribers', m.recur.subscribers, T.recurringSubscribers, false, 'recurringSubscribers'], ['Athlete & creator relationships', S.creators.length, T.athleteCreatorRelationships, false, 'athleteCreatorRelationships'], ['Qualified investor meetings', m.invMeet, T.investorMeetings, false, 'investorMeetings'], ['Qualified partnership meetings', m.partMeet, T.partnershipMeetings, false, 'partnershipMeetings'], ['Social impressions', S.impressions, T.socialImpressions, false, 'socialImpressions']];
  return `<section class="band">${head('Post-activation performance', 'Targets vs <strong>actuals</strong>', 'Targets are planning targets, editable by founders. Actuals come from the ledgers.')}
  <div class="scroll"><table class="stack"><thead><tr><th>Objective</th><th class="n">Actual</th><th class="n">Target ${TAG.tgt}</th><th class="n">%</th><th>Progress</th></tr></thead><tbody>${tg.filter(([, , , money]) => !money || can('investors.view') || true).map(([l, a, t, money, k]) => (k === 'capitalRaisedCents' && !can('investors.view')) ? '' : `<tr><td>${l}</td><td class="n">${money ? $(a) : N(a)}</td><td class="n">${can('targets.edit') ? `<input type="number" data-a="tgt" data-k="${k}" value="${money ? t / 100 : t}" style="width:130px;text-align:right">` : money ? $(t) : N(t)}</td><td class="n">${P(a / t)}</td><td style="min-width:140px"><div class="bar"><i class="r" style="width:${Math.min(100, (a / t) * 100)}%"></i></div></td></tr>`).join('')}</tbody></table></div></section>
  <section class="band"><h2>Post-event conversion sequence</h2><p class="note">${N(eligible)} contacts opted in. Sends go only to people with explicit consent, honour unsubscribes, and stay switched off until founders approve each message. Days 60 and 90 are internal analyses.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Day</th><th>Message</th><th>Send date (LA / PHX)</th><th>Audience</th><th>Status</th></tr></thead><tbody>${A.CADENCE.map((c) => { const d = (s) => { const x = new Date(s + 'T12:00:00'); x.setDate(x.getDate() + c.day); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }; return `<tr><td class="mono">Day ${c.day}</td><td>${esc(c.title)}</td><td class="mono">${d(A.EVENTS['sb-la'].end)} / ${d(A.EVENTS['nba-phx'].end)}</td><td>${c.internal ? 'Internal' : `${N(eligible)} consented`}</td><td>${c.internal ? stTag('planned') : '<span class="tag t-warn">awaiting approval · sends off</span>'}</td></tr>`; }).join('')}</tbody></table></div></section>`;
};

P_.security = () => {
  const ok = A.verifyAudit(S.audit);
  const ctrl = [
    ['Two-product enforcement in carts, inventory and wholesale', 'Done — library + tests'], ['Idempotent orders (offline replay safe)', 'Done — library + tests'], ['Verbal ≠ cash; capital ≠ revenue', 'Done — library + tests'],
    ['Approval before commitment; no self-approval', 'Done — library + tests'], ['Role permissions (7 roles)', 'Done in demo (View as) — production must map Clerk roles server-side'], ['Public-safe live display', 'Done — field deny-list + test'],
    ['Tamper-evident audit log', 'Demo uses FNV hash chain; production: append-only Postgres table, SHA-256'], ['CSV formula-injection guard', 'Done — test'], ['No raw card data', 'By design — provider references only'],
    ['Authentication', 'Not in demo — use existing Clerk instance with org roles'], ['Database + migrations', 'Not in demo — Drizzle schema + migrations in lib/db'], ['Backups & recovery', 'Not in demo — Neon PITR + daily export'],
    ['Feature flags', 'livePayments, marketingSends, publishContent all OFF'], ['Encryption of investor PII at rest', 'Production requirement — not in demo'],
  ];
  return `<section class="band">${head('Security & deployment readiness', 'What’s built, and what <strong>production</strong> still needs', '')}
  <div class="scroll"><table class="stack"><thead><tr><th>Control</th><th>Status</th></tr></thead><tbody>${ctrl.map(([c, s]) => `<tr><td>${c}</td><td>${s.startsWith('Done') ? `<span class="tag t-ok">${esc(s)}</span>` : `<span class="tag t-warn">${esc(s)}</span>`}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="band"><div class="row sp"><h2>Audit log</h2><span class="tag ${ok ? 't-ok' : 't-bad'}">${ok ? 'Chain verified' : 'CHAIN BROKEN'}</span></div>
  <div class="scroll"><table class="stack"><thead><tr><th>#</th><th>When</th><th>Who</th><th>Role</th><th>Action</th><th>Target</th><th>Detail</th><th>Hash</th></tr></thead><tbody>${[...S.audit].reverse().slice(0, 60).map((e) => `<tr><td class="mono">${e.seq}</td><td class="mono">${esc(e.at)}</td><td>${esc(e.actor)}</td><td>${esc(e.role)}</td><td class="mono">${esc(e.action)}</td><td>${esc(e.target)}</td><td>${esc(e.detail)}</td><td class="mono">${esc(e.hash)}</td></tr>`).join('') || '<tr><td colspan="8" class="note">No actions yet. Every change you make is recorded here.</td></tr>'}</tbody></table></div></section>
  <section class="band"><h2>Demo data</h2><p class="note">Data lives only in this browser. Reset to start over, or switch to planning-only to see the system with no synthetic results.</p><div class="row">${can('targets.edit') ? '<button class="btn sm ghost" data-a="reset" data-syn="1">Reset synthetic demo</button><button class="btn sm ghost" data-a="reset" data-syn="0">Planning data only</button>' : ''}</div></section>`;
};

// ── forms ────────────────────────────────────────────────────────────────
const dlg = () => document.getElementById('dlg');
function form(title, fields, init, onSave, extra = '') {
  const v = (f) => { const x = init[f.k]; return f.t === 'money' ? (x ?? 0) / 100 : x ?? ''; };
  document.getElementById('dlgBody').innerHTML = `<h2>${title}</h2>${extra}<form class="form" data-form="dlg">${fields.map((f) => `<label class="${f.full ? 'full' : ''}">${f.l}${f.t === 'select' ? `<select name="${f.k}">${f.o.map(([a, b]) => `<option value="${esc(a)}" ${String(v(f)) === String(a) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>` : f.t === 'textarea' ? `<textarea name="${f.k}">${esc(v(f))}</textarea>` : f.t === 'check' ? `<input type="checkbox" name="${f.k}" ${v(f) ? 'checked' : ''} style="width:20px;height:20px;min-height:0">` : `<input name="${f.k}" type="${f.t === 'money' || f.t === 'number' ? 'number' : f.t || 'text'}" ${f.t === 'money' ? 'step="0.01" min="0"' : ''} ${f.req ? 'required' : ''} value="${esc(v(f))}">`}${f.h ? `<span>${f.h}</span>` : ''}</label>`).join('')}
    <div class="full row" style="grid-column:1/-1;justify-content:flex-end;margin-top:6px"><button type="button" class="btn ghost" data-a="close">Cancel</button><button class="btn red">Save</button></div><div class="err full" id="ferr" style="grid-column:1/-1"></div></form>`;
  dlg()._save = (fd) => {
    const out = {};
    for (const f of fields) { const raw = fd.get(f.k); out[f.k] = f.t === 'money' ? Math.round(Number(raw || 0) * 100) : f.t === 'number' ? Number(raw || 0) : f.t === 'check' ? raw === 'on' : String(raw ?? '').trim(); }
    return onSave(out);
  };
  dlg().showModal();
}
const OWN = TEAM.map((t) => [t.id, t.name]);
const EVO = [['sb-la', EVN['sb-la']], ['nba-phx', EVN['nba-phx']]];

const H = {
  close: () => dlg().close(),
  liveOpen: (d) => { UI.liveEv = d.ev; renderLive(); },
  liveClose: () => { UI.liveEv = null; document.getElementById('live').hidden = true; },
  posEv: (d) => { UI.posEvent = d.ev; UI.cart = []; UI.receipt = null; render(); },
  offline: () => act('pos.offline_toggle', 'pos', String(!S.flags.offline), () => { S.flags.offline = !S.flags.offline; }),
  addCart: (d) => { UI.cart = A.addToCart(UI.cart, d.p, 1); UI.receipt = null; render(); },
  qty: (d) => { UI.cart = A.addToCart(UI.cart, d.p, Number(d.d)); render(); },
  applyDisc: () => { UI.disc = document.getElementById('disc').value.trim(); render(); },
  charge: () => {
    const disc = A.validateDiscount(UI.disc, S.discounts);
    const email = document.getElementById('rcpt').value.trim();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Receipt email looks invalid.');
    const input = { idempotencyKey: uid(), at: nowStamp(), event: UI.posEvent, salesperson: UI.viewer, cart: UI.cart, catalog: S.catalog, taxBps: S.tax[UI.posEvent].bps, discount: disc, receiptEmail: email || null, livePaymentsEnabled: S.flags.livePayments, attribution: S.sources.find((s) => s.event === UI.posEvent)?.code || null };
    if (S.flags.offline) { act('pos.queue', input.idempotencyKey, 'queued offline', () => { S.queue.push(input); }); UI.cart = []; UI.disc = ''; render(); return; }
    let res;
    act('pos.sale', input.idempotencyKey, `${UI.cart.map((l) => l.qty + 'x' + l.product).join(' ')}`, () => { res = A.submitOrder(S, input); S.orders = res.store.orders; S.movements = res.store.movements; });
    if (res) { UI.lastInput = input; UI.receipt = { ...res.order, dup: res.duplicate }; UI.cart = []; UI.disc = ''; render(); }
  },
  resubmit: () => { if (!UI.lastInput) return; const res = A.submitOrder(S, UI.lastInput); UI.receipt = { ...res.order, dup: res.duplicate }; toast(res.duplicate ? 'Duplicate detected — no second charge, no inventory change.' : 'Recorded.'); render(); },
  sync: () => {
    let n = 0, dup = 0;
    act('pos.sync', 'queue', `${S.queue.length} queued`, () => { for (const q of S.queue) { const r = A.submitOrder(S, q); S.orders = r.store.orders; S.movements = r.store.movements; r.duplicate ? dup++ : n++; } S.queue = []; S.flags.offline = false; });
    toast(`Synced ${n} order(s)${dup ? `, ${dup} duplicate(s) ignored` : ''}.`);
  },
  refund: (d) => form('Refund order', [{ k: 'reason', l: 'Reason', req: true, full: true }, { k: 'restock', l: 'Return product to stock', t: 'check' }], { restock: true }, (v) => act('pos.refund', d.id, v.reason, () => { const r = A.refundOrder(S, d.id, { at: nowStamp(), by: UI.viewer, canRefund: can('pos.refund'), restock: v.restock, reason: v.reason }); S.orders = r.orders; S.movements = r.movements; })),
  mv: (d) => {
    const k = d.k;
    const fields = [{ k: 'event', l: k === 'transfer' ? 'From' : 'Location', t: 'select', o: [...EVO, ['reserve', EVN.reserve]] }];
    if (k !== 'break_box') fields.push({ k: 'product', l: 'Product', t: 'select', o: A.PRODUCT_IDS.map((p) => [p, PN[p]]) }, { k: 'pool', l: 'Pool', t: 'select', o: [['retail', 'Retail (cans / sealed boxes)'], ['sampling', 'Sampling (cans / single sticks)']] }, { k: 'qty', l: 'Quantity', t: 'number', h: 'In the pool’s unit: cans, sealed boxes, or single sticks' });
    if (k === 'transfer') fields.push({ k: 'to', l: 'To', t: 'select', o: [...EVO, ['reserve', EVN.reserve]] });
    if (k === 'receive') fields.push({ k: 'lot', l: 'Lot number' }, { k: 'expires', l: 'Expiration', t: 'date' }, { k: 'warehouse', l: 'Warehouse' }, { k: 'landed', l: 'Landed cost per retail unit', t: 'money' });
    form({ receive: 'Receive verified stock', transfer: 'Transfer stock', sample: 'Record samples distributed', damage: 'Record damaged stock', break_box: 'Open a sealed box for sampling' }[k], fields, { event: 'sb-la', product: 'ws-rtd-can', pool: 'retail', qty: 0 }, (v) => act(`inventory.${k}`, `${v.product || 'ws-sticks-20'}@${v.event}`, `${v.qty || 1}`, () => {
      if (!can('inventory.edit')) throw new Error('Not permitted.');
      if (k === 'break_box') { S.movements = [...S.movements, ...A.breakBox(S.movements, v.event, today(), UI.viewer, uid())]; return; }
      const q = Math.floor(v.qty);
      if (!(q > 0)) throw new Error('Quantity must be a positive whole number.');
      const base = { at: today(), product: v.product, pool: v.pool, status: 'verified', by: UI.viewer };
      if (k === 'receive') { S.movements.push({ ...base, id: uid(), event: v.event, kind: 'receive', qty: q, lot: v.lot }); if (v.lot) S.lots.push({ product: v.product, lot: v.lot, expires: v.expires, warehouse: v.warehouse, landedCostCents: v.landed }); return; }
      const out = { ...base, id: uid(), event: v.event, kind: k === 'transfer' ? 'transfer' : k, qty: -q };
      if (!A.canWithdraw(S.movements, out)) throw new Error('Not enough verified stock at that location.');
      S.movements.push(out);
      if (k === 'transfer') S.movements.push({ ...base, id: uid(), event: v.to, kind: 'transfer', qty: q });
      if (k === 'sample' && v.event !== 'reserve') S.samples[v.event] += q;
    }));
  },
  thr: (d, el) => act('inventory.threshold', d.i, el.value, () => { S.thresholds[d.i].min = Math.max(0, Math.floor(Number(el.value))); }),
  editInv: (d) => {
    const r = S.investors.find((x) => x.id === d.id) || { id: uid(), investor: '', owner: UI.viewer in Object.fromEntries(OWN) ? UI.viewer : 'brandon', introDate: today(), proposedCents: 0, stage: 'identified', meetings: [], nextAction: '', followUp: '', docs: 'none', signedCents: 0, receivedCents: 0, notes: '' };
    form(d.id ? 'Edit investor record' : 'Add prospective investor', [
      { k: 'investor', l: 'Investor name', req: true }, { k: 'owner', l: 'Relationship owner', t: 'select', o: OWN }, { k: 'introDate', l: 'Introduction date', t: 'date' },
      { k: 'stage', l: 'Stage', t: 'select', o: A.FUNDRAISING_STAGES.map((s) => [s, s.replace(/_/g, ' ')]) }, { k: 'proposedCents', l: 'Proposed amount', t: 'money' }, { k: 'docs', l: 'Documentation', t: 'select', o: [['none', 'None'], ['sent', 'Sent'], ['in_review', 'In review'], ['executed', 'Executed']] },
      { k: 'signedCents', l: 'Signed amount', t: 'money', h: 'Only once documents are executed' }, { k: 'receivedCents', l: 'Funds actually received', t: 'money', h: 'Only at “funds received”' },
      { k: 'meetings', l: 'Meeting dates', h: 'Comma-separated YYYY-MM-DD' }, { k: 'followUp', l: 'Follow-up date', t: 'date' }, { k: 'nextAction', l: 'Next action', full: true }, { k: 'notes', l: 'Notes', t: 'textarea', full: true },
    ], { ...r, meetings: r.meetings.join(', ') }, (v) => {
      const rec = { ...r, ...v, meetings: v.meetings ? v.meetings.split(',').map((s) => s.trim()).filter(Boolean) : [] };
      const errs = A.validateInvestor(rec);
      if (errs.length) { document.getElementById('ferr').textContent = errs.join(' '); return false; }
      return act(d.id ? 'investor.update' : 'investor.create', rec.investor, `${rec.stage} ${rec.receivedCents}`, () => { if (!can('investors.edit')) throw new Error('Not permitted.'); S.investors = d.id ? S.investors.map((x) => (x.id === d.id ? rec : x)) : [...S.investors, rec]; });
    }, '<p class="note">Restricted record. Founders control terms, negotiation and closing.</p>');
  },
  editSp: (d) => {
    const r = S.sponsors.find((x) => x.id === d.id) || { id: uid(), company: '', contact: '', industry: '', pkg: 'experience', owner: 'adam', proposedCents: 1_000_000, negotiation: 'prospect', contract: 'none', invoice: 'not_invoiced', collectedCents: 0, deliverables: [], access: '', contentRights: '', postEventReport: false, events: ['sb-la'] };
    form(d.id ? 'Edit sponsor' : 'Add sponsor', [
      { k: 'company', l: 'Company', req: true }, { k: 'contact', l: 'Contact' }, { k: 'industry', l: 'Industry' }, { k: 'pkg', l: 'Package', t: 'select', o: A.SPONSOR_PACKAGES.map((p) => [p.id, `${p.name} — ${$(p.priceCents)}`]) },
      { k: 'owner', l: 'Relationship owner', t: 'select', o: OWN }, { k: 'proposedCents', l: 'Proposed value', t: 'money' }, { k: 'negotiation', l: 'Negotiation', t: 'select', o: ['prospect', 'contacted', 'proposal_sent', 'negotiating', 'agreed', 'lost'].map((x) => [x, x.replace('_', ' ')]) },
      { k: 'contract', l: 'Contract', t: 'select', o: ['none', 'drafted', 'sent', 'signed'].map((x) => [x, x]) }, { k: 'invoice', l: 'Invoice', t: 'select', o: ['not_invoiced', 'invoiced', 'partially_paid', 'paid'].map((x) => [x, x.replace('_', ' ')]) }, { k: 'collectedCents', l: 'Payment collected', t: 'money' },
      { k: 'events', l: 'Events', t: 'select', o: [['sb-la', 'Super Bowl'], ['nba-phx', 'NBA All-Star'], ['both', 'Both']] }, { k: 'access', l: 'Activation access' }, { k: 'deliverables', l: 'Deliverables', h: 'Comma-separated', full: true }, { k: 'contentRights', l: 'Content rights', full: true }, { k: 'postEventReport', l: 'Post-event report delivered', t: 'check' },
    ], { ...r, deliverables: r.deliverables.join(', '), events: r.events.length > 1 ? 'both' : r.events[0] }, (v) => act(d.id ? 'sponsor.update' : 'sponsor.create', v.company, `${v.pkg} ${v.negotiation}`, () => {
      if (!can('sponsors.edit')) throw new Error('Not permitted.');
      if (v.collectedCents > v.proposedCents) throw new Error('Collected cannot exceed the sponsorship value.');
      if (v.collectedCents > 0 && v.contract !== 'signed') throw new Error('Record payment only after the contract is signed.');
      const rec = { ...r, ...v, deliverables: v.deliverables.split(',').map((s) => s.trim()).filter(Boolean), events: v.events === 'both' ? ['sb-la', 'nba-phx'] : [v.events] };
      S.sponsors = d.id ? S.sponsors.map((x) => (x.id === d.id ? rec : x)) : [...S.sponsors, rec];
    }));
  },
  proposal: (d) => {
    const x = S.sponsors.find((s) => s.id === d.id), p = A.SPONSOR_PACKAGES.find((q) => q.id === x.pkg);
    const html = proposalHTML(x, p);
    document.getElementById('dlgBody').innerHTML = `<h2>Sponsorship proposal — ${esc(x.company)}</h2><div style="background:#fff;border-radius:12px;max-height:60vh;overflow:auto">${html}</div><div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn ghost" data-a="close">Close</button><button class="btn red" data-a="dlProposal" data-id="${x.id}">Download (HTML, print to PDF)</button></div>`;
    dlg().showModal();
  },
  dlProposal: (d) => { const x = S.sponsors.find((s) => s.id === d.id); download(`AFORCE-Sponsorship-Proposal-${A.slug(x.company)}.html`, `<!DOCTYPE html><html><head><meta charset="utf-8"><title>AFORCE Proposal</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600;800&display=swap" rel="stylesheet"></head><body style="margin:0">${proposalHTML(x, A.SPONSOR_PACKAGES.find((q) => q.id === x.pkg))}</body></html>`); },
  addWholesale: () => form('Wholesale / corporate order', [{ k: 'account', l: 'Account', req: true }, { k: 'owner', l: 'Owner', t: 'select', o: OWN }, { k: 'product', l: 'Product', t: 'select', o: A.PRODUCT_IDS.map((p) => [p, PN[p]]) }, { k: 'qty', l: 'Quantity', t: 'number' }, { k: 'unitCents', l: 'Unit price', t: 'money' }], { owner: 'adam', product: 'ws-sticks-20', qty: 0, unitCents: 0 }, (v) => act('wholesale.create', v.account, `${v.qty}x${v.product}`, () => { A.assertSellable(v.product); if (!(v.qty > 0) || !(v.unitCents > 0)) throw new Error('Enter quantity and unit price.'); S.wholesale.push({ id: uid(), account: v.account, owner: v.owner, lines: [{ product: v.product, qty: Math.floor(v.qty), unitCents: v.unitCents }], status: 'booked', collectedCents: 0 }); })),
  advWholesale: (d) => act('wholesale.advance', d.id, '', () => { const w = S.wholesale.find((x) => x.id === d.id); const nx = { booked: 'fulfilled', fulfilled: 'invoiced', invoiced: 'collected' }[w.status]; w.status = nx; if (nx === 'collected') w.collectedCents = w.lines.reduce((a, l) => a + l.qty * l.unitCents, 0); }),
  addExp: () => form('Request an expense', [{ k: 'envelope', l: 'Budget envelope', t: 'select', o: A.BUDGET_ENVELOPES.map((e) => [e.id, e.label]) }, { k: 'category', l: 'Category', t: 'select', o: A.EXPENSE_CATEGORIES.map((c) => [c, c]) }, { k: 'vendor', l: 'Vendor', req: true }, { k: 'quoteCents', l: 'Vendor quote', t: 'money' }, { k: 'date', l: 'Date', t: 'date' }], { envelope: 'sb', category: 'Venue access', date: today(), quoteCents: 0 }, (v) => act('budget.request', v.vendor, $(v.quoteCents), () => { if (!(v.quoteCents > 0)) throw new Error('Enter the quoted amount.'); S.expenses.push({ id: uid(), ...v, committedCents: v.quoteCents, depositCents: 0, invoicedCents: 0, paidCents: 0, status: 'pending_approval', approvedBy: null, requestedBy: UI.viewer }); })),
  advExp: (d) => {
    const e = S.expenses.find((x) => x.id === d.id);
    const doIt = (extra = {}) => act(`budget.${d.to}`, e.vendor, $(e.quoteCents), () => { const n = A.advanceExpense(e, d.to, { id: UI.viewer, canApprove: can('budget.approve') }); Object.assign(n, extra); S.expenses = S.expenses.map((x) => (x.id === e.id ? n : x)); });
    if (['deposit_paid', 'invoiced', 'paid'].includes(d.to)) {
      const k = { deposit_paid: 'depositCents', invoiced: 'invoicedCents', paid: 'paidCents' }[d.to];
      form(`Record ${d.to.replace('_', ' ')} — ${esc(e.vendor)}`, [{ k: 'amt', l: 'Amount', t: 'money', h: 'Recorded after payment is made outside the system' }], { amt: d.to === 'paid' ? e.committedCents - e.depositCents : d.to === 'invoiced' ? e.committedCents : Math.round(e.committedCents / 2) }, (v) => doIt({ [k]: v.amt }));
    } else doIt();
  },
  addMeeting: () => form('Log meeting', [{ k: 'kind', l: 'Type', t: 'select', o: [...(can('investors.view') ? [['investor', 'Investor']] : []), ['partner', 'Commercial partnership']] }, { k: 'with', l: 'With', req: true }, { k: 'owner', l: 'Owner', t: 'select', o: OWN }, { k: 'date', l: 'Date', t: 'date' }, { k: 'event', l: 'Event', t: 'select', o: EVO }, { k: 'qualified', l: 'Qualified meeting', t: 'check' }, { k: 'outcome', l: 'Outcome', full: true }], { kind: 'partner', owner: UI.viewer, date: today(), event: 'sb-la', qualified: true }, (v) => act('meeting.create', v.with, v.kind, () => { S.meetings.push({ id: uid(), ...v }); })),
  addSched: () => form('Add schedule item', [{ k: 'when', l: 'Date (YYYY-MM-DD) or month (YYYY-MM)', req: true }, { k: 'owner', l: 'Owner', t: 'select', o: OWN }, { k: 'what', l: 'Item', full: true, req: true }, { k: 'status', l: 'Status', t: 'select', o: ['proposed', 'confirmed', 'done'].map((x) => [x, x]) }], { owner: UI.viewer, status: 'proposed' }, (v) => act('schedule.create', v.what, v.when, () => { if (!/^\d{4}-\d{2}(-\d{2})?$/.test(v.when)) throw new Error('Use YYYY-MM or YYYY-MM-DD.'); S.schedule.push({ id: uid(), ...v }); })),
  editSched: (d) => { const s = S.schedule.find((x) => x.id === d.id); form('Edit schedule item', [{ k: 'when', l: 'Date or month', req: true }, { k: 'owner', l: 'Owner', t: 'select', o: OWN }, { k: 'what', l: 'Item', full: true }, { k: 'status', l: 'Status', t: 'select', o: ['proposed', 'confirmed', 'done'].map((x) => [x, x]) }], s, (v) => act('schedule.update', s.what, v.status, () => { Object.assign(s, v); })); },
  expToggle: (d) => act('experience.toggle', d.ev, d.i, () => { const x = S.experiences[d.ev][d.i]; x.ready = !x.ready; }),
  readyToggle: (d) => act('readiness.toggle', d.id, '', () => { const r = S.readiness.find((x) => x.id === d.id); r.done = !r.done; }),
  shipAdv: (d) => act('logistics.advance', d.id, '', () => { const s = S.shipments.find((x) => x.id === d.id); s.status = { planned: 'booked', booked: 'in_transit', in_transit: 'delivered' }[s.status] || 'delivered'; }),
  addIssue: () => form('Log operational issue', [{ k: 'event', l: 'Event', t: 'select', o: EVO }, { k: 'owner', l: 'Owner', t: 'select', o: OWN }, { k: 'text', l: 'What happened', full: true, req: true }], { event: 'sb-la', owner: 'fred' }, (v) => act('issue.create', v.event, v.text, () => { S.issues.push({ id: uid(), date: today(), resolved: false, ...v }); })),
  resolveIssue: (d) => act('issue.resolve', d.id, '', () => { S.issues.find((x) => x.id === d.id).resolved = true; }),
  addSrc: () => form('Create attribution code', [{ k: 'event', l: 'Event', t: 'select', o: EVO }, { k: 'type', l: 'Source type', t: 'select', o: [['event', 'Event placement'], ['creator', 'Creator'], ['ambassador', 'Brand ambassador'], ['commercial_partner', 'Commercial partner'], ['sponsor', 'Sponsor']] }, { k: 'name', l: 'Name', req: true }], { event: 'sb-la', type: 'creator' }, (v) => act('attribution.create', v.name, v.type, () => { const code = A.attributionCode(v.event, v.type, v.name); if (S.sources.some((s) => s.code === code)) throw new Error('That code already exists.'); S.sources.push({ code, event: v.event, type: v.type, name: v.name, scans: 0, visits: 0, optIns: 0, orders: 0, newCustomers: 0, subs: 0, osRegs: 0, revenueCents: 0 }); UI.lpSrc = code; })),
  pickSrc: (d) => { UI.lpSrc = d.code; render(); },
  copy: async (d) => { try { await navigator.clipboard.writeText(d.t); toast('Copied.'); } catch { toast('Copy blocked — select the text instead.'); } },
  dlQR: () => { const s = S.sources.find((x) => x.code === UI.lpSrc) || S.sources[0]; const svg = qrSVG(A.landingUrl('https://joinaforce.com', s.event, s.code)); download(`AFORCE-QR-${s.code}.svg`, svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')); },
  cnt: (d) => act('content.count', d.id, d.d, () => { const c = S.content.find((x) => x.id === d.id); c.done = Math.max(0, c.done + Number(d.d)); }),
  addPost: () => form('Add to content calendar', [{ k: 'date', l: 'Date', t: 'date' }, { k: 'phase', l: 'Phase', t: 'select', o: [['Pre-event', 'Pre-event'], ['Live', 'Live'], ['Post-event', 'Post-event']] }, { k: 'platform', l: 'Platform', t: 'select', o: ['Instagram', 'TikTok', 'LinkedIn', 'YouTube', 'AFORCE website', 'Email'].map((x) => [x, x]) }, { k: 'pillar', l: 'Pillar', t: 'select', o: ['Performance Is Non-Negotiable', 'Performance Is Universal', 'The Pause', 'Watermelon Surge', 'Athlete preparation', 'Everyday performance', 'AFORCE OS', 'Founder vision', 'Community', 'Consumer experiences'].map((x) => [x, x]) }, { k: 'title', l: 'Post', full: true, req: true }], { date: today(), phase: 'Pre-event', platform: 'Instagram', pillar: 'The Pause' }, (v) => act('content.post_create', v.title, v.platform, () => { S.posts.push({ id: uid(), status: 'draft', ...v }); })),
  reviewPost: (d) => act('content.submit_review', d.id, '', () => { S.posts.find((x) => x.id === d.id).status = 'in_review'; }),
  approvePost: (d) => act('content.approve', d.id, 'approved — publishing remains manual', () => { if (!can('content.publish_approve')) throw new Error('Founder approval required.'); S.posts.find((x) => x.id === d.id).status = 'approved'; }),
  addCreator: () => form('Add athlete / creator', [{ k: 'name', l: 'Name', req: true }, { k: 'handle', l: 'Handle' }, { k: 'event', l: 'Event', t: 'select', o: EVO }, { k: 'release', l: 'Media release', t: 'select', o: [['pending', 'Pending'], ['signed', 'Signed']] }, { k: 'rights', l: 'Usage rights' }, { k: 'status', l: 'Status', full: true }], { event: 'sb-la', release: 'pending' }, (v) => act('creator.create', v.name, v.release, () => { const code = A.attributionCode(v.event, 'creator', v.name); S.creators.push({ id: uid(), code, ...v }); if (!S.sources.some((s) => s.code === code)) S.sources.push({ code, event: v.event, type: 'creator', name: v.name, scans: 0, visits: 0, optIns: 0, orders: 0, newCustomers: 0, subs: 0, osRegs: 0, revenueCents: 0 }); })),
  rptEv: (d) => { UI.rptEvent = d.ev; render(); },
  csv: () => { const rows = dailyReport(UI.rptEvent, document.getElementById('rptDate').value).map(([metric, value]) => ({ metric, value })); download(`AFORCE-daily-report-${UI.rptEvent}-${document.getElementById('rptDate').value}.csv`, A.toCSV(rows)); },
  pdf: () => {
    const J = window.jspdf?.jsPDF; if (!J) return toast('PDF library unavailable — use CSV.');
    const day = document.getElementById('rptDate').value, doc = new J({ unit: 'pt', format: 'letter' });
    doc.setFillColor(13, 13, 13); doc.rect(0, 0, 612, 70, 'F'); doc.setTextColor(242, 240, 235); doc.setFontSize(18); doc.text('AFORCE — Daily Activation Report', 40, 42);
    doc.setFontSize(10); doc.setTextColor(193, 40, 27); doc.text(`${UI.rptEvent === 'all' ? 'Combined campaign' : EVN[UI.rptEvent]} · ${day}${S.synthetic ? ' · SYNTHETIC DATA' : ''}`, 40, 60);
    doc.setTextColor(13, 13, 13); let y = 100;
    for (const [k, v] of dailyReport(UI.rptEvent, day)) { const lines = doc.splitTextToSize(String(v), 230); doc.setFontSize(10); doc.text(k, 40, y); doc.text(lines, 572, y, { align: 'right' }); y += 14 * Math.max(1, lines.length) + 6; doc.setDrawColor(211, 208, 200); doc.line(40, y - 12, 572, y - 12); }
    doc.setFontSize(8); doc.setTextColor(94, 91, 85); doc.text('PAUSE · HYDRATE · LOCK IN · PERFORM — PERFORMANCE IS NON-NEGOTIABLE™ · Internal — not for distribution', 40, 760);
    download(`AFORCE-daily-report-${UI.rptEvent}-${day}.pdf`, doc.output('blob'));
  },
  copyRpt: async () => { const t = dailyReport(UI.rptEvent, document.getElementById('rptDate').value).map(([k, v]) => `${k}: ${v}`).join('\n'); try { await navigator.clipboard.writeText(t); toast('Report copied.'); } catch { toast('Copy blocked.'); } },
  tgt: (d, el) => act('targets.update', d.k, el.value, () => { const n = Number(el.value); if (!(n > 0)) throw new Error('Targets must be positive.'); S.targets[d.k] = d.k.endsWith('Cents') ? Math.round(n * 100) : Math.round(n); }),
  reset: (d) => { if (!can('targets.edit')) return; S = freshState({ synthetic: d.syn === '1' }); ensureDefaults(); save(); toast(d.syn === '1' ? 'Synthetic demo restored.' : 'Planning data only — no synthetic results.'); render(); },
};

function proposalHTML(x, p) {
  return `<div style="font-family:Inter,sans-serif;color:#0D0D0D;background:#E9E7E1;padding:40px;max-width:820px;margin:auto">
  <div style="display:flex;justify-content:space-between;align-items:center"><b style="letter-spacing:.1em">AFORCE™</b><span style="font-size:12px;color:#5E5B55">PROOF BEFORE SCALE · Sponsorship proposal</span></div>
  <div style="height:3px;width:40px;background:#C1281B;margin:28px 0 12px"></div><div style="font-size:13px;color:#5E5B55">Prepared for ${esc(x.company)}</div>
  <h1 style="font-weight:300;font-size:44px;line-height:1.05;margin:8px 0">${esc(p.name)}<br><span style="color:#C1281B;font-weight:600">${$(p.priceCents)}</span></h1>
  <p style="max-width:60ch">THE PAUSE — AFORCE’s February 2027 national activations: <b>THE LOCK IN HOUSE</b> (Los Angeles, Super Bowl week, Feb 11–14) and <b>PERFORMANCE IS UNIVERSAL</b> (Phoenix, NBA All-Star weekend, Feb 18–21). Dates proposed.</p>
  <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:14px"><tr><td style="border-top:3px solid #0D0D0D;padding:8px 0;color:#5E5B55;width:35%">Events</td><td style="border-top:3px solid #0D0D0D;padding:8px 0">${x.events.map((e) => EVN[e]).join(' · ')}</td></tr><tr><td style="border-top:1px solid #D3D0C8;padding:8px 0;color:#5E5B55">Deliverables</td><td style="border-top:1px solid #D3D0C8;padding:8px 0">${x.deliverables.map(esc).join('<br>') || 'To be agreed'}</td></tr><tr><td style="border-top:1px solid #D3D0C8;padding:8px 0;color:#5E5B55">Activation access</td><td style="border-top:1px solid #D3D0C8;padding:8px 0">${esc(x.access || 'To be agreed')}</td></tr><tr><td style="border-top:1px solid #D3D0C8;padding:8px 0;color:#5E5B55">Content rights</td><td style="border-top:1px solid #D3D0C8;padding:8px 0">${esc(x.contentRights || 'To be agreed')}</td></tr><tr><td style="border-top:1px solid #D3D0C8;padding:8px 0;color:#5E5B55">Reporting</td><td style="border-top:1px solid #D3D0C8;padding:8px 0">Post-event report: samples, attributed scans, content delivered</td></tr></table>
  <p style="font-size:12px;color:#5E5B55">AFORCE is not affiliated with, sponsored or endorsed by the NFL or NBA. This proposal offers only rights AFORCE is contractually authorized to provide; venue, league and team rights are excluded unless separately confirmed in writing. Featured products: Watermelon Surge + Chlorella 11 oz drink and 20-count hydration sticks.</p>
  <p style="margin-top:28px;font-size:12px;letter-spacing:.08em">PAUSE · HYDRATE · <b style="color:#C1281B">LOCK-IN</b> · PERFORM — PERFORMANCE IS NON-NEGOTIABLE™</p></div>`;
}

let dlNS;
async function download(filename, data) {
  try {
    dlNS ??= window.claude?.use ? await window.claude.use('downloads') : null;
    if (dlNS) { await dlNS.save({ filename, data }); toast('Saved.'); return; }
  } catch (e) { if (e?.code === 'declined') return; }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = filename; a.click(); } catch { toast('Download unavailable here.'); }
}

// ── render loop & events ─────────────────────────────────────────────────
function renderLive() { const el = document.getElementById('live'); if (!UI.liveEv) return; el.hidden = false; el.innerHTML = liveHTML(UI.liveEv); }
function render() {
  if (!allowed(UI.route)) UI.route = ROUTES.flatMap(([, i]) => i).find(([, , p]) => can(p))?.[0] || 'pos';
  renderTop(); renderNav();
  document.getElementById('main').innerHTML = P_[UI.route]();
  if (UI.liveEv) renderLive();
  try { localStorage.setItem(KEY + ':ui', JSON.stringify({ ...UI, cart: [], receipt: null, lastInput: null })); } catch { /* ignore */ }
  if (location.hash.slice(1) !== UI.route) history.replaceState(null, '', '#' + UI.route);
}

document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) { UI.route = go.dataset.go; render(); window.scrollTo(0, 0); return; }
  const ev = e.target.closest('[data-ev]:not([data-a])');
  if (ev && ev.closest('#top')) { UI.event = ev.dataset.ev; render(); return; }
  const a = e.target.closest('[data-a]');
  if (a && H[a.dataset.a] && !(a.tagName === 'INPUT' && a.type === 'number')) { if (a.tagName === 'INPUT' && a.type === 'checkbox') e.preventDefault(); H[a.dataset.a](a.dataset, a); }
});
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-a][tabindex]')) { e.preventDefault(); H[e.target.dataset.a]?.(e.target.dataset, e.target); } if (e.key === 'Escape' && UI.liveEv) H.liveClose(); });
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'fFrom') { UI.from = t.value; render(); } else if (t.id === 'fTo') { UI.to = t.value; render(); } else if (t.id === 'fCat') { UI.cat = t.value; render(); } else if (t.id === 'fMem') { UI.member = t.value; render(); } else if (t.id === 'viewer') { UI.viewer = t.value; UI.cart = []; render(); } else if (t.id === 'rptDate') { UI.rptDate = t.value; render(); }
  else if (t.matches('input[type=number][data-a]')) H[t.dataset.a](t.dataset, t);
  else if (t.dataset.m) {
    const v = Number(t.value); if (!Number.isFinite(v) || v < 0) return toast('Enter a non-negative number.');
    const k = t.dataset.m;
    act('model.update', k, t.value, () => {
      if (k === 'price_can') S.catalog = A.withPrice(S.catalog, 'ws-rtd-can', Math.round(v * 100));
      else if (k === 'price_box') S.catalog = A.withPrice(S.catalog, 'ws-sticks-20', Math.round(v * 100));
      else if (k === 'landed_can') S.landed['ws-rtd-can'] = Math.round(v * 100);
      else if (k === 'landed_box') S.landed['ws-sticks-20'] = Math.round(v * 100);
      else if (k === 'staff' || k === 'fulfil') S.model[k] = Math.round(v * 100);
      else S.model[k] = v;
    });
  }
});
document.addEventListener('submit', (e) => {
  const f = e.target; e.preventDefault();
  if (f.dataset.form === 'dlg') { if (dlg()._save(new FormData(f)) !== false) dlg().close(); }
  if (f.dataset.form === 'lp') {
    const fd = new FormData(f); const s = S.sources.find((x) => x.code === UI.lpSrc) || S.sources[0];
    act('landing.simulated_visit', s.code, [...fd.keys()].join(','), () => {
      s.scans++; s.visits++;
      if (fd.get('email') || fd.get('sms')) { s.optIns++; S.leads[s.event]++; }
      if (fd.get('os')) { s.osRegs++; S.osRegs[s.event]++; }
      if (fd.get('buy')) { s.orders++; s.newCustomers++; s.revenueCents += S.catalog['ws-rtd-can'].priceCents; }
    });
    toast('Simulated visit recorded against ' + s.code + '. Consent captured only where boxes were ticked.');
  }
});
window.addEventListener('hashchange', () => { const r = location.hash.slice(1); if (P_[r] && r !== UI.route) { UI.route = r; render(); } });
{ const r = location.hash.slice(1); if (P_[r]) UI.route = r; }
render();
