/** Integer-cent money helpers (PURE). Never use floats for stored money. */

export function cents(dollars: number): number {
  return Math.round(dollars * 100);
}

/** Basis-point rate applied to cents, rounded half-up to the cent. */
export function applyBps(amountCents: number, bps: number): number {
  return Math.round((amountCents * bps) / 10_000);
}

export function fmtUSD(c: number, opts: { compact?: boolean } = {}): string {
  const d = c / 100;
  if (opts.compact && Math.abs(d) >= 1000) {
    const k = Math.abs(d) >= 1_000_000 ? `${(d / 1_000_000).toFixed(2)}M` : `${(d / 1000).toFixed(1)}K`;
    return `$${k}`;
  }
  return d.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function pct(n: number, d: number): number {
  return d === 0 ? 0 : n / d;
}
