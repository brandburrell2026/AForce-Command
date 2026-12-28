// NEXUS 005 live GitHub transport. READ-ONLY.
//
// GET https://api.github.com for an allowlisted set of public metadata
// routes of one fixed repository, and nothing else. It sends no credential
// and no cookie, follows no redirect, bounds the response size and time,
// and never touches the candidate checkout. It cannot be pointed at another
// host, repository or method.
import { allowedPaths } from './evidence-collector.mjs';

export const API_ORIGIN = 'https://api.github.com';
export const LIVE_REPO = 'brandburrell2026/AForce-Command';
export const TIMEOUT_MS = 10_000;
export const MAX_BYTES = 1024 * 1024;
export const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const HEADERS = Object.freeze({ accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28', 'user-agent': 'nexus-evidence-collector' });

// Transports made here are remembered privately. Nothing outside this
// module can add to these sets, so a snapshot or a hand-made function can
// never be reported as live.
const live = new WeakSet();
const doubles = new WeakSet();
/** 'live' for the real network transport, 'test_double' for one given a fetch, else 'replay'. */
export const transportMode = get => (live.has(get) ? 'live' : doubles.has(get) ? 'test_double' : 'replay');

/**
 * `fetchImpl` exists for tests. A transport built with one is a test double
 * and its evidence is never treated as live.
 */
export function liveGitHubTransport({ fetchImpl, now = Date.now } = {}) {
  const real = fetchImpl === undefined;
  const doFetch = real ? globalThis.fetch : fetchImpl;
  const allowed = allowedPaths(LIVE_REPO);
  const get = async p => {
    if (typeof p !== 'string' || !allowed.some(r => r.test(p))) throw new Error('path_not_allowed');
    const res = await doFetch(API_ORIGIN + p, { method: 'GET', headers: HEADERS, redirect: 'error',
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(TIMEOUT_MS) });
    // "Not found" is kept apart from no answer, but it does not confirm absence.
    if (res.status === 404 && !res.redirected) throw new Error('not_found');
    if (res.status !== 200 || res.redirected || (res.url && res.url !== API_ORIGIN + p)) throw new Error('unavailable');
    if (!/^application\/json\b/.test(res.headers.get('content-type') ?? '')) throw new Error('unavailable');
    if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('too_large');
    // The capture time is ours, but it must agree with the server's clock.
    const observedAt = now();
    const served = Date.parse(res.headers.get('date') ?? '');
    if (!Number.isFinite(served) || Math.abs(served - observedAt) > MAX_CLOCK_SKEW_MS) throw new Error('clock_disagreement');
    const chunks = [];
    let size = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); throw new Error('too_large'); }
      chunks.push(value);
    }
    return { body: JSON.parse(Buffer.concat(chunks).toString('utf8')), observedAt };
  };
  (real ? live : doubles).add(get);
  return get;
}
