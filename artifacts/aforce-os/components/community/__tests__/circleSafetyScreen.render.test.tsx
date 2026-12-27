// @vitest-environment happy-dom
/**
 * The "Block or report" screen (SS-08): it asks before it blocks, it says
 * "is blocked" or "Report sent" only when the request returned `done`, and a
 * report never blocks by itself.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../../locales/en.json';

const COPY = (en as unknown as { community: { safety: Record<string, string> } }).community.safety;
const say = (key: string, who = 'Jordan') => COPY[key]!.replace(/\{\{who\}\}/g, who);
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: { who?: string }) => {
      const value = COPY[key.replace('community.safety.', '')];
      if (value === undefined) throw new Error(`missing copy ${key}`);
      return value.replace(/\{\{who\}\}/g, vars?.who ?? '');
    },
  }),
}));
vi.mock('@/lib/apiBase', () => ({ API_BASE: 'http://api.test/api' }));
vi.mock('@/services/authToken', () => ({ getAuthHeaders: async () => ({}) }));

import { CircleSafetyScreen } from '../CircleSafetyScreen';
import type { CircleSafetyOutcome } from '@/services/circleSafetyService';

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
const by = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const text = () => host.textContent ?? '';
const press = async (id: string) => {
  expect(by(id), id).not.toBeNull();
  await act(async () => {
    by(id)!.click();
  });
};
const type = async (id: string, value: string) => {
  const field = by(id) as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  });
};
const DONE: CircleSafetyOutcome = { kind: 'done' };

async function mount(
  over: Partial<{ onBlock: () => Promise<CircleSafetyOutcome>; onReport: (r: string, d: string) => Promise<CircleSafetyOutcome>; onClose: () => void }> = {},
) {
  const onBlock = vi.fn(over.onBlock ?? (async () => DONE));
  const onReport = vi.fn(over.onReport ?? (async () => DONE));
  const onClose = vi.fn(over.onClose ?? (() => undefined));
  await act(async () => {
    root.render(<CircleSafetyScreen who="Jordan" onBlock={onBlock} onReport={onReport} onClose={onClose} />);
  });
  return { onBlock, onReport, onClose };
}

describe('the first step', () => {
  it('offers the two choices by name and does nothing yet', async () => {
    const { onBlock, onReport } = await mount();
    for (const key of ['title', 'block_option', 'block_option_sub', 'report_option', 'report_option_sub'])
      expect(text(), key).toContain(say(key));
    expect(onBlock).not.toHaveBeenCalled();
    expect(onReport).not.toHaveBeenCalled();
  });

  it('Back leaves without doing anything', async () => {
    const { onBlock, onReport, onClose } = await mount();
    await press('circle-safety-back');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onBlock).not.toHaveBeenCalled();
    expect(onReport).not.toHaveBeenCalled();
  });
});

describe('blocking', () => {
  it('asks first, in the prototype\'s words, and Cancel blocks nobody', async () => {
    const { onBlock } = await mount();
    await press('circle-safety-block');
    expect(text()).toContain(say('block_confirm_title'));
    expect(text()).toContain(say('block_confirm_body'));
    expect(text()).toContain("Jordan isn't notified.");
    expect(onBlock).not.toHaveBeenCalled();
    await press('circle-safety-cancel');
    expect(text()).toContain(say('title'));
    expect(onBlock).not.toHaveBeenCalled();
  });

  it('says "is blocked" only after the block returned done', async () => {
    let finish!: (outcome: CircleSafetyOutcome) => void;
    const { onBlock, onClose } = await mount({ onBlock: () => new Promise((done) => { finish = done; }) });
    await press('circle-safety-block');
    await press('circle-safety-block-confirm');
    expect(onBlock).toHaveBeenCalledTimes(1);
    expect(text()).toContain(say('blocking'));
    expect(text()).not.toContain(say('blocked_title'));
    await act(async () => finish(DONE));
    expect(by('circle-safety-blocked')!.textContent).toBe(say('blocked_title'));
    expect(text()).toContain(say('blocked_body'));
    await press('circle-safety-done');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a second tap while it is going out sends one block', async () => {
    let finish!: (outcome: CircleSafetyOutcome) => void;
    const { onBlock } = await mount({ onBlock: () => new Promise((done) => { finish = done; }) });
    await press('circle-safety-block');
    await act(async () => {
      by('circle-safety-block-confirm')!.click();
      by('circle-safety-block-confirm')!.click();
    });
    await press('circle-safety-block-confirm');
    expect(onBlock).toHaveBeenCalledTimes(1);
    await act(async () => finish(DONE));
  });

  it('offers no Undo once blocked', async () => {
    await mount();
    await press('circle-safety-block');
    await press('circle-safety-block-confirm');
    expect(text().toLowerCase()).not.toContain('undo');
    expect(host.querySelectorAll('[role="button"]')).toHaveLength(1);
  });

  it.each([
    ['unavailable', 'error_unavailable'],
    ['not_in_circle', 'error_not_in_circle'],
    ['slow_down', 'error_slow_down'],
    ['signed_out', 'error_signed_out'],
    ['failed', 'error_failed'],
  ] as const)('a block that came back %s says so and never says blocked', async (kind, key) => {
    const { onBlock } = await mount({ onBlock: async () => ({ kind }) });
    await press('circle-safety-block');
    await press('circle-safety-block-confirm');
    expect(by('circle-safety-problem')!.textContent).toBe(say(key));
    expect(by('circle-safety-blocked')).toBeNull();
    expect(text()).not.toContain(say('blocked_title'));
    // Still on the question, and it can be tried again.
    await press('circle-safety-block-confirm');
    expect(onBlock).toHaveBeenCalledTimes(2);
  });

  it('a block that throws is a failure, not a block', async () => {
    await mount({ onBlock: async () => { throw new Error('boom'); } });
    await press('circle-safety-block');
    await press('circle-safety-block-confirm');
    expect(by('circle-safety-problem')!.textContent).toBe(say('error_failed'));
    expect(by('circle-safety-blocked')).toBeNull();
  });
});

describe('reporting', () => {
  it('lists the four reasons and cannot be sent without one', async () => {
    const { onReport } = await mount();
    await press('circle-safety-report');
    expect(text()).toContain(say('report_title'));
    expect(text()).toContain(say('report_question'));
    const reasons = Array.from(host.querySelectorAll('[role="radio"]')).map((el) => el.textContent);
    expect(reasons).toEqual(['Unwanted invites', 'Harassment or pressure', 'Pretending to be someone', 'Something else']);
    expect(text()).toContain(say('report_note'));
    expect(by('circle-safety-report-submit')!.getAttribute('aria-disabled')).toBe('true');
    await press('circle-safety-report-submit');
    expect(onReport).not.toHaveBeenCalled();
  });

  it('sends the chosen reason and the words, and marks the choice', async () => {
    const { onReport } = await mount();
    await press('circle-safety-report');
    await press('circle-safety-reason-harassment');
    expect(by('circle-safety-reason-harassment')!.getAttribute('aria-checked')).toBe('true');
    expect(by('circle-safety-reason-other')!.getAttribute('aria-checked')).toBe('false');
    await type('circle-safety-details', 'Keeps sending invites after I said no.');
    await press('circle-safety-report-submit');
    expect(onReport).toHaveBeenCalledTimes(1);
    expect(onReport).toHaveBeenCalledWith('harassment', 'Keeps sending invites after I said no.');
  });

  it('says "Report sent" only after the report returned done', async () => {
    let finish!: (outcome: CircleSafetyOutcome) => void;
    await mount({ onReport: () => new Promise((done) => { finish = done; }) });
    await press('circle-safety-report');
    await press('circle-safety-reason-other');
    await press('circle-safety-report-submit');
    expect(text()).toContain(say('sending'));
    expect(text()).not.toContain(say('reported_title'));
    await act(async () => finish(DONE));
    expect(by('circle-safety-reported')!.textContent).toBe(say('reported_title'));
    expect(text()).toContain(say('reported_body'));
  });

  it('a second tap while it is going out sends one report', async () => {
    let finish!: (outcome: CircleSafetyOutcome) => void;
    const { onReport } = await mount({ onReport: () => new Promise((done) => { finish = done; }) });
    await press('circle-safety-report');
    await press('circle-safety-reason-other');
    await act(async () => {
      by('circle-safety-report-submit')!.click();
      by('circle-safety-report-submit')!.click();
    });
    expect(onReport).toHaveBeenCalledTimes(1);
    await act(async () => finish(DONE));
  });

  it('a report does not block; "Also block" asks first', async () => {
    const { onBlock, onReport } = await mount();
    await press('circle-safety-report');
    await press('circle-safety-reason-unwanted_invites');
    await press('circle-safety-report-submit');
    expect(onReport).toHaveBeenCalledTimes(1);
    expect(onBlock).not.toHaveBeenCalled();
    expect(by('circle-safety-also-block')!.textContent).toBe(say('also_block'));
    await press('circle-safety-also-block');
    expect(text()).toContain(say('block_confirm_title'));
    expect(onBlock).not.toHaveBeenCalled();
    await press('circle-safety-block-confirm');
    expect(onBlock).toHaveBeenCalledTimes(1);
    expect(by('circle-safety-blocked')).not.toBeNull();
  });

  it.each([
    ['limit', 'error_limit'],
    ['not_in_circle', 'error_not_in_circle'],
    ['failed', 'error_failed'],
  ] as const)('a report that came back %s says so, keeps the words, and never says sent', async (kind, key) => {
    await mount({ onReport: async () => ({ kind }) });
    await press('circle-safety-report');
    await press('circle-safety-reason-impersonation');
    await type('circle-safety-details', 'Using my name.');
    await press('circle-safety-report-submit');
    expect(by('circle-safety-problem')!.textContent).toBe(say(key));
    expect(by('circle-safety-reported')).toBeNull();
    expect((by('circle-safety-details') as HTMLTextAreaElement).value).toBe('Using my name.');
    expect(by('circle-safety-reason-impersonation')!.getAttribute('aria-checked')).toBe('true');
  });

  it('Cancel goes back without sending, and the problem line does not follow', async () => {
    const { onReport } = await mount({ onReport: async () => ({ kind: 'failed' }) });
    await press('circle-safety-report');
    await press('circle-safety-reason-other');
    await press('circle-safety-report-submit');
    expect(by('circle-safety-problem')).not.toBeNull();
    await press('circle-safety-cancel');
    expect(text()).toContain(say('title'));
    expect(by('circle-safety-problem')).toBeNull();
    expect(onReport).toHaveBeenCalledTimes(1);
    // Nor to the next step: a failed report says nothing about a block.
    await press('circle-safety-block');
    expect(text()).toContain(say('block_confirm_title'));
    expect(by('circle-safety-problem')).toBeNull();
    await press('circle-safety-cancel');
    await press('circle-safety-report');
    expect(by('circle-safety-problem')).toBeNull();
  });
});

describe('what the screen never shows', () => {
  it('names only the person it was opened for, and no score or state', async () => {
    await mount();
    for (const step of ['circle-safety-block', 'circle-safety-cancel', 'circle-safety-report']) await press(step);
    expect(text()).not.toMatch(/HydroState|score|streak|rank|Peak|Depleted/i);
  });
});
