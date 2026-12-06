/**
 * Event Activation — roles, permissions, attribution, consent, audit (PURE).
 */

export const ROLES = ['founder', 'revenue_lead', 'ops_manager', 'finance_admin', 'marketing', 'brand_ambassador', 'sales'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'dashboard.view', 'investors.view', 'investors.edit', 'sponsors.view', 'sponsors.edit',
  'inventory.view', 'inventory.edit', 'pos.sell', 'pos.refund', 'budget.view', 'budget.request',
  'budget.approve', 'pricing.edit', 'targets.edit', 'content.edit', 'content.publish_approve',
  'reports.export', 'customers.view_pii', 'schedule.edit', 'team.view', 'live.view', 'audit.view',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ALL = new Set<Permission>(PERMISSIONS);

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  founder: ALL,
  revenue_lead: new Set<Permission>([
    'dashboard.view', 'investors.view', 'sponsors.view', 'sponsors.edit', 'inventory.view', 'pos.sell',
    'pos.refund', 'budget.view', 'budget.request', 'reports.export', 'schedule.edit', 'team.view', 'live.view', 'content.edit',
  ]),
  ops_manager: new Set<Permission>([
    'dashboard.view', 'inventory.view', 'inventory.edit', 'pos.sell', 'pos.refund', 'budget.view', 'budget.request',
    'schedule.edit', 'team.view', 'live.view', 'reports.export',
  ]),
  finance_admin: new Set<Permission>([
    'dashboard.view', 'investors.view', 'sponsors.view', 'inventory.view', 'budget.view', 'budget.request',
    'budget.approve', 'reports.export', 'team.view', 'live.view', 'audit.view', 'pos.refund',
  ]),
  marketing: new Set<Permission>(['dashboard.view', 'content.edit', 'schedule.edit', 'team.view', 'live.view', 'inventory.view']),
  brand_ambassador: new Set<Permission>(['pos.sell', 'live.view', 'inventory.view']),
  sales: new Set<Permission>(['pos.sell', 'live.view', 'inventory.view']),
};

export function can(role: Role, p: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(p);
}

/** Fields that must never appear on a public / tablet "live" display. */
const PUBLIC_DENY = /investor|capital|raise|signed|received|salary|email|phone|customer_name|health|hydration_record/i;

export function publicSafe<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(obj)) if (!PUBLIC_DENY.test(k)) (out as Record<string, unknown>)[k] = obj[k];
  return out;
}

// ── Attribution ────────────────────────────────────────────────────────────

export type SourceType = 'event' | 'creator' | 'ambassador' | 'commercial_partner' | 'sponsor';

const PREFIX: Record<SourceType, string> = { event: 'EV', creator: 'CR', ambassador: 'BA', commercial_partner: 'CP', sponsor: 'SP' };

export function slug(s: string): string {
  return s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().toUpperCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 24);
}

export function attributionCode(event: 'sb-la' | 'nba-phx', type: SourceType, name: string): string {
  const ev = event === 'sb-la' ? 'LA27' : 'PHX27';
  return `${ev}-${PREFIX[type]}-${slug(name) || 'GENERAL'}`;
}

export function landingUrl(base: string, event: 'sb-la' | 'nba-phx', code: string): string {
  const root = base.replace(/\/+$/, '');
  const path = event === 'sb-la' ? 'lockin' : 'universal';
  const q: Array<[string, string]> = [
    ['src', code], ['utm_source', 'qr'], ['utm_medium', 'activation'],
    ['utm_campaign', event === 'sb-la' ? 'the-pause-la-2027' : 'the-pause-phx-2027'],
  ];
  return `${root}/${path}?${q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

export interface Funnel { scans: number; visits: number; optIns: number; orders: number; newCustomers: number; subs: number; osRegs: number; revenueCents: number }

export function funnelRates(f: Funnel) {
  const r = (a: number, b: number) => (b ? a / b : 0);
  return { visitRate: r(f.visits, f.scans), orderRate: r(f.orders, f.visits), optInRate: r(f.optIns, f.visits), osRate: r(f.osRegs, f.visits), revenuePerScan: r(f.revenueCents, f.scans) };
}

// ── Consent & post-event cadence ───────────────────────────────────────────

export interface Consent { email: boolean; sms: boolean; unsubscribedAt: string | null; consentText: string; at: string }

export const CADENCE = [
  { day: 0, title: 'Thank you + product information' },
  { day: 1, title: 'The AFORCE performance ritual' },
  { day: 3, title: 'AFORCE OS + the Watermelon Surge hydration experience' },
  { day: 7, title: 'Product education + approved customer offer' },
  { day: 14, title: 'Replenishment + subscription opportunity' },
  { day: 30, title: 'Retention + performance engagement' },
  { day: 60, title: 'Repeat purchase analysis (internal)', internal: true },
  { day: 90, title: 'Lifetime value + campaign assessment (internal)', internal: true },
] as const;

export function eligibleChannels(c: Consent | null): Array<'email' | 'sms'> {
  if (!c || c.unsubscribedAt) return [];
  const out: Array<'email' | 'sms'> = [];
  if (c.email) out.push('email');
  if (c.sms) out.push('sms');
  return out;
}

/** Sampling never requires marketing consent — always true by design. */
export function canReceiveSample(_c: Consent | null): true {
  return true;
}

// ── Audit log (append-only, hash-chained) ──────────────────────────────────

export interface AuditEntry { seq: number; at: string; actor: string; role: Role; action: string; target: string; detail: string; prev: string; hash: string }

/** FNV-1a 32-bit — tamper-evidence for the demo chain (server uses SHA-256). */
export function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export function appendAudit(log: readonly AuditEntry[], e: Omit<AuditEntry, 'seq' | 'prev' | 'hash'>): AuditEntry[] {
  const prev = log.length ? log[log.length - 1].hash : '00000000';
  const seq = log.length + 1;
  const hash = fnv(`${prev}|${seq}|${e.at}|${e.actor}|${e.role}|${e.action}|${e.target}|${e.detail}`);
  return [...log, { ...e, seq, prev, hash }];
}

export function verifyAudit(log: readonly AuditEntry[]): boolean {
  let prev = '00000000';
  for (const e of log) {
    if (e.prev !== prev) return false;
    if (fnv(`${prev}|${e.seq}|${e.at}|${e.actor}|${e.role}|${e.action}|${e.target}|${e.detail}`) !== e.hash) return false;
    prev = e.hash;
  }
  return true;
}

// ── CSV ────────────────────────────────────────────────────────────────────

export function toCSV(rows: ReadonlyArray<Record<string, string | number | boolean | null>>): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // CSV/formula-injection guard
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}
