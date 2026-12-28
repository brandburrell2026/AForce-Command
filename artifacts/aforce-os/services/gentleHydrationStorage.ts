/**
 * Device-only storage for Gentle Hydration. Never uses a non-secure fallback.
 *
 * Beta Sprint 004 — the preference is one member's, not the phone's. It used
 * to sit under a single key, so on a shared phone the next person inherited
 * the last member's setting (which can reflect a medication context). In a
 * build that keeps storage per member the key now carries the member, and
 * with nobody signed in, or while identity is not established, nothing is
 * read and nothing is written. A build without per-member storage keeps the
 * one key exactly as before.
 */
import * as SecureStore from "expo-secure-store";
import { getUserScopeGeneration, resolveNamespace } from "./userScope";

/** Exported for account deletion (`services/localAccountWipe.ts`). */
export const GENTLE_HYDRATION_KEY = "aforce.gentleHydrationMode.v2";
const DEVICE_ONLY_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/** The member's key, the shared key when storage is not per member, or none. */
export function gentleHydrationKey(): string | null {
  const ns = resolveNamespace();
  if (ns.kind === "legacy-global") return GENTLE_HYDRATION_KEY;
  if (ns.kind !== "member") return null;
  // SecureStore keys allow [A-Za-z0-9._-] only.
  return `${GENTLE_HYDRATION_KEY}.${ns.suffix.replace(/[^A-Za-z0-9._-]/g, "_")}`;
}

export const gentleHydrationStorage = {
  async getItem(): Promise<string | null> {
    const key = gentleHydrationKey();
    if (key === null) return null;
    const generation = getUserScopeGeneration();
    const value = await SecureStore.getItemAsync(key, DEVICE_ONLY_OPTIONS);
    // The member changed while the read was out: this is not theirs.
    return generation === getUserScopeGeneration() ? value : null;
  },
  async setItem(value: string): Promise<void> {
    const key = gentleHydrationKey();
    if (key === null) return;
    await SecureStore.setItemAsync(key, value, DEVICE_ONLY_OPTIONS);
  },
  async removeItem(): Promise<void> {
    const key = gentleHydrationKey();
    if (key === null) return;
    await SecureStore.deleteItemAsync(key, DEVICE_ONLY_OPTIONS);
  },
};
