/**
 * Block and report, the app's requests (SS-08): what is sent, to where, and
 * what the screen is told when the server says no.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  scope: { status: 'AUTHENTICATED', userId: 'A' } as object,
  headers: vi.fn(),
}));
vi.mock('../userScope', () => ({ getScopeState: () => mocks.scope }));
vi.mock('../authToken', () => ({ getAuthHeaders: mocks.headers }));
vi.mock('@/lib/apiBase', () => ({ API_BASE: 'https://api.example.test/api' }));
import {
  CIRCLE_REPORT_DETAILS_MAX,
  CIRCLE_REPORT_REASONS,
  circleSafetyOutcome,
  createCircleSafetyClient,
  newCircleReportRequestId,
} from '../circleSafetyService';
import { CircleMembershipError } from '../circleMembershipService';
import type { ScopeState } from '../userScope';

const fetchMock = vi.fn();
const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
beforeEach(() => {
  // Circle requests leave only an internal or local build (Sprint 006).
  vi.stubEnv('EXPO_PUBLIC_INTERNAL_TESTFLIGHT', 'true');
  vi.clearAllMocks();
  mocks.scope = { status: 'AUTHENTICATED', userId: 'A' };
  mocks.headers.mockResolvedValue({
    Authorization: `Bearer header.${btoa(JSON.stringify({ sub: 'A' }))}.signature`,
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const client = () => createCircleSafetyClient(mocks.scope as ScopeState);
const sent = (call = 0) => {
  const [url, init] = fetchMock.mock.calls[call]!;
  return { url, method: init.method, body: init.body === undefined ? undefined : JSON.parse(init.body) };
};

describe('whether block and report exist here', () => {
  it('is yes only when the server says exactly that', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { available: true }));
    expect(await client().available()).toBe(true);
    expect(sent()).toEqual({ url: 'https://api.example.test/api/circle/safety/status', method: 'GET', body: undefined });
    for (const body of [{ available: false }, { available: 'true' }, {}, null]) {
      fetchMock.mockResolvedValueOnce(answer(200, body));
      expect(await client().available(), JSON.stringify(body)).toBe(false);
    }
  });

  it('is no when the question cannot be asked or answered', async () => {
    fetchMock.mockResolvedValueOnce(answer(503, { error: 'circle_safety_unavailable' }));
    expect(await client().available()).toBe(false);
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await client().available()).toBe(false);
    mocks.headers.mockResolvedValue({});
    expect(await client().available()).toBe(false);
  });
});

describe('what is sent', () => {
  it('a block names the other person and nothing else', async () => {
    fetchMock.mockResolvedValueOnce(answer(201, { block: { userId: 'friend' } }));
    await client().block('friend');
    expect(sent()).toEqual({
      url: 'https://api.example.test/api/circle/blocks',
      method: 'POST',
      body: { memberUserId: 'friend' },
    });
  });

  it('a report carries the reason, the words and its id', async () => {
    fetchMock.mockResolvedValueOnce(answer(201, { report: { id: 'r1' } }));
    await client().report({ memberUserId: 'friend', reason: 'harassment', details: '  Keeps asking.  ', requestId: 'abcd1234' });
    expect(sent()).toEqual({
      url: 'https://api.example.test/api/circle/reports',
      method: 'POST',
      body: { memberUserId: 'friend', reason: 'harassment', details: 'Keeps asking.', requestId: 'abcd1234' },
    });
  });

  it('blank words are left out, and long words are cut to what the server takes', async () => {
    fetchMock.mockResolvedValue(answer(201, { report: { id: 'r1' } }));
    await client().report({ memberUserId: 'friend', reason: 'other', details: '   ', requestId: 'abcd1234' });
    expect(sent(0).body).toEqual({ memberUserId: 'friend', reason: 'other', requestId: 'abcd1234' });
    await client().report({ memberUserId: 'friend', reason: 'other', details: 'x'.repeat(1500), requestId: 'abcd1234' });
    expect(sent(1).body.details).toHaveLength(CIRCLE_REPORT_DETAILS_MAX);
  });

  it('the reasons are the server\'s four', () => {
    expect([...CIRCLE_REPORT_REASONS]).toEqual(['unwanted_invites', 'harassment', 'impersonation', 'other']);
  });

  it('a refusal is thrown with the server\'s code, never swallowed', async () => {
    fetchMock.mockResolvedValueOnce(answer(404, { error: 'member_not_available' }));
    await expect(client().block('stranger')).rejects.toMatchObject({ code: 'member_not_available', status: 404 });
  });
});

describe('the id a report carries', () => {
  it('is in the form the server accepts, and new each time', () => {
    const ids = Array.from({ length: 50 }, newCircleReportRequestId);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(new Set(ids).size).toBe(50);
  });

  it('is still valid on a phone with no crypto.randomUUID', () => {
    vi.stubGlobal('crypto', {});
    expect(newCircleReportRequestId()).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('what the screen is told when it did not happen', () => {
  const told = (code: string) => circleSafetyOutcome(new CircleMembershipError(code, 400)).kind;
  it('names each refusal the server can give', () => {
    expect(told('circle_safety_unavailable')).toBe('unavailable');
    expect(told('member_not_available')).toBe('not_in_circle');
    expect(told('report_limit_reached')).toBe('limit');
    expect(told('circle_rate_limited')).toBe('slow_down');
    expect(told('sign_in_required')).toBe('signed_out');
    expect(told('session_changed')).toBe('signed_out');
  });

  it('never reports success for something it does not recognise', () => {
    for (const error of [new CircleMembershipError('circle_safety_failed', 500), new Error('offline'), undefined, 'done'])
      expect(circleSafetyOutcome(error).kind).toBe('failed');
  });
});

describe('the people this member blocked', () => {
  const noBody = (status: number) => ({
    ok: status < 400,
    status,
    json: async () => {
      throw new SyntaxError('Unexpected end of JSON input');
    },
  });

  it('reads the list as the server sent it, in its order', async () => {
    fetchMock.mockResolvedValueOnce(
      answer(200, {
        blocks: [
          { userId: 'jordan', name: ' Jordan ', blockedAt: '2026-12-27T10:00:00.000Z' },
          { userId: 'sam', name: 'Sam', blockedAt: '2026-12-01T10:00:00.000Z' },
        ],
      }),
    );
    expect(await client().blocked()).toEqual([
      { userId: 'jordan', name: 'Jordan', blockedAt: '2026-12-27T10:00:00.000Z' },
      { userId: 'sam', name: 'Sam', blockedAt: '2026-12-01T10:00:00.000Z' },
    ]);
    expect(sent()).toEqual({ url: 'https://api.example.test/api/circle/blocks', method: 'GET', body: undefined });
  });

  it('an empty list is nobody', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { blocks: [] }));
    expect(await client().blocked()).toEqual([]);
  });

  it('keeps a person whose name or date is missing, rather than hiding them', async () => {
    fetchMock.mockResolvedValueOnce(
      answer(200, { blocks: [{ userId: 'x', name: null, blockedAt: 'not a date' }, { userId: 'y' }] }),
    );
    expect(await client().blocked()).toEqual([
      { userId: 'x', name: '', blockedAt: null },
      { userId: 'y', name: '', blockedAt: null },
    ]);
  });

  it('an answer that is not a list of people is a failure, never "nobody"', async () => {
    for (const body of [{}, null, { blocks: 'none' }, { blocks: null }, { blocks: [{ name: 'No id' }] }, { blocks: [null] }, { blocks: [{ userId: '' }] }]) {
      fetchMock.mockResolvedValueOnce(answer(200, body));
      await expect(client().blocked(), JSON.stringify(body)).rejects.toBeInstanceOf(CircleMembershipError);
    }
  });

  it('a refusal to list is thrown with its code', async () => {
    fetchMock.mockResolvedValueOnce(answer(503, { error: 'circle_safety_unavailable' }));
    const error = await client().blocked().catch((e) => e);
    expect(circleSafetyOutcome(error)).toEqual({ kind: 'unavailable' });
  });

  it('unblock asks the server to lift that one block', async () => {
    fetchMock.mockResolvedValueOnce(noBody(204));
    await client().unblock('user_2abc');
    expect(sent()).toEqual({ url: 'https://api.example.test/api/circle/blocks/user_2abc', method: 'DELETE', body: undefined });
  });

  it('an unblock the server answered with no body is a success', async () => {
    fetchMock.mockResolvedValueOnce(noBody(204));
    await expect(client().unblock('sam')).resolves.toBeUndefined();
  });

  it('an id cannot reach another route', async () => {
    fetchMock.mockResolvedValueOnce(noBody(204));
    await client().unblock('../reports?x=1#y');
    expect(sent().url).toBe('https://api.example.test/api/circle/blocks/..%2Freports%3Fx%3D1%23y');
  });

  it('a refused unblock is thrown with its code, and an unreadable answer is a failure', async () => {
    fetchMock.mockResolvedValueOnce(answer(429, { error: 'circle_rate_limited' }));
    expect(circleSafetyOutcome(await client().unblock('sam').catch((e) => e))).toEqual({ kind: 'slow_down' });
    fetchMock.mockResolvedValueOnce(answer(503, { error: 'circle_safety_unavailable' }));
    expect(circleSafetyOutcome(await client().unblock('sam').catch((e) => e))).toEqual({ kind: 'unavailable' });
    // A success status other than 204 must still carry a body the app can read.
    fetchMock.mockResolvedValueOnce(noBody(200));
    await expect(client().unblock('sam')).rejects.toBeInstanceOf(SyntaxError);
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    await expect(client().unblock('sam')).rejects.toThrow('offline');
  });
});
