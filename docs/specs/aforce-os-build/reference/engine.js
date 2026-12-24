/* AFORCE hydration engine v1. Pure functions: no DOM, no network, no brand names.
   Units: US fl oz, lb, degrees F, minutes. Works in the browser (window.HydrationEngine) and Node.
   Values under PENDING are placeholders. A sports dietitian or physician must sign them off before release. */
(function (root) {
  const SOURCED = {
    baseMale: 101,            // drinks per day, National Academies 2005 (young men)
    baseFemale: 74,           // drinks per day, National Academies 2005 (young women)
    starterRate: 20,          // oz/h, low end of ~200 mL every 15-20 min, NATA 2017
    minSweat: 17,             // oz/h, 0.5 L/h, low end of adult range, NATA 2017
    maxSweat: 135,            // oz/h, 4.0 L/h, high end of adult range, NATA 2017
    maxLossPct: 2             // % body mass, ACSM 2007 and NATA 2017
  };
  const PENDING = {
    refMale: 175, refFemale: 145, // lb, weight at which no adjustment applies
    weightShare: 0.5,         // share of the % weight difference passed to the base
    weightCap: 0.10,          // adjustment never exceeds +/-10%
    heatAt: 82, heatAdd: 8,   // F, oz
    hourlyCap: 32,            // oz in any 60 minutes
    dayCap: 150,              // oz
    band: 0.06,               // half-width of the target range
    minTestMin: 30,           // shortest usable sweat test
    testsNeeded: 2,           // matching tests before a rate is called personal
    tempMatch: 10,            // F, how close test conditions must be
    nextDrink: 16             // largest single suggestion
  };
  const OZ_PER_LB = 15.34;    // 1 lb of sweat is 453.6 mL
  const CONFIG = Object.assign({}, SOURCED, PENDING);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r5 = v => Math.round(v / 5) * 5;
  const median = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const num = v => v === '' || v == null || !isFinite(+v) ? null : +v;

  /* One rule for every brand: any non-alcoholic drink counts its full volume. */
  const credit = (kind, oz) => kind === 'alcohol' ? 0 : oz;

  function sweatTest(t, C = CONFIG) {
    const pre = num(t.pre), post = num(t.post), drank = num(t.drank) || 0, urine = num(t.urine) || 0, min = num(t.minutes);
    if (!pre || !post || !min || pre < 60 || post < 60 || drank < 0 || urine < 0 || min < 0) return { ok: false, code: 'missing', msg: 'Add both weights and the time.' };
    const lost = pre - post, pct = lost / pre * 100;
    if (Math.abs(pct) > 8) return { ok: false, code: 'check', msg: 'Those weights are too far apart. Check them and try again.' };
    if (min < C.minTestMin) return { ok: false, code: 'short', msg: `Too short to use. Test a session of ${C.minTestMin} minutes or more.` };
    if (lost < 0) return { ok: false, code: 'gained', pct, msg: 'You gained weight, so you drank more than you lost. Drink less next time. This test is not used.' };
    const sweat = lost * OZ_PER_LB + drank - urine, rate = sweat / (min / 60);
    if (rate < C.minSweat || rate > C.maxSweat) return { ok: false, code: 'range', rate, pct, msg: 'That is outside the usual adult range. Check the numbers and test again.' };
    return { ok: true, code: pct > C.maxLossPct ? 'high-loss' : 'ok', rate, sweat, pct,
      msg: pct > C.maxLossPct ? 'You lost more than 2% of your body weight. Drink earlier in a session like this.' : 'Good test. You stayed within 2% of your body weight.' };
  }

  function personalRate(tests, session, C = CONFIG) {
    const m = (tests || []).filter(t => t.activity === session.activity && Math.abs(t.temp - session.temp) <= C.tempMatch)
      .map(t => sweatTest(t, C)).filter(r => r.ok).map(r => r.rate);
    return { count: m.length, rate: m.length >= C.testsNeeded ? median(m) : null };
  }

  function target(p, day, tests, C = CONFIG) {
    if (p.age != null && p.age < 18) return { status: 'adult-only', low: null, high: null, layers: [] };
    if (p.clinician) return { status: 'clinician', low: null, high: null, layers: [] };
    const layers = [], w = num(p.weight), male = p.sex === 'male', female = p.sex === 'female';
    const base = male ? C.baseMale : female ? C.baseFemale : (C.baseMale + C.baseFemale) / 2;
    layers.push({ key: 'base', label: male ? 'Starting point, men' : female ? 'Starting point, women' : 'Starting point, sex not given', oz: base });
    if (w && (male || female)) {
      const ref = male ? C.refMale : C.refFemale;
      layers.push({ key: 'weight', label: `Your weight, ${Math.round(w)} lb`, oz: base * clamp((w - ref) / ref * C.weightShare, -C.weightCap, C.weightCap) });
    }
    const s = day.session, temp = num(day.temp);
    if (temp != null && temp >= C.heatAt) layers.push({ key: 'heat', label: `Heat, ${temp}°F`, oz: C.heatAdd });
    let status = 'starting', during = null, rate = null, tested = 0;
    if (s && s.minutes > 0) {
      const pr = personalRate(tests, { activity: s.activity, temp: temp == null ? 70 : temp }, C);
      tested = pr.count; rate = pr.rate || C.starterRate; if (pr.rate) status = 'personal';
      const need = rate * s.minutes / 60;
      during = { rate, need, perHour: Math.min(rate, C.hourlyCap), sip: Math.min(rate, C.hourlyCap) / 4, after: Math.max(0, need - Math.min(rate, C.hourlyCap) * s.minutes / 60) };
      layers.push({ key: 'session', label: `${s.name}, ${s.minutes} min${pr.rate ? ', your sweat rate' : ''}`, oz: need });
    }
    const raw = layers.reduce((a, l) => a + l.oz, 0), mid = Math.min(raw, C.dayCap);
    const low = r5(mid * (1 - C.band)), high = Math.min(C.dayCap, r5(mid * (1 + C.band)));
    return { status, low, high, mid, capped: raw > C.dayCap, layers, during, tested };
  }

  /* Suggests the next drink. Never asks anyone to catch up. t and now are minutes since midnight. */
  function next(tg, logs, now, C = CONFIG) {
    const total = logs.reduce((a, l) => a + credit(l.kind, l.oz), 0);
    const hour = logs.filter(l => now - l.t >= 0 && now - l.t < 60).reduce((a, l) => a + credit(l.kind, l.oz), 0);
    if (tg.low == null) return { code: tg.status, oz: 0, total, hour };
    if (total > tg.high) return { code: 'above', oz: 0, total, hour };
    if (total >= tg.low) return { code: 'reached', oz: 0, total, hour };
    if (hour >= C.hourlyCap) return { code: 'pause', oz: 0, total, hour };
    if (now >= 21 * 60) return { code: 'evening', oz: 0, total, hour };
    const oz = Math.floor(Math.min(C.nextDrink, tg.low - total, C.hourlyCap - hour) / 2) * 2;
    return { code: oz >= 4 ? 'drink' : 'reached', oz: oz >= 4 ? oz : 0, total, hour };
  }
  /* Adapters: feed the app's existing HydroScan and Hydration screens without redesigning them.
     ring(): one target number for the current ring. The low end is used, so a full ring means "in range".
     target is null when no range is allowed; show the ring's existing "Collecting" state.
     tier(): same shape as the app's current tierOf(). */
  function ring(tg, logs) {
    const total = logs.reduce((a, l) => a + credit(l.kind, l.oz), 0);
    return { intake: total, target: tg.low, fill: tg.low ? Math.min(1, total / tg.low) : 0 };
  }
  const tier = kind => ({ counts: kind !== 'alcohol', tag: kind === 'alcohol' ? ' \u00b7 not counted' : '', say: '' });
  const api = { ring, tier, CONFIG, SOURCED, PENDING, credit, sweatTest, personalRate, target, next };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HydrationEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
