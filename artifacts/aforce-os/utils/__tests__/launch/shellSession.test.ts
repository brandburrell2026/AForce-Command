import { describe, it, expect } from 'vitest';
import {
  INITIAL_SHELL_SESSION,
  advanceShellSession,
  shellSessionKey,
  type ShellSession,
} from '@/utils/launch/shellSession';

/** Replay a sequence of Clerk answers and return the shell key after each. */
function keys(answers: Array<string | null | undefined>, staging = false): string[] {
  let session: ShellSession = INITIAL_SHELL_SESSION;
  return answers.map((userId) => {
    session = advanceShellSession(session, userId);
    return shellSessionKey({ staging, userId, session });
  });
}

describe('the app shell is rebuilt when the member changes (every build)', () => {
  it('A → sign out → B: A’s shell is gone before B arrives', () => {
    const [a, out, b] = keys(['user_A', null, 'user_B']);
    expect(out, 'sign-out must rebuild the shell').not.toBe(a);
    expect(b, 'B signs in on the already-clean shell').toBe(out);
  });

  it('A → B directly rebuilds the shell', () => {
    const [a, b] = keys(['user_A', 'user_B']);
    expect(b).not.toBe(a);
  });

  it('A → sign out → A still rebuilds: the signed-out shell must not hold A', () => {
    const [a, out] = keys(['user_A', null, 'user_A']);
    expect(out).not.toBe(a);
  });

  it('a first sign-in does not rebuild the shell', () => {
    const [out, a] = keys([null, 'user_A']);
    expect(a, 'no replayed opening, no lost onboarding state').toBe(out);
  });

  it('re-rendering with the same member never rebuilds', () => {
    const all = keys(['user_A', 'user_A', 'user_A']);
    expect(new Set(all).size).toBe(1);
    const session = advanceShellSession(INITIAL_SHELL_SESSION, 'user_A');
    expect(advanceShellSession(session, 'user_A')).toBe(session);
  });

  it('a missing or empty id is "nobody", not a member', () => {
    expect(new Set(keys([null, undefined, ''])).size).toBe(1);
    const [a, gone] = keys(['user_A', '']);
    expect(gone).not.toBe(a);
  });

  it('every departure gets a new shell, however many there are', () => {
    const all = keys(['user_A', null, 'user_B', null, 'user_A', 'user_B']);
    expect(all).toEqual(['shell-0', 'shell-1', 'shell-1', 'shell-2', 'shell-2', 'shell-3']);
  });

  it('staging keeps the key it has always had', () => {
    expect(keys(['user_A', null, 'user_B'], true)).toEqual(['user_A', 'signed-out', 'user_B']);
  });
});
