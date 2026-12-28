/**
 * A REMINDER IS NOT SCHEDULED FOR A MEMBER WHO HAS LEFT.
 *
 * Beta Sprint 002. When a signed-in member leaves, their scheduled reminders
 * are cancelled (Sprint 001). A scheduling run that was already under way for
 * them kept going and could add reminders after that sweep, so the departing
 * member's Moment titles would fire on the next person's phone session.
 *
 * `userScope` is the real module with the isolation flag off (the shipping
 * configuration). `expo-notifications` is a stub: nothing reaches the OS.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Moment } from '@/types/moments';

const h = vi.hoisted(() => ({
  moments: [] as unknown[],
  schedule: vi.fn(),
  cancel: vi.fn(),
  listScheduled: vi.fn(),
  permissions: vi.fn(),
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(async () => null), setItem: vi.fn(async () => undefined), removeItem: vi.fn(async () => undefined), getAllKeys: vi.fn(async () => []), multiGet: vi.fn(async () => []) },
}));
vi.mock('@/store/useAppStore', () => ({ useFeatureFlags: () => ({ spec_notifications: false }) }));
vi.mock('../momentsStore', () => ({ getMomentsState: () => ({ moments: h.moments, hydrated: true }), hydrateMoments: async () => {} }));
vi.mock('../scopedStorage', () => ({ scopedStorage: { getItem: async () => null, setItem: async () => {} } }));
vi.mock('expo-notifications', () => ({
  getAllScheduledNotificationsAsync: h.listScheduled,
  cancelScheduledNotificationAsync: h.cancel,
  scheduleNotificationAsync: h.schedule,
  getPermissionsAsync: h.permissions,
  setNotificationHandler: () => {},
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
}));

import { DEFAULT_MOMENT_NOTIFY_PREFS, planMomentNotifications, syncMomentNotifications } from '../momentNotifications';
import { scheduleCadenceNotifications } from '../pushNotifications';
import { captureScope } from '../scopedWriteQueue';
import { __resetUserScopeForTests, isScopeIsolationEnabled, resolveScope } from '../userScope';

const now = new Date(2027, 0, 8, 12).toISOString();
const moment = (id: string, hour: number): Moment => ({
  id, source: 'manual', title: `SENTINEL member A ${id}`, type: 'work', importance: 'high',
  startAtIso: new Date(2027, 0, 8, hour).toISOString(), createdAtIso: now,
});
const A_MOMENTS = [moment('one', 15), moment('two', 20)];
const title = () => 'SENTINEL member A title';
const signIn = (userId: string) => resolveScope({ status: 'AUTHENTICATED', userId });
const signOut = () => resolveScope({ status: 'ANONYMOUS' });
const deferred = <T,>() => { let resolve!: (v: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; };
const identifiers = () => h.schedule.mock.calls.map((c) => (c[0] as { identifier: string }).identifier);
const planForA = () => {
  const plan = planMomentNotifications(A_MOMENTS, DEFAULT_MOMENT_NOTIFY_PREFS, now);
  expect(plan.length).toBe(2);
  return plan;
};

beforeEach(() => {
  __resetUserScopeForTests();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(now));
  h.moments = A_MOMENTS;
  h.schedule.mockReset().mockImplementation(async (req: { identifier: string }) => req.identifier);
  h.cancel.mockReset().mockResolvedValue(undefined);
  h.listScheduled.mockReset().mockResolvedValue([]);
  h.permissions.mockReset().mockResolvedValue({ granted: true });
  signIn('member-A');
  expect(isScopeIsolationEnabled()).toBe(false);
});
afterEach(() => vi.useRealTimers());

describe('Moment reminders', () => {
  it('the member stays: the whole plan is scheduled', async () => {
    await syncMomentNotifications(planForA(), title);
    expect(identifiers()).toEqual(['aforce.moment.one', 'aforce.moment.two']);
    expect(h.cancel).not.toHaveBeenCalled();
  });

  it('sign-out while the existing schedule is being read: nothing is scheduled', async () => {
    const list = deferred<never[]>();
    h.listScheduled.mockReturnValueOnce(list.promise);
    const syncing = syncMomentNotifications(planForA(), title);
    await vi.waitFor(() => expect(h.listScheduled).toHaveBeenCalledTimes(1));
    signOut();
    list.resolve([]);
    await syncing;
    expect(h.schedule).not.toHaveBeenCalled();
  });

  it('A → B while the first reminder is being acknowledged: it is taken back and the rest are not scheduled', async () => {
    const ack = deferred<string>();
    h.schedule.mockImplementationOnce(() => ack.promise);
    const syncing = syncMomentNotifications(planForA(), title);
    await vi.waitFor(() => expect(h.schedule).toHaveBeenCalledTimes(1));
    signIn('member-B');
    ack.resolve('aforce.moment.one');
    await syncing;
    expect(h.cancel).toHaveBeenCalledWith('aforce.moment.one');
    expect(identifiers()).toEqual(['aforce.moment.one']);
  });

  it('A → signed out → A again: a run from before the sign-out still schedules nothing', async () => {
    const list = deferred<never[]>();
    h.listScheduled.mockReturnValueOnce(list.promise);
    const syncing = syncMomentNotifications(planForA(), title);
    await vi.waitFor(() => expect(h.listScheduled).toHaveBeenCalledTimes(1));
    signOut();
    signIn('member-A');
    list.resolve([]);
    await syncing;
    expect(h.schedule).not.toHaveBeenCalled();
  });

  it('a plan built before the member left is refused even when the run starts after', async () => {
    const scope = captureScope();
    const plan = planForA();
    signIn('member-B');
    await syncMomentNotifications(plan, title, scope);
    expect(h.schedule).not.toHaveBeenCalled();
    expect(h.listScheduled).not.toHaveBeenCalled();
  });

  it('identity that cannot be verified for a moment is not a departure: the plan is scheduled', async () => {
    const list = deferred<never[]>();
    h.listScheduled.mockReturnValueOnce(list.promise);
    const syncing = syncMomentNotifications(planForA(), title);
    await vi.waitFor(() => expect(h.listScheduled).toHaveBeenCalledTimes(1));
    resolveScope({ status: 'UNVERIFIABLE', reason: 'watchdog' });
    list.resolve([]);
    await syncing;
    expect(identifiers()).toEqual(['aforce.moment.one', 'aforce.moment.two']);
  });
});

describe('welcome-cadence reminders', () => {
  it('the member stays: every upcoming day is scheduled', async () => {
    await scheduleCadenceNotifications(now, []);
    expect(identifiers().sort()).toEqual(['aforce.cadence.day0', 'aforce.cadence.day1', 'aforce.cadence.day3', 'aforce.cadence.day7']);
    expect(h.cancel).not.toHaveBeenCalled();
  });

  it('sign-out while permission is being read: nothing is scheduled', async () => {
    const permission = deferred<{ granted: boolean }>();
    h.permissions.mockReturnValueOnce(permission.promise);
    const scheduling = scheduleCadenceNotifications(now, []);
    await vi.waitFor(() => expect(h.permissions).toHaveBeenCalledTimes(1));
    signOut();
    permission.resolve({ granted: true });
    await scheduling;
    expect(h.schedule).not.toHaveBeenCalled();
  });

  it('A → B while the first day is being acknowledged: it is taken back and no other day is scheduled', async () => {
    const ack = deferred<string>();
    h.schedule.mockImplementationOnce(() => ack.promise);
    const scheduling = scheduleCadenceNotifications(now, []);
    await vi.waitFor(() => expect(h.schedule).toHaveBeenCalledTimes(1));
    const first = identifiers()[0];
    signIn('member-B');
    ack.resolve(first);
    await scheduling;
    expect(identifiers()).toEqual([first]);
    expect(h.cancel).toHaveBeenCalledWith(first);
  });
});
