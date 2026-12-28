/**
 * A FAILED GOOGLE SIGN-IN SHOWS OUR LINE, NOT THE EXCEPTION'S.
 *
 * Source-level, like the other suites here: the screens pull in react-native
 * and Clerk, which do not load in node. The rule for what text is safe to
 * show is executed for real in utils/__tests__/clerkErrors.test.ts; what is
 * pinned here is that both screens go through it and neither puts a raw
 * exception message on screen.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..', '..');
const code = (p: string) =>
  readFileSync(join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe.each([
  ['components/auth/SignInScreenV2.tsx', 'auth.v2.signin_err_google'],
  ['components/auth/SignUpScreenV2.tsx', 'auth.v2.signup_err_google'],
  ['components/auth/ResetPasswordScreenV2.tsx', 'auth.v2.reset_err_fallback'],
])('%s', (file, fallbackKey) => {
  const CODE = code(file);

  it('never shows an exception message or its text form', () => {
    expect(CODE).not.toMatch(/\berr(or)?\??\.message\b/);
    expect(CODE).not.toMatch(/String\(\s*err(or)?\s*\)/);
    expect(CODE).not.toMatch(/JSON\.stringify\(\s*err(or)?\b/);
  });

  it('every failure line is the vetted Clerk message or a localized fallback', () => {
    // Every line that puts a caught failure on screen.
    const shown = CODE.split('\n').filter((line) => /setSubmitError\(/.test(line) && /\berr\b/.test(line));
    const viaMessage = CODE.split('\n').filter((line) => /const message = .*\berr\b/.test(line));
    expect(shown.length + viaMessage.length).toBeGreaterThan(0);
    for (const line of [...shown, ...viaMessage]) expect(line).toMatch(/extractClerkError\(err\)\s*\?\?\s*t\('auth\.v2\./);
    expect(CODE).toContain(`extractClerkError(err) ?? t('${fallbackKey}')`);
  });

  it('writes nothing to the console', () => {
    expect(CODE).not.toMatch(/console\.\w+\(/);
  });
});

describe('a referral claim is never replayed under another account', () => {
  // If the registered getter changes while the claim waits for its token, the
  // claim is cancelled before it is sent. That change can be a sign-out or a
  // different member signing in, and nothing here can tell which, so the claim
  // is not sent again. A best-effort referral is allowed to be lost.
  const CODE = code('components/auth/SignUpScreenV2.tsx');
  const CLAIM = CODE.slice(CODE.indexOf('const tryClaimReferral'), CODE.indexOf('const handleGoogle'));

  it('the claim is sent at most once per attempt', () => {
    expect(CLAIM.match(/claimReferral\(/g)?.length).toBe(1);
    expect(CLAIM.match(/setAuthTokenGetter\(/g)?.length).toBe(1);
    expect(CLAIM).not.toMatch(/\b(for|while|do)\b\s*[({]/);
    expect(CLAIM).not.toMatch(/retry|again/i);
  });

  it('a cancelled claim is not singled out for another try', () => {
    expect(CODE).not.toContain('AuthChangedError');
    expect(CLAIM).not.toMatch(/catch\s*\(/);
  });

  it('every failure, cancellation included, is dropped without blocking entry to the app', () => {
    expect(CLAIM).toMatch(/await claimReferral\(\{ code: normalized \}\);\s*\} catch \{\s*\}\s*\}, \[referralCode, getToken\]\);/);
  });
});
