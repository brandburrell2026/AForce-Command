/**
 * When the app shell must be rebuilt because the person using it changed.
 *
 * Everything under the shell holds one member's state in memory: the app
 * store, the server cache, the navigation stack, any open sheet. Storage
 * scoping protects what is on disk; it does nothing for a screen that is
 * already showing A's data when B signs in. Rebuilding the shell is the one
 * step that drops all of it at once.
 *
 * The rule: the shell is rebuilt when a member who was signed in is no longer
 * the current member — A signs out, or A is replaced by B directly. It is NOT
 * rebuilt for a first sign-in on a signed-out shell: that shell holds nobody's
 * account data, and rebuilding it would replay the opening and discard what
 * the person just entered on the way in.
 *
 * Pure, so the rule can be tested without mounting the app.
 */

export interface ShellSession {
  /** The member this shell was last showing, or null if nobody. */
  readonly member: string | null;
  /** Counts departures. A new value means a new shell. */
  readonly epoch: number;
}

export const INITIAL_SHELL_SESSION: ShellSession = { member: null, epoch: 0 };

/** Fold the authentication authority's current answer into the session. */
export function advanceShellSession(
  prev: ShellSession,
  userId: string | null | undefined,
): ShellSession {
  const member = typeof userId === 'string' && userId.length > 0 ? userId : null;
  if (member === prev.member) return prev;
  const departed = prev.member !== null;
  return { member, epoch: departed ? prev.epoch + 1 : prev.epoch };
}

/**
 * The React key for the shell. Staging keeps the key it has always had (one
 * shell per identity, signed-out included); every other build gets one shell
 * per departure.
 */
export function shellSessionKey(input: {
  staging: boolean;
  userId: string | null | undefined;
  session: ShellSession;
}): string {
  if (input.staging) return input.userId ?? 'signed-out';
  return `shell-${input.session.epoch}`;
}
