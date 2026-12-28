/**
 * WHAT A SIGN-IN FAILURE MAY SHOW A MEMBER.
 *
 * Clerk writes the entries of `errors[]` to be read by the person signing in.
 * The top-level `.message` of an exception is written for nobody in
 * particular and can carry request detail, so it is not shown: the screen
 * falls back to its own localized line instead.
 */
import { describe, expect, it } from 'vitest';
import { extractClerkError } from '../clerkErrors';

const SENTINEL = 'SENTINEL-raw-exception https://clerk.invalid/v1/client?__session=SENTINELsessionid';

describe('extractClerkError', () => {
  it('shows the long message Clerk wrote for the member', () => {
    expect(extractClerkError({ errors: [{ message: 'short', longMessage: 'Password is incorrect.' }] })).toBe('Password is incorrect.');
  });

  it('falls back to the short message of the same entry', () => {
    expect(extractClerkError({ errors: [{ message: 'Password is incorrect.' }] })).toBe('Password is incorrect.');
  });

  it('a structured error never falls through to the raw top-level message', () => {
    expect(extractClerkError({ message: SENTINEL, errors: [{ longMessage: 'Password is incorrect.' }] })).toBe('Password is incorrect.');
    expect(extractClerkError({ message: SENTINEL, errors: [{}] })).toBeNull();
    expect(extractClerkError({ message: SENTINEL, errors: [] })).toBeNull();
  });

  it('a plain exception yields nothing, so the caller shows its own line', () => {
    expect(extractClerkError(new Error(SENTINEL))).toBeNull();
    expect(extractClerkError(new TypeError(SENTINEL))).toBeNull();
    expect(extractClerkError({ message: SENTINEL })).toBeNull();
  });

  it('non-text entries are not coerced into text', () => {
    expect(extractClerkError({ errors: [{ longMessage: { toString: () => SENTINEL } }] })).toBeNull();
    expect(extractClerkError({ errors: [{ message: 42 }] })).toBeNull();
  });

  it.each([null, undefined, SENTINEL, 0, false])('%s is not an error to show', (value) => {
    expect(extractClerkError(value)).toBeNull();
  });
});
