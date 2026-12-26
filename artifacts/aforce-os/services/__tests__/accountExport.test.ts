/**
 * The app side of the data export (SS-04 stage 5): one server answer becomes
 * one outcome, and a file is built only from a complete export for the member
 * who asked.
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/apiBase', () => ({ API_BASE: 'http://api.test/api' }));
vi.mock('../authToken', () => ({ getAuthHeaders: async () => ({ Authorization: 'Bearer real' }) }));

import {
  ACCOUNT_EXPORT_PATH,
  ACCOUNT_EXPORT_STATUS_PATH,
  MEMBER_EXPORT_FILE_FORMAT,
  MEMBER_EXPORT_SCHEMA_VERSION,
  buildMemberExportFile,
  fetchAccountExportAvailable,
  outcomeFromExportResponse,
  parseServerExport,
  requestAccountExport,
  type ServerExportDocument,
} from '../accountExport';

const A = 'user_A';
const B = 'user_B';

const serverDoc = (userId = A): Record<string, unknown> => ({
  format: 'aforce-member-data',
  version: 1,
  generatedAt: '2026-12-26T00:00:00.000Z',
  about: ['This file holds the information AFORCE keeps about you on its servers.'],
  contents: [
    { section: 'aforce_users', label: 'Your account', rows: 1 },
    { section: 'aforce_intake_logs', label: 'Water and AFORCE you logged', rows: 2 },
  ],
  leftOut: [{ label: 'WHOOP connection', reason: 'Sign-in keys for a connected service. These are never exported.' }],
  notInDatabase: [],
  data: {
    aforce_users: [{ id: userId, email: 'a@example.test' }],
    aforce_intake_logs: [{ user_id: userId, ml: 250 }, { user_id: userId, ml: 500 }],
  },
});

const respond = (status: number, body: unknown) =>
  (async () => ({ status, json: async () => body })) as unknown as typeof fetch;
const session = async () => ({ Authorization: 'Bearer real' });

describe('fetchAccountExportAvailable', () => {
  it('is true only for a 200 that says available: true', async () => {
    expect(await fetchAccountExportAvailable({ fetchImpl: respond(200, { available: true }), headers: session })).toBe(true);
    for (const [status, body] of [
      [200, { available: false }],
      [200, { available: 'true' }],
      [200, {}],
      [200, null],
      [401, { available: true }],
      [503, { available: true }],
      [429, { available: true }],
    ] as const) {
      expect(await fetchAccountExportAvailable({ fetchImpl: respond(status, body), headers: session }), `${status}`).toBe(false);
    }
  });

  it('asks the status path, never the export path', async () => {
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(url);
      return { status: 200, json: async () => ({ available: true }) };
    }) as unknown as typeof fetch;
    await fetchAccountExportAvailable({ fetchImpl, headers: session });
    expect(urls).toEqual([`http://api.test/api${ACCOUNT_EXPORT_STATUS_PATH}`]);
    expect(urls[0]).not.toBe(`http://api.test/api${ACCOUNT_EXPORT_PATH}`);
  });

  it('reads a network failure, a timeout or no session as not available, without throwing', async () => {
    const boom = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect(await fetchAccountExportAvailable({ fetchImpl: boom, headers: session })).toBe(false);
    const sent = vi.fn();
    expect(await fetchAccountExportAvailable({ fetchImpl: sent as unknown as typeof fetch, headers: async () => ({}) })).toBe(false);
    expect(sent).not.toHaveBeenCalled();
  });
});

describe('parseServerExport', () => {
  it('accepts a complete export for this member', () => {
    const doc = parseServerExport(serverDoc(), A);
    expect(doc?.contents).toHaveLength(2);
    expect(doc?.data['aforce_intake_logs']).toHaveLength(2);
  });

  it('refuses an export whose account row is another member', () => {
    expect(parseServerExport(serverDoc(B), A)).toBeNull();
    const mixed = serverDoc();
    (mixed['data'] as Record<string, unknown[]>)['aforce_users'] = [{ id: A }, { id: B }];
    (mixed['contents'] as Array<{ rows: number }>)[0]!.rows = 2;
    expect(parseServerExport(mixed, A)).toBeNull();
  });

  it('refuses anything that is not a whole export', () => {
    const cases: Array<[string, (d: Record<string, unknown>) => void]> = [
      ['wrong format', (d) => void (d['format'] = 'something-else')],
      ['no version', (d) => void delete d['version']],
      ['no timestamp', (d) => void delete d['generatedAt']],
      ['no contents', (d) => void delete d['contents']],
      ['no data', (d) => void delete d['data']],
      ['no left-out list', (d) => void delete d['leftOut']],
      ['a listed section is missing', (d) => void delete (d['data'] as Record<string, unknown>)['aforce_intake_logs']],
      ['fewer rows than listed', (d) => void (d['data'] as Record<string, unknown[]>)['aforce_intake_logs']!.pop()],
      ['a row that is not an object', (d) => void ((d['data'] as Record<string, unknown[]>)['aforce_intake_logs'] = [1, 2])],
      ['data is a list', (d) => void (d['data'] = [])],
    ];
    for (const [name, breakIt] of cases) {
      const d = serverDoc();
      breakIt(d);
      expect(parseServerExport(d, A), name).toBeNull();
    }
    expect(parseServerExport(null, A)).toBeNull();
    expect(parseServerExport({ error: 'account_export_failed' }, A)).toBeNull();
  });
});

describe('outcomeFromExportResponse', () => {
  it('maps each server answer to exactly one outcome', () => {
    expect(outcomeFromExportResponse(200, serverDoc(), A).kind).toBe('ready');
    expect(outcomeFromExportResponse(200, { ok: true }, A)).toEqual({ kind: 'failed' });
    expect(outcomeFromExportResponse(200, serverDoc(B), A)).toEqual({ kind: 'failed' });
    expect(outcomeFromExportResponse(401, { error: 'unauthorized' }, A)).toEqual({ kind: 'signed_out' });
    expect(outcomeFromExportResponse(429, { error: 'rate_limited' }, A)).toEqual({ kind: 'rate_limited' });
    expect(outcomeFromExportResponse(503, { error: 'account_export_unavailable' }, A)).toEqual({ kind: 'unavailable' });
    // Sign-in not configured on the server is a failure, not "switched off".
    expect(outcomeFromExportResponse(503, { error: 'auth_unavailable' }, A)).toEqual({ kind: 'failed' });
    expect(outcomeFromExportResponse(500, { error: 'account_export_failed' }, A)).toEqual({ kind: 'failed' });
    expect(outcomeFromExportResponse(403, null, A)).toEqual({ kind: 'failed' });
  });

  it('a server export with an error status is never ready', () => {
    for (const status of [201, 206, 401, 429, 500, 503]) {
      expect(outcomeFromExportResponse(status, serverDoc(), A).kind, `${status}`).not.toBe('ready');
    }
  });
});

describe('requestAccountExport', () => {
  it('sends the session to the export path and returns the export', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return { status: 200, json: async () => serverDoc() };
    }) as unknown as typeof fetch;
    const out = await requestAccountExport(A, { fetchImpl, headers: session });
    expect(out.kind).toBe('ready');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(`http://api.test/api${ACCOUNT_EXPORT_PATH}`);
    expect(calls[0]!.init.method).toBe('GET');
    expect((calls[0]!.init.headers as Record<string, string>)['Authorization']).toBe('Bearer real');
    // The member is named by the session only: never in the address or a body.
    expect(calls[0]!.url).not.toContain(A);
    expect(calls[0]!.init.body).toBeUndefined();
  });

  it('does not ask at all without a session or a member id', async () => {
    const sent = vi.fn();
    expect(await requestAccountExport(A, { fetchImpl: sent as unknown as typeof fetch, headers: async () => ({}) })).toEqual({ kind: 'signed_out' });
    expect(await requestAccountExport('', { fetchImpl: sent as unknown as typeof fetch, headers: session })).toEqual({ kind: 'signed_out' });
    expect(await requestAccountExport('  ', { fetchImpl: sent as unknown as typeof fetch, headers: session })).toEqual({ kind: 'signed_out' });
    expect(sent).not.toHaveBeenCalled();
  });

  it('never throws: a network failure, a timeout and a body that is not JSON are failed', async () => {
    const boom = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    expect(await requestAccountExport(A, { fetchImpl: boom, headers: session })).toEqual({ kind: 'failed' });
    const notJson = (async () => ({
      status: 200,
      json: async () => {
        throw new Error('not json');
      },
    })) as unknown as typeof fetch;
    expect(await requestAccountExport(A, { fetchImpl: notJson, headers: session })).toEqual({ kind: 'failed' });
    const hangs = ((_: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as unknown as typeof fetch;
    expect(await requestAccountExport(A, { fetchImpl: hangs, headers: session, timeoutMs: 5 })).toEqual({ kind: 'failed' });
    const noHeaders = async (): Promise<Record<string, string>> => {
      throw new Error('token store down');
    };
    expect(await requestAccountExport(A, { fetchImpl: boom, headers: noHeaders })).toEqual({ kind: 'failed' });
  });
});

describe('buildMemberExportFile', () => {
  const doc = parseServerExport(serverDoc(), A) as ServerExportDocument;
  const now = new Date('2026-12-26T12:00:00.000Z');

  it('carries a timestamp, a schema version and the categories in plain words', () => {
    const file = buildMemberExportFile(doc, { status: 'included', items: { '@aforce/moments': [] }, unreadable: [], leftOut: [] }, now);
    expect(file.format).toBe(MEMBER_EXPORT_FILE_FORMAT);
    expect(file.schemaVersion).toBe(MEMBER_EXPORT_SCHEMA_VERSION);
    expect(file.exportedAt).toBe('2026-12-26T12:00:00.000Z');
    expect(file.categories).toEqual([
      { part: 'onAforceServers', label: 'Your account', items: 1 },
      { part: 'onAforceServers', label: 'Water and AFORCE you logged', items: 2 },
      { part: 'onThisPhone', label: '@aforce/moments', items: 1 },
    ]);
    expect(file.onAforceServers).toBe(doc);
  });

  it('says plainly when this phone holds nothing, is not separated by account, or could not be read', () => {
    for (const status of ['none', 'not_separated', 'unreadable'] as const) {
      const file = buildMemberExportFile(doc, { status }, now);
      expect(file.onThisPhone).toEqual({ status });
      expect(file.categories.filter((c) => c.part === 'onThisPhone')).toEqual([]);
      expect(JSON.parse(JSON.stringify(file)).onThisPhone.status).toBe(status);
    }
  });
});
