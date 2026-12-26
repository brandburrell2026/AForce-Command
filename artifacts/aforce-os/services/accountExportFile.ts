/**
 * Handing a member their data file (SS-04 stage 5): write it to the app's
 * private cache, open the system share sheet, then delete it.
 *
 * The file exists only between "the export is complete" and "the share sheet
 * has closed". It is deleted whether the member shared it or cancelled, and
 * whether or not sharing threw. A file left behind by an app that was closed
 * mid-export is removed by `purgeExportFiles`, which the Profile row calls
 * every time it mounts and before every new export.
 *
 * The folder is inside the app's own cache: other apps cannot read it, and
 * the system does not back it up.
 *
 * Nothing here logs or reports. Failures become an outcome kind only.
 */
import {
  MEMBER_EXPORT_FILE_NAME,
  buildMemberExportFile,
  type AccountExportOutcome,
  type MemberExportFile,
} from './accountExport';
import type { PhoneSection } from './localMemberData';

/** The one folder export files are ever written to, inside the app cache. */
export const EXPORT_FOLDER_NAME = 'member-data-export';

export interface ExportFileDeps {
  /** Whether this device can open a share sheet for a file. */
  canShare(): Promise<boolean>;
  /** Writes `text` to a new private file and returns its address. */
  write(folder: string, name: string, text: string): Promise<string>;
  /** Opens the share sheet. Resolves when it closes, shared or not. */
  share(uri: string): Promise<void>;
  /** Deletes the export folder and everything in it. Safe when absent. */
  removeFolder(folder: string): Promise<void>;
}

export type ShareExportOutcome =
  /** The share sheet opened and has closed. The temporary copy is gone. */
  | { readonly kind: 'handed_over' }
  /** This device cannot share a file. Nothing was written. */
  | { readonly kind: 'cannot_share' }
  /** Writing or sharing failed. The temporary copy is gone. */
  | { readonly kind: 'failed' }
  /** The file was handed over or failed, and the temporary copy could not be deleted. */
  | { readonly kind: 'cleanup_failed'; readonly shared: boolean };

/** Removes any export file left on this phone. Never throws. */
export async function purgeExportFiles(deps: ExportFileDeps): Promise<boolean> {
  try {
    await deps.removeFolder(EXPORT_FOLDER_NAME);
    return true;
  } catch {
    return false;
  }
}

/** Writes, shares and deletes. Never throws. */
export async function shareMemberExportFile(file: MemberExportFile, deps: ExportFileDeps): Promise<ShareExportOutcome> {
  try {
    if (!(await deps.canShare())) return { kind: 'cannot_share' };
  } catch {
    return { kind: 'cannot_share' };
  }
  // Start from an empty folder: nothing from an interrupted export survives.
  await purgeExportFiles(deps);

  let shared = false;
  try {
    const uri = await deps.write(EXPORT_FOLDER_NAME, MEMBER_EXPORT_FILE_NAME, JSON.stringify(file, null, 2));
    await deps.share(uri);
    shared = true;
  } catch {
    shared = false;
  }
  const cleaned = await purgeExportFiles(deps);
  if (!cleaned) return { kind: 'cleanup_failed', shared };
  return shared ? { kind: 'handed_over' } : { kind: 'failed' };
}

/** Everything one tap on "Prepare my file" can end in. */
export type DownloadOutcome =
  | { readonly kind: 'handed_over' }
  | { readonly kind: 'cannot_share' }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'rate_limited' }
  | { readonly kind: 'signed_out' }
  /** No file was made. */
  | { readonly kind: 'failed' }
  /** A file was made and could not be shared. The temporary copy is gone. */
  | { readonly kind: 'share_failed' }
  | { readonly kind: 'cleanup_failed' };

export interface RunExportDeps {
  readonly file: ExportFileDeps;
  readonly request: (userId: string) => Promise<AccountExportOutcome>;
  readonly readPhone: (userId: string) => Promise<PhoneSection>;
  /** Who is signed in right now. Asked again after the export arrives. */
  readonly currentUserId: () => string | null;
  readonly now?: () => Date;
}

/**
 * One whole export for `userId`: ask the server, read this phone, build the
 * file, share it, delete it. Never throws.
 *
 * Order matters:
 *   - The share check comes first, so a device that cannot share never
 *     spends one of the member's attempts.
 *   - No file is built unless the server export is complete.
 *   - If the signed-in member changed while the export was in flight, the
 *     export is dropped: it belongs to someone who is no longer here.
 */
export async function runMemberExport(userId: string, deps: RunExportDeps): Promise<DownloadOutcome> {
  try {
    if (!userId || deps.currentUserId() !== userId) return { kind: 'signed_out' };
    let canShare = false;
    try {
      canShare = await deps.file.canShare();
    } catch {
      canShare = false;
    }
    if (!canShare) return { kind: 'cannot_share' };

    const server = await deps.request(userId);
    if (server.kind !== 'ready') return { kind: server.kind };

    let phone: PhoneSection;
    try {
      phone = await deps.readPhone(userId);
    } catch {
      phone = { status: 'unreadable' };
    }
    if (deps.currentUserId() !== userId) return { kind: 'failed' };

    const shared = await shareMemberExportFile(buildMemberExportFile(server.document, phone, deps.now?.()), deps.file);
    switch (shared.kind) {
      case 'handed_over':
        return { kind: 'handed_over' };
      case 'cannot_share':
        return { kind: 'cannot_share' };
      case 'cleanup_failed':
        return { kind: 'cleanup_failed' };
      case 'failed':
      default:
        return { kind: 'share_failed' };
    }
  } catch {
    return { kind: 'failed' };
  }
}

/** The real dependencies. Loaded lazily so tests of the logic stay Expo-free. */
export async function defaultExportFileDeps(): Promise<ExportFileDeps> {
  const [{ Directory, File, Paths }, Sharing] = await Promise.all([
    import('expo-file-system'),
    import('expo-sharing'),
  ]);
  const folderOf = (folder: string) => new Directory(Paths.cache, folder);
  return {
    canShare: () => Sharing.isAvailableAsync(),
    write: async (folder, name, text) => {
      const dir = folderOf(folder);
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      const file = new File(dir, name);
      file.create({ overwrite: true });
      file.write(text);
      return file.uri;
    },
    share: (uri) =>
      Sharing.shareAsync(uri, { mimeType: 'application/json', UTI: 'public.json' }),
    removeFolder: async (folder) => {
      const dir = folderOf(folder);
      if (dir.exists) dir.delete();
    },
  };
}
