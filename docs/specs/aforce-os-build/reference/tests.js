/* Runs in the page and with: node tests.js */
(function (root) {
  const H = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.HydrationEngine;
  const M = { sex: 'male', weight: 175 }, F = { sex: 'female', weight: 145 }, cool = { temp: 65 };
  const run = { name: 'Run', activity: 'run', minutes: 45 }, near = (a, b, d) => Math.abs(a - b) <= d;
  const T = { activity: 'run', temp: 84, pre: 175, post: 174, drank: 16, urine: 0, minutes: 45 };
  const at = (oz, t, kind) => ({ oz, t, kind: kind || 'water' });
  const cases = [
    ['Men and women start from different numbers', () => H.target(M, cool, []).mid === 101 && H.target(F, cool, []).mid === 74],
    ['No one is handed the old flat 96 oz', () => H.target(F, cool, []).high < 96],
    ['Sex not given falls between the two', () => { const m = H.target({}, cool, []).mid; return m > 74 && m < 101; }],
    ['A heavier member gets more, a lighter one less', () => H.target({ sex: 'male', weight: 200 }, cool, []).mid > 101 && H.target({ sex: 'male', weight: 150 }, cool, []).mid < 101],
    ['Weight never moves the base more than 10%', () => near(H.target({ sex: 'male', weight: 400 }, cool, []).mid, 111.1, .01)],
    ['Heat adds only from 82°F', () => H.target(M, { temp: 81 }, []).mid === 101 && H.target(M, { temp: 82 }, []).mid === 109],
    ['A 1 lb loss with 16 oz drunk in 45 min is about 42 oz an hour', () => near(H.sweatTest(T).rate, 41.8, .1)],
    ['Bathroom breaks are subtracted', () => H.sweatTest({ ...T, urine: 6 }).rate < H.sweatTest(T).rate],
    ['Weight gain is flagged as overdrinking and not used', () => { const r = H.sweatTest({ ...T, post: 176 }); return !r.ok && r.code === 'gained'; }],
    ['Losing over 2% is flagged', () => H.sweatTest({ ...T, post: 171, minutes: 90 }).code === 'high-loss'],
    ['Short, missing and mistyped tests are rejected', () => ['short', 'missing', 'check'].join() === [{ ...T, minutes: 20 }, { ...T, post: '' }, { ...T, post: 147 }].map(t => H.sweatTest(t).code).join()],
    ['One test is not enough to be called personal', () => H.target(M, { temp: 84, session: run }, [T]).status === 'starting'],
    ['Two matching tests are', () => H.target(M, { temp: 84, session: run }, [T, T]).status === 'personal'],
    ['Hot-weather tests are not used on a cold day', () => H.target(M, { temp: 50, session: run }, [T, T]).status === 'starting'],
    ['Run tests are not used for basketball', () => H.target(M, { temp: 84, session: { ...run, activity: 'basketball' } }, [T, T]).status === 'starting'],
    ['The daily cap always holds', () => { const t = H.target({ sex: 'male', weight: 300 }, { temp: 95, session: { ...run, minutes: 240 } }, [{ ...T, temp: 95 }, { ...T, temp: 95 }]); return t.capped && t.high <= 150; }],
    ['Members who need a clinician get no number', () => H.target({ ...M, clinician: true }, cool, []).low === null],
    ['Under 18 gets no number', () => H.target({ ...M, age: 17 }, cool, []).low === null],
    ['Every brand counts the same, alcohol counts zero', () => H.credit('sports', 20) === H.credit('aforce', 20) && H.credit('alcohol', 12) === 0],
    ['32 oz in an hour stops the prompts', () => H.next(H.target(M, cool, []), [at(32, 600)], 630).code === 'pause'],
    ['No single prompt breaks the hourly limit', () => { const n = H.next(H.target(M, cool, []), [at(24, 600)], 630); return n.oz === 8; }],
    ['No catching up after 9 PM', () => H.next(H.target(M, cool, []), [at(20, 600)], 1290).code === 'evening'],
    ['The current ring gets one number and fills at the low end', () => { const t = H.target(F, cool, []), r = H.ring(t, [at(t.low, 600)]); return r.target === t.low && r.fill === 1; }],
    ['The current ring shows no target when a clinician is needed', () => H.ring(H.target({ ...F, clinician: true }, cool, []), [at(8, 600)]).target === null],
    ['Drink results keep the shape HydroScan already reads', () => H.tier('sports').counts && H.tier('coffee').counts && !H.tier('alcohol').counts && H.tier('sports').tag === ''],
    ['Above the range says stop', () => H.next(H.target(F, cool, []), [at(60, 400), at(40, 700)], 900).code === 'above']
  ];
  const results = cases.map(([name, f]) => { let ok = false; try { ok = !!f(); } catch (e) {} return { name, ok }; });
  root.HydrationTests = results;
  if (typeof module !== 'undefined' && module.exports) { results.forEach(r => console.log(r.ok ? 'PASS' : 'FAIL', r.name)); process.exitCode = results.every(r => r.ok) ? 0 : 1; }
})(typeof window !== 'undefined' ? window : globalThis);
