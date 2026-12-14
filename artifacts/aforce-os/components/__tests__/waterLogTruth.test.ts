/**
 * A screen says "logged" only for a log that landed.
 *
 * `logIntake` catches its own errors and resolves either way: it returns the
 * server's log id on success and null otherwise. A screen that ignores the
 * return value and celebrates has claimed a save that may not have happened.
 * These are source guards for the two older surfaces that did exactly that.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('old Scan screen', () => {
  const src = code(read('components/scan/HydrationScanScreenV2.tsx'));
  it('every success flash after a log is conditional on the returned id', () => {
    const calls = src.match(/logIntake\(/g) ?? [];
    const guarded = src.match(/if \(await logIntake\([^;]*\)\) triggerSuccessFlash\(\);/g) ?? [];
    expect(calls.length).toBe(3);
    expect(guarded.length).toBe(3);
  });
  it('no unconditional flash follows an awaited log', () => {
    expect(/await logIntake\([^;]*\);\s*triggerSuccessFlash\(\);/.test(src)).toBe(false);
  });
});

describe('Recovery Coach', () => {
  const route = code(read('app/recovery-coach.tsx'));
  const screen = code(read('components/recoveryCoach/RecoveryCoachScreen.tsx'));
  it('the route tells the screen whether the write was accepted', () => {
    expect(route).toMatch(/onPrimary=\{async \(\) => \{[\s\S]*?const id = await logIntake\('water'[\s\S]*?return id != null \|\| queued;/);
  });
  it('the screen acknowledges a writing parent only when it resolves true', () => {
    expect(screen).toContain('.then((accepted) => { if (accepted) acknowledge(); })');
    // the only other acknowledge() is the no-parent-write path
    expect(screen.match(/acknowledge\(\);/g) ?? []).toHaveLength(2);
    expect(screen).toMatch(/if \(!outcome\) \{\s*acknowledge\(\);\s*return;\s*\}/);
  });
  it('a second tap while the write is in flight is refused', () => {
    expect(screen).toContain('if (ackAt !== null || primaryInFlightRef.current) return;');
  });
});
