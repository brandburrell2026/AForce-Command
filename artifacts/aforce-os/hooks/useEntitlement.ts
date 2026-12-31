/**
 * useEntitlement — pulls the server-authoritative plan id for the
 * signed-in user from `/api/entitlement` and reflects it onto the
 * client-side subscription store.
 *
 * The server (Stripe webhook) is the source of truth for `planId` /
 * `subscriptionStatus`; the client cache in AsyncStorage is kept around
 * for instant UI on cold-start but gets overwritten as soon as this
 * hook lands a response.
 *
 * Fetching is deferred until Clerk reports `isSignedIn === true` so we
 * don't waste a round-trip on the public auth screens. Refetch on
 * focus + every 60s keeps a recently-upgraded plan reflected in the
 * UI without forcing the user to restart the app.
 */

import React from 'react';
import { API_BASE } from '@/lib/apiBase';
import { AppState } from 'react-native';
import { useAuth } from '@clerk/expo';

import { useAppStore } from '@/store/useAppStore';
import { getAuthHeaders } from '@/services/authToken';
import { getAuthSessionEpoch } from '@/services/authSessionEpoch';
import {
  applyEntitlement,
  createEntitlementRequestLedger,
  noteServerEntitlementApplied,
  sameEntitlement,
  type EntitlementResponse,
} from '@/services/entitlementSync';

// Wave-3 PR1: canonical resolver (lib/apiBase) — was one of five copies.
const ENTITLEMENT_URL = `${API_BASE}/entitlement`;
const REFETCH_INTERVAL_MS = 60_000;

// Module-level handle so non-hook callers (e.g. the Recovery+ paywall
// after a Stripe Checkout browser session closes) can request an
// immediate entitlement refresh without waiting for the next 60s tick.
//
// RESTORE-ERROR TRUTHFULNESS (founder-authorized): this used to resolve
// void unconditionally — a failed fetch, a rejected response, and even
// "no hook mounted at all" were indistinguishable from success, so the
// Restore Purchases control's error branch was DEAD CODE and an offline
// member was told "Plan re-synced from your account" when nothing was
// fetched. The promise now reports the outcome: `true` only when the
// server's entitlement was actually fetched and applied/confirmed
// current by this call; `false` when nothing was re-synced (signed out,
// HTTP failure, network failure, or no mounted hook to refresh through).
// Background callers (interval / foreground / initial) ignore the value.
let activeRefresh: (() => Promise<boolean>) | null = null;
export function refreshEntitlement(): Promise<boolean> {
  // No mounted hook = nothing was re-synced. Never report success here.
  return activeRefresh ? activeRefresh() : Promise.resolve(false);
}

export function useEntitlement(): void {
  // Safe: this hook is only ever rendered inside <ClerkProvider> via
  // ClerkAuthBridge in app/_layout.tsx.
  const auth = useAuth();
  const { state, setSubscription } = useAppStore();
  const isSignedIn = auth?.isSignedIn ?? false;
  const subscriptionRef = React.useRef(state.subscription);
  React.useEffect(() => { subscriptionRef.current = state.subscription; }, [state.subscription]);

  // Orders answers and ties each one to the session that asked for it: a
  // foreground wake can race a 60s tick, and a sign-out or account switch
  // can happen while a request is away.
  const ledgerRef = React.useRef(createEntitlementRequestLedger());

  // Returns whether this call actually re-synced against the server:
  // `true` = the entitlement was fetched and applied (or confirmed
  // already-current, or a later request's answer was already applied —
  // the state is fresh either way); `false` = nothing was re-synced
  // (signed out / no session token / HTTP failure / network failure / the
  // session changed before the answer came back). Background callers
  // ignore the value; the Restore Purchases control must not.
  const refresh = React.useCallback(async (): Promise<boolean> => {
    if (!isSignedIn) return false;
    const ticket = ledgerRef.current.begin();
    try {
      const headers = await getAuthHeaders();
      // No token means there is no member to ask on behalf of. Sent anyway,
      // a non-production server answers for its demo user, and that answer
      // was applied to whoever was signed in.
      if (!headers['Authorization']) return false;
      // The token lookup can itself outlive the session.
      if (ticket.epoch !== getAuthSessionEpoch()) return false;
      const res = await fetch(ENTITLEMENT_URL, { headers });
      if (!res.ok) return false;
      const data = (await res.json()) as EntitlementResponse;
      const verdict = ledgerRef.current.settle(ticket);
      // The member signed out or changed while this was away: the answer
      // describes someone else's plan. Drop it; nothing was re-synced.
      if (verdict === 'stale_session') return false;
      // A later request has already been applied, so the store is fresher.
      if (verdict === 'superseded') return true;
      noteServerEntitlementApplied(ticket.epoch);
      const next = applyEntitlement(subscriptionRef.current, data);
      // Avoid a needless dispatch if nothing a member sees changed.
      if (sameEntitlement(subscriptionRef.current, next)) return true; // fetched and confirmed current
      setSubscription(next);
      return true;
    } catch {
      // Network errors stay silent for background refreshes — the cached
      // subscription remains — but the outcome is reported truthfully.
      return false;
    }
  }, [isSignedIn, setSubscription]);

  // Publish the latest `refresh` to module scope so external callers
  // (RecoveryModePaywall, profile.tsx) can trigger an immediate refetch.
  React.useEffect(() => {
    activeRefresh = refresh;
    return () => {
      if (activeRefresh === refresh) activeRefresh = null;
    };
  }, [refresh]);

  // Initial fetch + interval poll while the app is foregrounded.
  React.useEffect(() => {
    if (!isSignedIn) return;
    refresh();
    const id = setInterval(refresh, REFETCH_INTERVAL_MS);
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') refresh();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [isSignedIn, refresh]);
}
