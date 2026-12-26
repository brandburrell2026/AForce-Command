/**
 * "Download my data" (SS-04 stage 5): the app side of
 * `GET /api/account/export/status` and `GET /api/account/export`.
 *
 * Every server answer becomes exactly one outcome, and each outcome says only
 * what the server reported. A file is built only from a complete, well-formed
 * server answer for the member who asked; anything else builds nothing.
 *
 *   ready         a complete export for this member
 *   unavailable   the server switch is off
 *   rate_limited  the member has used their attempts for now
 *   signed_out    no valid session
 *   failed        anything else, including a network failure, an answer that
 *                 is not an export, or an export that names another account
 *
 * Nothing here logs, reports or stores the export. Errors are reduced to an
 * outcome kind; no message or body text leaves this module.
 */

import { getAuthHeaders } from './authToken';
import { API_BASE } from '@/lib/apiBase';
import type { PhoneSection } from './localMemberData';

export const ACCOUNT_EXPORT_PATH = '/account/export';
export const ACCOUNT_EXPORT_STATUS_PATH = '/account/export/status';
export const ACCOUNT_EXPORT_TIMEOUT_MS = 60_000;
export const ACCOUNT_EXPORT_STATUS_TIMEOUT_MS = 15_000;

/** The server document's `format`. Anything else is not an export. */
export const SERVER_EXPORT_FORMAT = 'aforce-member-data';
/** The `format` and `schemaVersion` of the file the member receives. */
export const MEMBER_EXPORT_FILE_FORMAT = 'aforce-member-export';
export const MEMBER_EXPORT_SCHEMA_VERSION = 1;
export const MEMBER_EXPORT_FILE_NAME = 'aforce-my-data.json';

export interface ServerExportDocument {
  readonly format: typeof SERVER_EXPORT_FORMAT;
  readonly version: number;
  readonly generatedAt: string;
  readonly about: readonly string[];
  readonly contents: ReadonlyArray<{
    readonly section: string;
    readonly label: string;
    readonly rows: number;
    readonly truncated?: true;
  }>;
  readonly leftOut: ReadonlyArray<{ readonly label: string; readonly reason: string }>;
  readonly data: Readonly<Record<string, ReadonlyArray<Record<string, unknown>>>>;
}

export type AccountExportOutcome =
  | { readonly kind: 'ready'; readonly document: ServerExportDocument }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'rate_limited' }
  | { readonly kind: 'signed_out' }
  | { readonly kind: 'failed' };

interface Transport {
  fetchImpl?: typeof fetch;
  headers?: () => Promise<Record<string, string>>;
  base?: string;
  timeoutMs?: number;
}

const hasSession = (headers: Record<string, string>): boolean =>
  Object.keys(headers).some((k) => k.toLowerCase() === 'authorization');

async function get(
  path: string,
  headers: Record<string, string>,
  t: Transport,
  timeoutMs: number,
): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const fetchImpl = t.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), t.timeoutMs ?? timeoutMs);
  try {
    const res = await fetchImpl(`${t.base ?? API_BASE}${path}`, {
      method: 'GET',
      headers: { accept: 'application/json', ...headers },
      signal: controller.signal,
    });
    let json: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = await res.json();
      json = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
    } catch {
      json = null;
    }
    return { status: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Whether the export is switched on for this member. Any failure reads as
 * not available, so the Profile row stays hidden rather than offering
 * something that cannot run. Asking never uses an export attempt.
 */
export async function fetchAccountExportAvailable(t: Transport = {}): Promise<boolean> {
  try {
    const headers = await (t.headers ?? getAuthHeaders)();
    if (!hasSession(headers)) return false;
    const { status, json } = await get(ACCOUNT_EXPORT_STATUS_PATH, headers, t, ACCOUNT_EXPORT_STATUS_TIMEOUT_MS);
    return status === 200 && json?.['available'] === true;
  } catch {
    return false;
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Pure: is this a complete server export for `userId`? Exported for tests.
 *
 * The account row, when present, must be this member's. An export that names
 * a different account is never handed on, whatever else it holds.
 */
export function parseServerExport(json: Record<string, unknown> | null, userId: string): ServerExportDocument | null {
  if (!json || json['format'] !== SERVER_EXPORT_FORMAT) return null;
  if (typeof json['version'] !== 'number' || typeof json['generatedAt'] !== 'string') return null;
  const { contents, leftOut, data, about } = json;
  if (!Array.isArray(contents) || !Array.isArray(leftOut) || !isRecord(data)) return null;
  for (const c of contents) {
    if (!isRecord(c) || typeof c['section'] !== 'string' || typeof c['label'] !== 'string' || typeof c['rows'] !== 'number') {
      return null;
    }
    const rows = data[c['section']];
    // The contents list and the data must agree; a short answer is not complete.
    if (!Array.isArray(rows) || rows.length !== c['rows']) return null;
  }
  for (const l of leftOut) {
    if (!isRecord(l) || typeof l['label'] !== 'string' || typeof l['reason'] !== 'string') return null;
  }
  for (const rows of Object.values(data)) {
    if (!Array.isArray(rows) || !rows.every(isRecord)) return null;
  }
  const account = data['aforce_users'];
  if (Array.isArray(account)) {
    for (const row of account) if (isRecord(row) && row['id'] !== userId) return null;
  }
  return {
    format: SERVER_EXPORT_FORMAT,
    version: json['version'],
    generatedAt: json['generatedAt'],
    about: Array.isArray(about) ? about.filter((a): a is string => typeof a === 'string') : [],
    contents: contents as ServerExportDocument['contents'],
    leftOut: leftOut as ServerExportDocument['leftOut'],
    data: data as ServerExportDocument['data'],
  };
}

/** Pure: one server answer to one outcome. Exported for tests. */
export function outcomeFromExportResponse(
  status: number,
  json: Record<string, unknown> | null,
  userId: string,
): AccountExportOutcome {
  if (status === 200) {
    const document = parseServerExport(json, userId);
    return document ? { kind: 'ready', document } : { kind: 'failed' };
  }
  if (status === 401) return { kind: 'signed_out' };
  if (status === 429) return { kind: 'rate_limited' };
  if (status === 503 && json?.['error'] === 'account_export_unavailable') return { kind: 'unavailable' };
  return { kind: 'failed' };
}

/** Asks the server for this member's export. Never throws. */
export async function requestAccountExport(userId: string, t: Transport = {}): Promise<AccountExportOutcome> {
  if (typeof userId !== 'string' || userId.trim() === '') return { kind: 'signed_out' };
  try {
    const headers = await (t.headers ?? getAuthHeaders)();
    // No session: do not ask. The server would refuse, and nothing is sent.
    if (!hasSession(headers)) return { kind: 'signed_out' };
    const { status, json } = await get(ACCOUNT_EXPORT_PATH, headers, t, ACCOUNT_EXPORT_TIMEOUT_MS);
    return outcomeFromExportResponse(status, json, userId);
  } catch {
    return { kind: 'failed' };
  }
}

export interface MemberExportFile {
  readonly format: typeof MEMBER_EXPORT_FILE_FORMAT;
  readonly schemaVersion: typeof MEMBER_EXPORT_SCHEMA_VERSION;
  /** When this file was put together on the phone. */
  readonly exportedAt: string;
  /** The parts of this file, in order, in plain words. */
  readonly categories: ReadonlyArray<{ readonly part: 'onAforceServers' | 'onThisPhone'; readonly label: string; readonly items: number }>;
  readonly onAforceServers: ServerExportDocument;
  readonly onThisPhone: PhoneSection;
}

/** Pure: the one file the member receives. */
export function buildMemberExportFile(
  document: ServerExportDocument,
  phone: PhoneSection,
  now: Date = new Date(),
): MemberExportFile {
  return {
    format: MEMBER_EXPORT_FILE_FORMAT,
    schemaVersion: MEMBER_EXPORT_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    categories: [
      ...document.contents.map((c) => ({ part: 'onAforceServers' as const, label: c.label, items: c.rows })),
      ...(phone.status === 'included'
        ? Object.keys(phone.items).map((name) => ({ part: 'onThisPhone' as const, label: name, items: 1 }))
        : []),
    ],
    onAforceServers: document,
    onThisPhone: phone,
  };
}
