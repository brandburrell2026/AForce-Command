/**
 * Counts every change of the signed-in session's token source: a sign-out, a
 * sign-in, one member replacing another. `authToken.setTokenGetter` is the
 * only thing that advances it.
 *
 * A request reads the number when it starts and again when its answer
 * arrives. If the two differ, the answer belongs to a session that is no
 * longer the current one (including the same member signing out and back in)
 * and must not be delivered.
 *
 * Kept apart from `authToken` so that code holding only this number learns
 * nothing about the token, and holds nothing else: no member, no token.
 */
let epoch = 0;

export function getAuthSessionEpoch(): number {
  return epoch;
}

/** Called by `authToken.setTokenGetter` when the registered getter changes. */
export function advanceAuthSessionEpoch(): void {
  epoch += 1;
}
