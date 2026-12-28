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
// A stand-in for the digest: an alert is "for" a member when its binding
// names them. The real digest rule is tested in
// services/travel/__tests__/alertBinding.test.ts.
vi.mock("@/services/travel/alertBindingRuntime", () => ({
  isTravelAlertForMember: async (d: any, owner: string | null) =>
    d?.v === 4 && d.binding === `binding-${owner}`,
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
// Beta Sprint 004/005 (G5): a flight-change alert carries no member digest,
// no trip or leg, and no id of its own.
const response = (member: string) =>
  tap({ kind: "travel.status.v2", v: 4, binding: `binding-${member}` });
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
it("does not open an alert in an older format, or one when the member has no trip left", async () => {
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
  // The unreleased version 3, which also carried a flight digest and an id.
  await m.listener!(
    tap({
      kind: "travel.status.v2",
      v: 3,
      binding: "binding-A",
      ref: "ref-trip-leg",
      eventId: "event",
    }),
  );
  m.refetch.mockResolvedValue({ data: { trips: [] } });
  await m.listener!(response("A"));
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
  // Addressed to the member signed in, so only the finished trip stops it.
  await m.listener!(response("A"));
  await vi.waitFor(() => expect(m.refetch).toHaveBeenCalled());
  expect(m.push).not.toHaveBeenCalled();
});
