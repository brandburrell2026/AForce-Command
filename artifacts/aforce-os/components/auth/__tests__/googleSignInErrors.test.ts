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

describe('the referral claim survives the bridge installing its own getter', () => {
  const CODE = code('components/auth/SignUpScreenV2.tsx');
  const CLAIM = CODE.slice(CODE.indexOf('const tryClaimReferral'), CODE.indexOf('const handleGoogle'));

  it('a claim cancelled before it was sent is sent once more, and only for that reason', () => {
    expect(CLAIM.match(/await claimReferral\(\{ code: normalized \}\)/g)?.length).toBe(2);
    expect(CLAIM).toMatch(/name !== 'AuthChangedError'\) throw err;\s*await claimReferral/);
    expect(CLAIM.match(/setAuthTokenGetter\(/g)?.length).toBe(1);
  });

  it('and still never blocks entering the app', () => {
    expect(CLAIM).toMatch(/\} catch \{\s*\}\s*\}, \[referralCode, getToken\]\);/);
  });
});
