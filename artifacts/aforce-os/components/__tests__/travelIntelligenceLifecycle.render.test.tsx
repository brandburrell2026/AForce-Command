// @vitest-environment happy-dom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
const m = vi.hoisted(() => ({
  owner: "A" as string | null,
  listener: null as null | ((r: any) => void),
  push: vi.fn(),
  remove: vi.fn(),
  clear: vi.fn(),
  refetch: vi.fn(),
  reconcile: vi.fn(async () => {}),
  drop: vi.fn(),
}));
vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  AppState: {
    currentState: "active",
    addEventListener: () => ({ remove() {} }),
  },
}));
vi.mock("@clerk/expo", () => ({
  useAuth: () => ({
    userId: m.owner,
    getToken: async () => "synthetic-session",
  }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ removeQueries: m.drop }),
}));
vi.mock("expo-router", () => ({ useRouter: () => ({ push: m.push }) }));
vi.mock("@/hooks/useTravelIntelligence", () => ({
  useTravelIntelligence: () => ({
    owner: m.owner,
    query: {
      data: { trips: [], sync: false, reminders: false },
      refetch: m.refetch,
    },
    sync: async () => {},
  }),
}));
vi.mock("@/services/travel/intelligenceNotifications", () => ({
  travelDeviceId: async () => "phone",
  travelOwnerHash: async (owner: string) => `hash-${owner}`,
}));
// Stand-ins for the digests: an alert is "for" a member when its binding names
// them, and points at a leg when its ref names that trip and leg. The real
// digest rules are tested in services/travel/__tests__/alertBinding.test.ts.
vi.mock("@/services/travel/alertBindingRuntime", () => ({
  isTravelAlertForMember: async (d: any, owner: string | null) =>
    d?.v === 3 && d.binding === `binding-${owner}`,
  travelAlertPointsAtLeg: async (
    d: any,
    legs: Array<{ tripId: string; legId: string }>,
  ) => legs.some((l) => d?.ref === `ref-${l.tripId}-${l.legId}`),
}));
vi.mock("@/services/travel/intelligenceReminders", () => ({
  reconcileIntelligenceReminders: m.reconcile,
}));
vi.mock("expo-notifications", () => ({
  clearLastNotificationResponseAsync: m.clear,
  getLastNotificationResponseAsync: async () => null,
  addNotificationResponseReceivedListener: (fn: any) => {
    m.listener = fn;
    return { remove: m.remove };
  },
}));
import { TravelIntelligenceLifecycle } from "../travel/TravelIntelligenceLifecycle";
let host: HTMLDivElement, root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}")),
  );
  m.owner = "A";
  m.refetch.mockResolvedValue({
    data: { trips: [{ id: "trip", completedAt: null, legs: [{ id: "leg" }] }] },
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
const tap = (data: Record<string, unknown>) => ({
  notification: { request: { content: { data } } },
});
// Beta Sprint 004 (G5): a flight-change alert no longer carries a member
// digest, a trip id or a leg id.
const response = (member: string, leg = "leg") =>
  tap({
    kind: "travel.status.v2",
    v: 3,
    binding: `binding-${member}`,
    ref: `ref-trip-${leg}`,
    eventId: "event",
  });
it("opens only a current owner’s active trip and retires the previous listener/device on account switch", async () => {
  await act(async () => root.render(<TravelIntelligenceLifecycle enabled />));
  await vi.waitFor(() => expect(m.listener).toBeTypeOf("function"));
  await m.listener!(response("B"));
  expect(m.push).not.toHaveBeenCalled();
  await m.listener!(response("A"));
  await vi.waitFor(() =>
    expect(m.push).toHaveBeenCalledWith("/travel-intelligence"),
  );
  const old = m.listener!;
  m.owner = "B";
  await act(async () => root.render(<TravelIntelligenceLifecycle enabled />));
  expect(m.remove).toHaveBeenCalled();
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  m.push.mockClear();
  await old(response("A"));
  expect(m.push).not.toHaveBeenCalled();
});
it("does not open an alert in the old format, or one for a leg the member no longer has", async () => {
  await act(async () => root.render(<TravelIntelligenceLifecycle enabled />));
  await vi.waitFor(() => expect(m.listener).toBeTypeOf("function"));
  // What the server sent before this change: a digest of the member id.
  await m.listener!(
    tap({
      kind: "travel.status.v2",
      ownerHash: "hash-A",
      tripId: "trip",
      legId: "leg",
    }),
  );
  await m.listener!(response("A", "another-leg"));
  expect(m.push).not.toHaveBeenCalled();
});
it("still opens a preparation reminder scheduled on this phone for the member signed in", async () => {
  await act(async () => root.render(<TravelIntelligenceLifecycle enabled />));
  await vi.waitFor(() => expect(m.listener).toBeTypeOf("function"));
  const reminder = (hash: string) =>
    tap({
      kind: "travel.preparation.v2",
      ownerHash: hash,
      tripId: "trip",
      legId: "leg",
    });
  await m.listener!(reminder("hash-B"));
  expect(m.push).not.toHaveBeenCalled();
  await m.listener!(reminder("hash-A"));
  await vi.waitFor(() =>
    expect(m.push).toHaveBeenCalledWith("/travel-intelligence"),
  );
});
it("does not route a finished or removed journey from a stale notification", async () => {
  m.refetch.mockResolvedValue({
    data: {
      trips: [{ id: "trip", completedAt: "done", legs: [{ id: "leg" }] }],
    },
  });
  await act(async () => root.render(<TravelIntelligenceLifecycle enabled />));
  await vi.waitFor(() => expect(m.listener).toBeTypeOf("function"));
  await m.listener!(response("hash-A"));
  expect(m.push).not.toHaveBeenCalled();
});
