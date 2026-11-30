// @vitest-environment happy-dom
/**
 * The account-deletion confirm screen (D6): the red button works only after
 * the member types DELETE, runs once, and the screen never says "deleted"
 * unless the deletion returned `deleted`.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../../locales/en.json';

const COPY = (en as { profile: { delete_account: Record<string, string> } }).profile.delete_account;
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const leaf = key.replace('profile.delete_account.', '');
      const value = COPY[leaf];
      if (value === undefined) throw new Error(`missing copy ${key}`);
      return value;
    },
  }),
}));

vi.mock('@/lib/apiBase', () => ({ API_BASE: 'http://api.test/api' }));
vi.mock('@/services/authToken', () => ({ getAuthHeaders: async () => ({}) }));

import { DeleteAccountScreen } from '../DeleteAccountScreen';
import type { AccountDeletionOutcome, AccountDeletionPreview } from '@/services/accountDeletion';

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

const PLAIN: AccountDeletionPreview = { available: true, stripeSubscriptionActive: false, shopifySubscriptionActive: false };

function render(opts: { preview?: AccountDeletionPreview; outcome?: AccountDeletionOutcome | (() => Promise<AccountDeletionOutcome>) } = {}) {
  const calls = { confirm: 0, cancel: 0, deleted: 0, signOut: 0 };
  const onConfirm = async () => {
    calls.confirm += 1;
    const o = opts.outcome ?? { kind: 'deleted', subscriptionCancelled: false, shopifySubscriptionActive: false };
    return typeof o === 'function' ? o() : o;
  };
  act(() =>
    root.render(
      <DeleteAccountScreen
        preview={opts.preview ?? PLAIN}
        onConfirm={onConfirm}
        onCancel={() => (calls.cancel += 1)}
        onDeleted={() => (calls.deleted += 1)}
        onSignOut={() => (calls.signOut += 1)}
      />,
    ),
  );
  return calls;
}

function type(value: string) {
  const input = by('delete-account-input') as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function tapConfirm() {
  await act(async () => {
    by('delete-account-confirm')!.click();
    await Promise.resolve();
  });
}

describe('before confirming', () => {
  it('says exactly what is deleted, what is kept, and that it cannot be undone', () => {
    render();
    expect(text()).toContain(COPY['body']);
    expect(text()).toContain("It can't be undone.");
    expect(text()).toContain(COPY['kept']);
    expect(by('delete-account-stripe')).toBeNull();
    expect(by('delete-account-shopify')).toBeNull();
  });

  it('names the Stripe cancellation and the Shopify step only when they apply', () => {
    render({ preview: { available: true, stripeSubscriptionActive: true, shopifySubscriptionActive: true } });
    expect(by('delete-account-stripe')!.textContent).toBe(COPY['stripe_active']);
    expect(by('delete-account-shopify')!.textContent).toContain(COPY['shopify_body']);
  });

  it('the red button does nothing until DELETE is typed exactly', async () => {
    const calls = render();
    for (const attempt of ['', 'delete', 'DELET', 'DELETE NOW']) {
      type(attempt);
      expect(by('delete-account-confirm')!.getAttribute('aria-disabled'), attempt).toBe('true');
      await tapConfirm();
    }
    expect(calls.confirm).toBe(0);
    type('DELETE');
    expect(by('delete-account-confirm')!.getAttribute('aria-disabled')).not.toBe('true');
  });

  it('has labels for VoiceOver and TalkBack', () => {
    render();
    expect(by('delete-account-input')!.getAttribute('aria-label')).toBe(COPY['input_a11y']);
    expect(by('delete-account-confirm')!.getAttribute('aria-label')).toBe(COPY['confirm_button']);
    expect(by('delete-account-cancel')!.getAttribute('aria-label')).toBe(COPY['cancel']);
    expect(host.querySelector('[role="heading"]')!.textContent).toBe(COPY['title']);
  });

  it('Cancel leaves without deleting', () => {
    const calls = render();
    act(() => by('delete-account-cancel')!.click());
    expect(calls).toEqual({ confirm: 0, cancel: 1, deleted: 0, signOut: 0 });
  });
});

describe('after confirming', () => {
  it('runs once even with a second tap while working', async () => {
    let release!: (o: AccountDeletionOutcome) => void;
    const calls = render({ outcome: () => new Promise((r) => (release = r)) });
    type('DELETE');
    await tapConfirm();
    await tapConfirm();
    expect(calls.confirm).toBe(1);
    expect(text()).toContain(COPY['working']);
    await act(async () => release({ kind: 'deleted', subscriptionCancelled: false, shopifySubscriptionActive: false }));
    expect(by('delete-account-result-title')!.textContent).toBe(COPY['result_deleted_title']);
  });

  it('on success says deleted, and OK signs out', async () => {
    const calls = render({ outcome: { kind: 'deleted', subscriptionCancelled: true, shopifySubscriptionActive: true } });
    type('DELETE');
    await tapConfirm();
    expect(text()).toContain(COPY['result_deleted_title']);
    expect(by('delete-account-result-shopify')!.textContent).toBe(COPY['result_deleted_shopify']);
    act(() => by('delete-account-done')!.click());
    expect(calls.deleted).toBe(1);
  });

  const partials: Array<[AccountDeletionOutcome, string]> = [
    [{ kind: 'nothing_deleted' }, 'result_nothing'],
    [{ kind: 'subscription_cancelled_data_kept' }, 'result_sub_kept'],
    [{ kind: 'data_deleted_signin_kept', shopifySubscriptionActive: false }, 'result_signin_kept'],
    [{ kind: 'unavailable' }, 'result_unavailable'],
  ];
  for (const [outcome, key] of partials) {
    it(`${outcome.kind}: says exactly that, and never "Your account is deleted"`, async () => {
      render({ outcome });
      type('DELETE');
      await tapConfirm();
      expect(by('delete-account-result')!.textContent).toBe(COPY[key]);
      expect(text()).not.toContain(COPY['result_deleted_title']);
    });
  }

  it('Try again runs the deletion again; a retry can finish it', async () => {
    let n = 0;
    const calls = render({
      outcome: async () =>
        ++n === 1
          ? { kind: 'data_deleted_signin_kept', shopifySubscriptionActive: false }
          : { kind: 'deleted', subscriptionCancelled: false, shopifySubscriptionActive: false },
    });
    type('DELETE');
    await tapConfirm();
    await act(async () => {
      by('delete-account-retry')!.click();
      await Promise.resolve();
    });
    expect(calls.confirm).toBe(2);
    expect(text()).toContain(COPY['result_deleted_title']);
  });

  it('a throw from the deletion reads as nothing deleted', async () => {
    render({ outcome: async () => { throw new Error('boom'); } });
    type('DELETE');
    await tapConfirm();
    expect(by('delete-account-result')!.textContent).toBe(COPY['result_nothing']);
  });
});
