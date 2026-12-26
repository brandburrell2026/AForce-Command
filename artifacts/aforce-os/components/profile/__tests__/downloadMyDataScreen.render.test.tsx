// @vitest-environment happy-dom
/**
 * The "Download my data" screen: it explains before it prepares, runs once,
 * and never says a file was prepared unless the export returned
 * `handed_over`.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../../locales/en.json';

const COPY = (en as { profile: { download_data: Record<string, string> } }).profile.download_data;
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const leaf = key.replace('profile.download_data.', '');
      const value = COPY[leaf];
      if (value === undefined) throw new Error(`missing copy ${key}`);
      return value;
    },
  }),
}));

vi.mock('@/lib/apiBase', () => ({ API_BASE: 'http://api.test/api' }));
vi.mock('@/services/authToken', () => ({ getAuthHeaders: async () => ({}) }));

import { DownloadMyDataScreen } from '../DownloadMyDataScreen';
import type { DownloadOutcome } from '@/services/accountExportFile';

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
});
const by = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const text = () => host.textContent ?? '';

async function mount(onConfirm: () => Promise<DownloadOutcome>, onClose = vi.fn()) {
  await act(async () => {
    root.render(<DownloadMyDataScreen onConfirm={onConfirm} onClose={onClose} />);
  });
  return { onClose };
}
const press = async (id: string) => {
  await act(async () => {
    by(id)!.click();
  });
};

describe('DownloadMyDataScreen: before anything is prepared', () => {
  it('says what the file holds, what is never in it, and that it is private', async () => {
    const onConfirm = vi.fn(async (): Promise<DownloadOutcome> => ({ kind: 'handed_over' }));
    await mount(onConfirm);
    for (const key of ['title', 'body', 'includes', 'left_out', 'private_title', 'private_body', 'confirm_button', 'cancel']) {
      expect(text(), key).toContain(COPY[key]);
    }
    expect(by('download-data-private')).not.toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(text()).not.toContain(COPY['result_handed_over_title']);
  });

  it('leaving prepares nothing', async () => {
    const onConfirm = vi.fn(async (): Promise<DownloadOutcome> => ({ kind: 'handed_over' }));
    const { onClose } = await mount(onConfirm);
    await press('download-data-cancel');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('DownloadMyDataScreen: preparing', () => {
  it('runs once however many times the button is pressed, and cannot be left mid-way', async () => {
    let finish: (o: DownloadOutcome) => void = () => undefined;
    const onConfirm = vi.fn(() => new Promise<DownloadOutcome>((r) => (finish = r)));
    const { onClose } = await mount(onConfirm);
    await press('download-data-confirm');
    await press('download-data-confirm');
    await press('download-data-confirm');
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(text()).toContain(COPY['working']);
    expect(text()).not.toContain(COPY['result_handed_over_title']);
    await press('download-data-cancel');
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finish({ kind: 'handed_over' }));
    expect(text()).toContain(COPY['result_handed_over_title']);
  });
});

describe('DownloadMyDataScreen: every outcome says only what happened', () => {
  const cases: Array<[DownloadOutcome['kind'], string, boolean]> = [
    ['handed_over', 'result_handed_over_body', false],
    ['cannot_share', 'result_cannot_share', false],
    ['unavailable', 'result_unavailable', false],
    ['rate_limited', 'result_rate_limited', false],
    ['signed_out', 'result_signed_out', false],
    ['failed', 'result_failed', true],
    ['share_failed', 'result_share_failed', true],
    ['cleanup_failed', 'result_cleanup_failed', false],
  ];
  for (const [kind, copy, retry] of cases) {
    it(`${kind}`, async () => {
      await mount(async () => ({ kind }));
      await press('download-data-confirm');
      expect(by('download-data-result')!.textContent).toBe(COPY[copy]);
      expect(by('download-data-retry') !== null).toBe(retry);
      expect(by('download-data-done')).not.toBeNull();
      // "Your file was prepared" appears for a real hand-over and nothing else.
      expect(text().includes(COPY['result_handed_over_title']!)).toBe(kind === 'handed_over');
    });
  }

  it('a failure offers another try, which runs the export again', async () => {
    const outcomes: DownloadOutcome[] = [{ kind: 'failed' }, { kind: 'handed_over' }];
    const onConfirm = vi.fn(async () => outcomes.shift()!);
    await mount(onConfirm);
    await press('download-data-confirm');
    expect(by('download-data-result')!.textContent).toBe(COPY['result_failed']);
    await press('download-data-retry');
    expect(onConfirm).toHaveBeenCalledTimes(2);
    expect(text()).toContain(COPY['result_handed_over_title']);
  });

  it('an export that throws is shown as "no file", never as prepared', async () => {
    await mount(async () => {
      throw new Error('unexpected');
    });
    await press('download-data-confirm');
    expect(by('download-data-result')!.textContent).toBe(COPY['result_failed']);
  });

  it('OK closes the screen', async () => {
    const { onClose } = await mount(async () => ({ kind: 'handed_over' }));
    await press('download-data-confirm');
    await press('download-data-done');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
