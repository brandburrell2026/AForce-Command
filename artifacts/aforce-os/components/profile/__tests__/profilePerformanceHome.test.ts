/**
 * Performance section of Profile, laid out as the approved prototype: the
 * status line and a short list whose rows open named views. Nothing that used
 * to sit on the section may become unreachable.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*$/gm, '');
const home = strip(read('PerformanceHome.tsx'));
const shell = strip(read('ProfileScreenV2.tsx'));
const pane = strip(read('panes/PerformancePane.tsx'));

function paneReturn(): string[] {
  const fn = pane.indexOf('export function renderPerformanceSections(');
  const start = pane.indexOf('return [', fn);
  return pane.slice(start + 8, pane.indexOf(']', start)).split(',').map((x) => x.trim()).filter(Boolean);
}
function sectionOrder(): string[] {
  const start = pane.indexOf('export const PERFORMANCE_SECTION_ORDER = [');
  return [...pane.slice(start, pane.indexOf('] as const', start)).matchAll(/'(\w+)'/g)].map((m) => m[1]);
}
function viewBlocks(): Record<string, string[]> {
  const start = home.indexOf('export const PERFORMANCE_VIEW_BLOCKS');
  const body = home.slice(home.indexOf('{', home.indexOf('=', start)), home.indexOf('};', start));
  return Object.fromEntries(
    [...body.matchAll(/(\w+):\s*\[([^\]]*)\]/g)].map(([, view, list]) => [view, [...list.matchAll(/'(\w+)'/g)].map((m) => m[1])]),
  );
}

describe('Performance blocks keep a home', () => {
  it('the declared order is exactly what the pane returns', () => {
    expect(sectionOrder()).toEqual(paneReturn());
    expect(sectionOrder()).toHaveLength(2);
  });

  it('every block is filed under exactly one view, and every view opens from the list', () => {
    const views = viewBlocks();
    expect(Object.values(views).flat().sort()).toEqual([...sectionOrder()].sort());
    for (const view of Object.keys(views)) expect(home).toContain(`onOpen('${view}')`);
  });
});

describe('Performance on the one-page Profile (v7.1 S3, 2026-11-29)', () => {
  it('places both Performance blocks on the page; the Performance list itself is not drawn', () => {
    const order = strip(read('profilePageOrder.ts'));
    for (const name of ['performanceProfileBlock', 'protocolToolsCard']) expect(order.match(new RegExp(`'${name}'`, 'g')), name).toHaveLength(1);
    expect(shell).not.toContain('<PerformanceHome');
  });
});

describe('Performance list shows only what is real', () => {
  it('has the status line, the privacy note and the rows', () => {
    expect(home).toContain('homeStatusLine(');
    expect(home).toContain('Private. No counts, no streaks.');
    for (const title of ['What AFORCE remembers', 'How AFORCE works', 'Modes and checks']) {
      expect(home).toContain(`title="${title}"`);
    }
  });

  it('draws no Moments gallery and claims no lessons or learning', () => {
    expect(home).not.toMatch(/Your Moments|Moment Card|lesson|Learning o[nf]|30 seconds/);
  });
});
