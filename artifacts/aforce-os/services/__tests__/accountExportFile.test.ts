/**
 * Write, share, delete (SS-04 stage 5): the temporary file never outlives the
 * share sheet, no file is made from an incomplete export, and a member who
 * left mid-export is never handed a file.
 */
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@/lib/apiBase', () => ({ API_BASE: 'http://api.test/api' }));
vi.mock('../authToken', () => ({ getAuthHeaders: async () => ({}) }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));

import type { AccountExportOutcome, MemberExportFile, ServerExportDocument } from '../accountExport';
import {
  EXPORT_FOLDER_NAME,
  purgeExportFiles,
  runMemberExport,
  shareMemberExportFile,
  type ExportFileDeps,
  type RunExportDeps,
} from '../accountExportFile';
import type { PhoneSection } from '../localMemberData';

const A = 'user_A';
const SECRET_VALUE = 'only-the-member-should-see-this';

const document: ServerExportDocument = {
  format: 'aforce-member-data',
  version: 1,
  generatedAt: '2026-12-26T00:00:00.000Z',
  about: [],
  contents: [{ section: 'aforce_intake_logs', label: 'Water and AFORCE you logged', rows: 1 }],
  leftOut: [],
  data: { aforce_intake_logs: [{ user_id: A, note: SECRET_VALUE }] },
};
const file: MemberExportFile = {
  format: 'aforce-member-export',
  schemaVersion: 1,
  exportedAt: '2026-12-26T12:00:00.000Z',
  categories: [],
  onAforceServers: document,
  onThisPhone: { status: 'none' },
};

/** A fake private folder that records every step in order. */
function disk(over: Partial<ExportFileDeps> = {}) {
  const steps: string[] = [];
  const files = new Map<string, string>();
  const deps: ExportFileDeps = {
    canShare: async () => true,
    write: async (folder, name, text) => {
      steps.push('write');
      files.set(`${folder}/${name}`, text);
      return `file:///cache/${folder}/${name}`;
    },
    share: async (uri) => {
      steps.push(`share ${uri}`);
    },
    removeFolder: async (folder) => {
      steps.push('remove');
      for (const k of [...files.keys()]) if (k.startsWith(`${folder}/`)) files.delete(k);
    },
    ...over,
  };
  return { deps, steps, files };
}

describe('shareMemberExportFile', () => {
  it('clears the folder, writes, shares, then deletes, in that order', async () => {
    const d = disk();
    expect(await shareMemberExportFile(file, d.deps)).toEqual({ kind: 'handed_over' });
    expect(d.steps).toEqual(['remove', 'write', `share file:///cache/${EXPORT_FOLDER_NAME}/aforce-my-data.json`, 'remove']);
    expect(d.files.size).toBe(0);
  });

  it('the file that is shared is the whole export, as JSON', async () => {
    let shared = '';
    const d = disk();
    d.deps.share = async () => {
      shared = d.files.get(`${EXPORT_FOLDER_NAME}/aforce-my-data.json`) ?? '';
    };
    await shareMemberExportFile(file, d.deps);
    expect(JSON.parse(shared)).toEqual(file);
  });

  it('deletes the file when the member cancels or sharing throws', async () => {
    const d = disk({
      share: async () => {
        throw new Error('share sheet failed');
      },
    });
    const withWrite = disk();
    d.deps.write = withWrite.deps.write;
    d.deps.removeFolder = withWrite.deps.removeFolder;
    expect(await shareMemberExportFile(file, d.deps)).toEqual({ kind: 'failed' });
    expect(withWrite.files.size).toBe(0);
    expect(withWrite.steps).toEqual(['remove', 'write', 'remove']);
  });

  it('writes nothing on a device that cannot share', async () => {
    for (const canShare of [async () => false, async () => Promise.reject(new Error('no'))]) {
      const d = disk({ canShare });
      expect(await shareMemberExportFile(file, d.deps)).toEqual({ kind: 'cannot_share' });
      expect(d.steps).toEqual([]);
    }
  });

  it('says so when the temporary copy could not be deleted, never "all clear"', async () => {
    let removes = 0;
    const d = disk();
    d.deps.removeFolder = async () => {
      removes += 1;
      if (removes > 1) throw new Error('delete failed');
    };
    expect(await shareMemberExportFile(file, d.deps)).toEqual({ kind: 'cleanup_failed', shared: true });
  });

  it('a failed write shares nothing and still cleans up', async () => {
    const d = disk({
      write: async () => {
        throw new Error('disk full');
      },
    });
    expect(await shareMemberExportFile(file, d.deps)).toEqual({ kind: 'failed' });
    expect(d.steps).toEqual(['remove', 'remove']);
  });
});

describe('purgeExportFiles', () => {
  it('removes what an interrupted export left behind, and never throws', async () => {
    const d = disk();
    await d.deps.write(EXPORT_FOLDER_NAME, 'aforce-my-data.json', 'left behind');
    expect(d.files.size).toBe(1);
    expect(await purgeExportFiles(d.deps)).toBe(true);
    expect(d.files.size).toBe(0);
    const broken = disk({
      removeFolder: async () => {
        throw new Error('no');
      },
    });
    expect(await purgeExportFiles(broken.deps)).toBe(false);
  });
});

describe('runMemberExport', () => {
  const ready: AccountExportOutcome = { kind: 'ready', document };
  function run(over: Partial<RunExportDeps> = {}, d = disk()) {
    const request = vi.fn(async () => ready);
    const readPhone = vi.fn(async (): Promise<PhoneSection> => ({ status: 'none' }));
    const deps: RunExportDeps = {
      file: d.deps,
      request,
      readPhone,
      currentUserId: () => A,
      now: () => new Date('2026-12-26T12:00:00.000Z'),
      ...over,
    };
    return { deps, d, request, readPhone };
  }

  it('asks the server, reads this phone, shares one file and deletes it', async () => {
    const r = run();
    expect(await runMemberExport(A, r.deps)).toEqual({ kind: 'handed_over' });
    expect(r.request).toHaveBeenCalledWith(A);
    expect(r.readPhone).toHaveBeenCalledWith(A);
    expect(r.d.steps.filter((s) => s === 'write')).toHaveLength(1);
    expect(r.d.files.size).toBe(0);
  });

  it('makes no file unless the server export is complete', async () => {
    for (const kind of ['unavailable', 'rate_limited', 'signed_out', 'failed'] as const) {
      const r = run({ request: async () => ({ kind }) });
      expect(await runMemberExport(A, r.deps)).toEqual({ kind });
      expect(r.d.steps).toEqual([]);
      expect(r.readPhone).not.toHaveBeenCalled();
    }
  });

  it('a device that cannot share never spends an export attempt', async () => {
    const r = run({}, disk({ canShare: async () => false }));
    expect(await runMemberExport(A, r.deps)).toEqual({ kind: 'cannot_share' });
    expect(r.request).not.toHaveBeenCalled();
  });

  it('does not ask for anyone who is not the signed-in member', async () => {
    const r = run({ currentUserId: () => 'user_B' });
    expect(await runMemberExport(A, r.deps)).toEqual({ kind: 'signed_out' });
    const none = run({ currentUserId: () => null });
    expect(await runMemberExport(A, none.deps)).toEqual({ kind: 'signed_out' });
    expect(await runMemberExport('', run().deps)).toEqual({ kind: 'signed_out' });
    expect(r.request).not.toHaveBeenCalled();
    expect(none.request).not.toHaveBeenCalled();
  });

  it('drops the export if the member signed out or switched while it was in flight', async () => {
    let who: string | null = A;
    const r = run({
      currentUserId: () => who,
      request: async () => {
        who = 'user_B';
        return ready;
      },
    });
    expect(await runMemberExport(A, r.deps)).toEqual({ kind: 'failed' });
    expect(r.d.steps).toEqual([]);
  });

  it('still hands over the server part, saying the phone was unreadable, when the phone read throws', async () => {
    let written = '';
    const d = disk();
    const write = d.deps.write;
    d.deps.write = async (folder, name, text) => {
      written = text;
      return write(folder, name, text);
    };
    const r = run(
      {
        readPhone: async () => {
          throw new Error('storage down');
        },
      },
      d,
    );
    expect(await runMemberExport(A, r.deps)).toEqual({ kind: 'handed_over' });
    const parsed = JSON.parse(written) as MemberExportFile;
    expect(parsed.onThisPhone).toEqual({ status: 'unreadable' });
    expect(parsed.exportedAt).toBe('2026-12-26T12:00:00.000Z');
    expect(parsed.schemaVersion).toBe(1);
  });

  it('tells a file that could not be shared apart from no file at all', async () => {
    const r = run(
      {},
      disk({
        share: async () => {
          throw new Error('share failed');
        },
      }),
    );
    expect(await runMemberExport(A, r.deps)).toEqual({ kind: 'share_failed' });
    expect(r.d.files.size).toBe(0);
  });

  it('never throws, whatever a dependency does', async () => {
    const r = run({
      request: async () => {
        throw new Error('unexpected');
      },
    });
    expect(await runMemberExport(A, r.deps)).toEqual({ kind: 'failed' });
  });
});

describe('the export never reaches a log, analytics or a crash report', () => {
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const files = [
    ['services', 'accountExport.ts'],
    ['services', 'accountExportFile.ts'],
    ['services', 'localMemberData.ts'],
    ['components', 'profile', 'DownloadMyDataRow.tsx'],
    ['components', 'profile', 'DownloadMyDataScreen.tsx'],
  ];
  it('no export module logs, tracks or reports anything', () => {
    for (const parts of files) {
      const code = strip(readFileSync(join(__dirname, '..', '..', ...parts), 'utf8'));
      expect(code, parts.join('/')).not.toMatch(/console\.|Sentry|captureException|captureMessage|track\(|logEvent|breadcrumb/i);
      // No analytics, logging or crash-reporting module is imported at all.
      expect(code, parts.join('/')).not.toMatch(/(from|import\()\s*['"][^'"]*(analytics|telemetry|logger|sentry|crash)[^'"]*['"]/i);
    }
  });
  it('the file is written only inside the app cache, in one named folder', () => {
    const code = strip(readFileSync(join(__dirname, '..', 'accountExportFile.ts'), 'utf8'));
    expect(code).toContain('new Directory(Paths.cache, folder)');
    expect(code).not.toMatch(/Paths\.document|documentDirectory|bundle|MediaLibrary/);
    expect(EXPORT_FOLDER_NAME).toBe('member-data-export');
  });
  it('a thrown error never carries the export out: outcomes hold a kind and nothing else', async () => {
    const d = disk({
      share: async () => {
        throw new Error(SECRET_VALUE);
      },
    });
    const out = await runMemberExport(A, {
      file: d.deps,
      request: async () => ({ kind: 'ready', document }),
      readPhone: async () => ({ status: 'none' }),
      currentUserId: () => A,
    });
    expect(JSON.stringify(out)).not.toContain(SECRET_VALUE);
    expect(Object.keys(out)).toEqual(['kind']);
  });
});
