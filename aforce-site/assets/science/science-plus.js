/* AFORCE Science: behavior for the added sections. Facts come from science-data.js. */
(function () {
  'use strict';
  var D = window.AFORCE_SCIENCE; if (!D) return;
  var $ = function (id) { return document.getElementById(id); }, F = D.flavors, KEYS = Object.keys(F);
  var IMG = (document.currentScript.src.indexOf('/assets/science/') > -1 ? '/assets/science/' : 'img/');
  var calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  var has = function (v) { return v !== null && v !== undefined; };
  var val = function (v, u) { return has(v) ? v + ' ' + u : 'Not declared'; };
  var link = function (u, t) { return '<a href="' + u + '" target="_blank" rel="noopener">' + t + ' ↗</a>'; };
  var ln = function (rows) { return '<dl class="ln">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>'; };

  /* ---------- FORMULA PASSPORT ---------- */
  var s = { fmt: 'sticks', f: 'red' }, box = $('passport');
  var q = new URLSearchParams(location.search), code = q.get('batch'), batch = code && Object.prototype.hasOwnProperty.call(D.batches, code) ? D.batches[code] : null;
  /* open on the product in the link, or on the one last looked at in the shop */
  if (!q.has('flavor') && !q.has('format')) try { q = new URLSearchParams(sessionStorage.getItem('aforce-view') || ''); } catch (e) {}
  if (KEYS.indexOf(q.get('flavor')) > -1) s.f = q.get('flavor');
  if (q.get('format') === 'cans') s.fmt = 'cans';
  if (batch) { s.f = batch.flavor; s.fmt = batch.format; }
  function keep() { try { sessionStorage.setItem('aforce-view', 'format=' + s.fmt + '&flavor=' + s.f); } catch (e) {} }
  /* a report counts as published only when it is approved and names its product, flavor, batch, lab, method and date */
  function proven(t) { return t.status === 'done' && ['result', 'url', 'format', 'flavor', 'batch', 'lab', 'method', 'date'].every(function (k) { return !!t[k]; }); }
  /* one line on what each ingredient does in the formula: its job, never a health effect */
  var JOB = { 'Evaporated coconut water powder': 'The base. First on the list.', 'organic agave inulin': 'Where the dietary fiber comes from.', 'magnesium citrate': 'Magnesium.', 'calcium citrate': 'Calcium.', 'potassium carbonate': 'Potassium.', 'natural flavoring': 'The flavor.', 'allulose': 'Rounds out the sweetness.', 'organic stevia extract': 'Sweetness from the stevia leaf.', 'citric acid': 'A clean, tart finish.', 'silicon dioxide': 'Keeps the powder flowing.', 'sea salt': 'A small amount of sodium.', 'chlorella': 'The signature.', 'dulse powder': 'The signature.', 'Irish moss powder': 'The signature.' };
  var list = function (x) { return x.replace(/\.$/, '').split(', '); };
  var cap = function (x) { return x.charAt(0).toUpperCase() + x.slice(1); };
  function shopURL() { return D.shop + '?format=' + s.fmt + '&flavor=' + s.f + '#collection'; }
  function facts() {
    var f = F[s.f], fm = D.formats[s.fmt], n = s.fmt === 'sticks' ? f.n : D.cans[s.f].panel, ing = s.fmt === 'sticks' ? f.ing : D.cans[s.f].ing;
    box.className = 'ps sp sp-' + s.f;
    $('psN').innerHTML = f.name + ' <span>&amp; ' + f.algae + '</span>';
    $('psS').textContent = n ? (D.labelApproved ? 'Values per ' + fm.one + ', from the approved label.' : 'Supplier values per ' + fm.one + ', pending final label.') : 'Ready-to-drink can. Coming soon.';
    $('psV').innerHTML = (n
      ? '<dl class="big4">' + [['Potassium', n.K], ['Magnesium', n.Mg], ['Calcium', n.Ca], ['Sodium', n.Na]].map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + (has(r[1]) ? r[1] + '<small>mg</small>' : '<small>Not declared</small>') + '</dd></div>'; }).join('') + '<div class="fb"><dt>Dietary fiber<small>From organic agave inulin</small></dt><dd>' + (has(n.fiber) ? n.fiber + '<small>g</small>' : '<small>Not declared</small>') + '</dd></div></dl>'
      : '<div class="ps-soon"><b>Final nutrition panel coming.</b><span>The can is its own formula and gets its own panel. Stick values do not apply to it.</span></div>')
      + ln((n ? [['Added sugars', val(n.added, 'g')], ['Total sugars', val(n.sugars, 'g')]] : []).concat([
        ['Formulation pH', '8.8+ target. Lab report to come'], ['Signature algae', f.algae + (n ? has(f.algaeMg) ? ', ' + f.algaeMg + ' mg' : ', amount not yet confirmed' : '')], ['Ingredients', ing ? list(ing).length + ', each listed' : 'Coming with the label'], ['Serving', fm.serving], ['Pack', fm.pack]]));
    var open = [].map.call($('psD').querySelectorAll('details'), function (d) { return d.open && d.dataset.k; });
    var fold = function (k, t, h) { return '<details data-k="' + k + '"' + (open.indexOf(k) > -1 ? ' open' : '') + '><summary>' + t + '</summary><div>' + h + '</div></details>'; };
    $('psD').innerHTML =
      (n ? fold('all', 'Full nutrition', ln([['Calories', has(n.cal) ? n.cal : 'Not declared'], ['Total fat', val(n.fat, 'g')], ['Total carbohydrate', val(n.carb, 'g')], ['Protein', val(n.protein, 'g')], ['Iron', val(n.iron, 'mg')]])) : '') +
      fold('ing', 'Ingredients', ing ? '<p class="lead2">Every ingredient, and its job.</p><ol class="igs">' + list(ing).map(function (x) { return '<li' + (JOB[x] === 'The signature.' ? ' class="sg"' : '') + '><b>' + cap(x) + '</b><span>' + (JOB[x] || '') + '</span></li>'; }).join('') + '</ol>' + (D.labelApproved ? '' : 'Planned formula. The final list will match the approved label.') : 'The can’s ingredient list will be published with its approved label.') +
      fold('prep', 'Preparation', fm.prep) +
      fold('res', 'Research and testing', '<div class="rws">' + [['ingredient', 'Signature ingredient', f.algae], ['formula', 'Minerals &amp; dietary fiber', n ? 'Explore the formulation science' : 'Stick values only. The can’s panel is coming'], ['tests', 'Verification standard', 'Explore product testing']].map(function (x) { return '<button type="button" class="rw" data-go="' + x[0] + '"><span>' + x[1] + '<small>' + x[2] + '</small></span><i aria-hidden="true">→</i></button>'; }).join('') + '</div>');
    $('psB').textContent = s.fmt === 'sticks' ? 'Choose ' + f.name + ' sticks' : 'Join the ' + f.name + ' can waitlist'; $('psB').href = shopURL();
    box.querySelectorAll('.ps-s img').forEach(function (i) { var on = i.dataset.f === s.f && i.dataset.t === s.fmt; i.classList.toggle('off', !on); i.alt = on ? 'AFORCE ' + f.name + ' & ' + f.algae + ' ' + fm.one : ''; });
  }
  if (box) {
    box.querySelector('.ps-s').innerHTML = KEYS.map(function (k) { return ['sticks', 'cans'].map(function (t) { return '<img class="off" data-f="' + k + '" data-t="' + t + '" src="' + IMG + 'p-' + (t === 'cans' ? 'can' : 'stick') + '-' + k + '.webp" alt="" width="1120" height="1400" loading="lazy">'; }).join(''); }).join('');
    box.querySelectorAll('input').forEach(function (i) {
      i.checked = i.value === (i.name === 'psf' ? s.fmt : s.f);
      i.addEventListener('change', function () { s[i.name === 'psf' ? 'fmt' : 'f'] = i.value; keep(); facts(); count(); $('psL').textContent = F[s.f].name + ', ' + D.formats[s.fmt].one + '. ' + $('psS').textContent; });
    });
    if (code) { var b = $('psK'); b.hidden = false; b.textContent = batch ? 'Batch ' + code + '. Made ' + batch.made + ', best by ' + batch.bestBy + '. ' : 'No published passport for that batch yet. The formulation below is the current planned formula.'; if (batch && batch.report) { var a = document.createElement('a'); a.className = 'tx'; a.href = batch.report; a.textContent = 'Open the report'; b.append(a); } }
    facts();
    /* all three sticks in one table. Sticks only: the can has its own formula */
    var all = function (t, g) { return '<tr><th scope="row">' + t + '</th>' + KEYS.map(function (k) { return '<td>' + g(F[k]) + '</td>'; }).join('') + '</tr>'; };
    var amt = function (t, k, u) { return all(t, function (f) { return has(f.n[k]) ? f.n[k] + ' ' + u : 'Not declared'; }); };
    $('psT').innerHTML = '<table><caption class="vh2">The three AFORCE hydration sticks, per stick</caption><thead><tr><td></td>' + KEYS.map(function (k) { return '<th scope="col" class="sp-' + k + '">' + F[k].name + '</th>'; }).join('') + '</tr></thead><tbody>'
      + all('Signature algae', function (f) { return f.algae; }) + all('Algae amount', function (f) { return has(f.algaeMg) ? f.algaeMg + ' mg' : 'Not yet confirmed'; })
      + amt('Potassium', 'K', 'mg') + amt('Magnesium', 'Mg', 'mg') + amt('Calcium', 'Ca', 'mg') + amt('Sodium', 'Na', 'mg') + amt('Dietary fiber', 'fiber', 'g') + amt('Added sugars', 'added', 'g') + amt('Total sugars', 'sugars', 'g')
      + '<tr><th scope="row"><span class="vh2">Open in the shop</span></th>' + KEYS.map(function (k) { return '<td><a class="tx" href="' + D.shop + '?format=sticks&amp;flavor=' + k + '#collection" aria-label="Choose ' + F[k].name + ' sticks">Choose</a></td>'; }).join('') + '</tr></tbody></table>';
    $('psTn').textContent = (D.labelApproved ? 'Values per stick, from the approved label.' : 'Supplier values per stick, pending final label.') + ' No finished-product lab results are published yet. More of a mineral does not mean better hydration.';
  }
  function choose(f, fmt) {
    s.f = f; if (fmt) s.fmt = fmt;
    box.querySelectorAll('input').forEach(function (i) { i.checked = i.value === (i.name === 'psf' ? s.fmt : s.f); });
    keep(); facts(); count();
  }
  /* figures settle into place when a passport opens */
  function count() {
    if (calm) return;
    box.querySelectorAll('.big4 dd').forEach(function (d) {
      var n = d.firstChild; if (!n || n.nodeType !== 3) return; var to = +(d.dataset.to = d.dataset.to || n.data), t0 = performance.now(); if (!(to > 0)) return;
      (function step(t) { var p = Math.min(1, Math.max(0, (t - t0) / 900)); n.data = p === 1 ? to : Math.round(to * (1 - Math.pow(1 - p, 4))); if (p < 1 && n.isConnected) requestAnimationFrame(step); })(t0);
      setTimeout(function () { n.data = to; }, 1000);
    });
    box.classList.remove('lit'); void box.offsetWidth; box.classList.add('lit');
  }

  /* ---------- INGREDIENT EXPLORER ---------- */
  var ODS = 'https://ods.od.nih.gov/factsheets/', NOPE = 'That AFORCE improves performance, treats any condition or produces a specific health outcome.';
  var FX = {
    k: { name: 'Potassium', sym: 'K', kind: 'Mineral', key: 'K', u: 'mg', what: 'An essential mineral, and the main one inside your cells.', why: 'It leads the AFORCE mineral profile.', role: 'Required for normal nerve transmission, muscle contraction and kidney function.', dv: '4,700 mg a day', know: 'People with kidney disease, or who take medicines that raise potassium, should ask their clinician first.', src: link(ODS + 'Potassium-HealthProfessional/', 'NIH, potassium') },
    mg: { name: 'Magnesium', sym: 'Mg', kind: 'Mineral', key: 'Mg', u: 'mg', what: 'An essential mineral that takes part in more than 300 enzyme systems.', why: 'A deliberate part of the mineral profile, sourced as magnesium citrate.', role: 'Contributes to normal muscle and nerve function and to energy production.', dv: '420 mg a day', know: 'NIH lists an adult upper limit of 350 mg a day for magnesium from supplements and medicines. Count every source you take.', src: link(ODS + 'Magnesium-HealthProfessional/', 'NIH, magnesium') },
    ca: { name: 'Calcium', sym: 'Ca', kind: 'Mineral', key: 'Ca', u: 'mg', what: 'The most abundant mineral in the body.', why: 'It completes the mineral profile, sourced as calcium citrate.', role: 'Supports normal muscle function, nerve transmission and bone structure.', dv: '1,300 mg a day', src: link(ODS + 'Calcium-HealthProfessional/', 'NIH, calcium') },
    na: { name: 'Sodium', sym: 'Na', kind: 'Mineral', key: 'Na', u: 'mg', what: 'An essential mineral found mostly in the fluid outside your cells.', why: 'Present in a small amount. Sea salt is one of the ingredients.', role: 'Helps maintain fluid balance and keeps muscles and nerves working.', dv: 'Less than 2,300 mg a day', src: link('https://www.fda.gov/food/nutrition-education-resources-materials/sodium-your-diet', 'FDA, sodium in your diet') },
    fiber: { name: 'Dietary fiber', kind: 'Carbohydrate', key: 'fiber', u: 'g', what: 'A carbohydrate the body does not digest the way it digests sugar or starch.', why: 'The formula includes organic agave inulin.', role: 'FDA defines which fibers count toward the label amount. It has said it intends to propose adding inulin-type fibers, and allows them to be declared for now.', dv: '28 g a day', no: 'Any digestive, prebiotic or microbiome benefit.', src: link('https://www.fda.gov/food/nutrition-food-labeling-and-critical-foods/questions-and-answers-dietary-fiber', 'FDA, dietary fiber') + ' &nbsp; ' + link('https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels', 'FDA, Daily Values') },
    ph: { name: 'pH 8.8+', kind: 'Formulation standard', one: ['8.8+', 'Formulation standard. Finished-product report not yet published.'], what: 'A measure of how alkaline the drink itself is.', why: 'Part of the AFORCE product standard.', role: 'None claimed. The body regulates its own blood pH.', know: 'A 2022 systematic review, with two studies of alkaline water, found no significant difference from mineral water in healthy people. pH is part of how we formulate, not a promise.', claim: 'AFORCE is formulated to pH 8.8+.', no: 'That drinking AFORCE changes blood pH or treats any condition.', src: 'AFORCE formulation specification &nbsp; ' + link('https://pubmed.ncbi.nlm.nih.gov/36571558/', '2022 review, PubMed 36571558') },
    chlorella: { name: 'Chlorella', kind: 'Signature algae', alg: 'red', what: 'A freshwater green alga made of single microscopic cells.', why: 'The signature ingredient in Watermelon Surge.', role: 'None claimed.', no: 'Any detox, immunity, cure or disease-related benefit.', src: link('https://www.hfpappexternal.fda.gov/scripts/fdcc/index.cfm?set=GRASNotices&amp;id=986', 'FDA food safety notice 986, chlorella') },
    dulse: { name: 'Dulse', kind: 'Signature algae', alg: 'blue', what: 'An edible red seaweed of the North Atlantic.', why: 'The signature ingredient in Berry Blast.', role: 'None claimed.', no: 'Any specific health, detox or performance benefit.', src: link('https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-184/subpart-B/section-184.1121', 'U.S. food rules, 21 CFR 184.1121') },
    seamoss: { name: 'Sea Moss', kind: 'Signature algae', alg: 'green', what: 'A red seaweed. The supplier’s ingredient list names it as Irish moss.', why: 'The signature ingredient in Soursop Edge.', role: 'None claimed. High-quality human studies are lacking.', know: 'Seaweeds naturally contain iodine, and the amount varies. If you have a thyroid condition, ask your clinician first.', no: 'Any detox, immunity, cure or disease-related benefit.', src: link('https://ocean.si.edu/ocean-life/plants-algae/irish-moss', 'Smithsonian Ocean') + ' &nbsp; ' + link('https://ods.od.nih.gov/factsheets/Iodine-Consumer/', 'NIH, iodine') }
  };
  function tabs(list, pick) {
    var t = [].slice.call(list.querySelectorAll('[role=tab]'));
    function sel(x, focus) { t.forEach(function (b) { b.setAttribute('aria-selected', b === x); b.tabIndex = b === x ? 0 : -1; }); if (focus) x.focus(); pick(x); }
    t.forEach(function (b, i) { b.addEventListener('click', function () { sel(b); }); b.addEventListener('keydown', function (e) { var n = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: t.length - 1 }[e.key]; if (n === undefined) return; e.preventDefault(); sel(t[(n + t.length) % t.length], true); }); });
  }
  var row = function (k, v, c) { return v ? '<div class="fx-row' + (c ? ' ' + c : '') + '"><div class="fx-k">' + k + '</div><div class="fx-v">' + v + '</div></div>' : ''; };
  var fxOpen = false;
  function explore(id) {
    var d = FX[id], am;
    if (d.key) am = '<div class="fx-am">' + KEYS.map(function (k) { return '<div><b>' + F[k].n[d.key] + '<small>' + d.u + '</small></b><span>' + F[k].name + '</span></div>'; }).join('') + '</div>';
    else if (d.one) am = '<div class="fx-am one"><div><b>' + d.one[0] + '</b><span>' + d.one[1] + '</span></div></div>';
    else { var g = F[d.alg].algaeMg; am = '<div class="fx-am one"><div><b' + (has(g) ? '>' + g + '<small>mg</small>' : ' style="font-size:clamp(20px,2vw,26px);letter-spacing:-.02em">Amount not yet confirmed') + '</b><span>' + F[d.alg].name + ' sticks</span></div></div>'; }
    $('fxPanel').setAttribute('aria-labelledby', 'fxTab-' + id);
    $('fxPanel').innerHTML = '<div class="fx-head"><div class="fx-name">' + d.name + (d.sym ? '<sup>' + d.sym + '</sup>' : '') + '</div><div class="fx-kind">' + d.kind + (d.key ? ', per stick' : '') + '</div></div>' + am +
      '<div class="fx-rows">' + row('What it is', d.what) + row('Why it is included', d.why) + '</div>' +
      '<details class="fx-ev"' + (fxOpen ? ' open' : '') + '><summary>The evidence, and its limits</summary><div class="fx-rows">' + row(id === 'fiber' ? 'How it is defined' : 'Established role', d.role) + row('FDA Daily Value', d.dv) + row('What we claim', d.claim || 'AFORCE contains ' + (d.key === 'fiber' ? 'dietary fiber' : d.name.toLowerCase()) + '.', 'claim') + row('What we do not claim', d.no || NOPE, 'noclaim') + row('Good to know', d.know, 'src') + row('Source', d.src, 'src') + '</div></details>';
    $('fxPanel').querySelector('details').addEventListener('toggle', function () { fxOpen = this.open; });
  }
  if ($('fxList')) { tabs($('fxList'), function (t) { explore(t.dataset.fx); }); explore('k'); }

  /* ---------- PROOF LEDGER + VERIFICATION ---------- */
  if ($('plT')) { var ps = document.querySelectorAll('.pl [role=tabpanel]'); var show = function (t) { ps.forEach(function (p) { p.hidden = p.id !== t.getAttribute('aria-controls'); }); }; tabs($('plT'), show); show($('plT').querySelector('[aria-selected=true]')); }
  if ($('vsL')) $('vsL').innerHTML = D.tests.map(function (t) { var ok = proven(t); return '<li' + (ok ? ' class="done"' : '') + '><b>' + t.name + '</b><span>' + (ok ? t.result + '. ' + F[t.flavor].name + ' ' + D.formats[t.format].one + ', batch ' + t.batch + '. ' + t.lab + ', ' + t.method + ', ' + t.date + '. <a class="tx" href="' + t.url + '">Read the report</a>' : t.why) + '</span><em>' + (ok ? 'Published' : 'Planned. No report yet') + '</em></li>'; }).join('');

  /* ---------- SMALL THINGS ---------- */
  /* NAVIGATION. Does not rely on #hash links: some app viewers swallow them. Every jump
     1. opens whatever is closed, 2. scrolls to a point below the fixed bar, 3. checks that the reader can really see it,
     4. if the viewer refused to scroll, brings the passport to where the reader tapped. */
  var nav = $('afxNav'), run = 0;
  function top(el) { return el.getBoundingClientRect().top - (nav ? nav.offsetHeight : 0) - 24; }
  function unseen(el, no) {
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (e) { io.disconnect(); if (!e[e.length - 1].isIntersecting) no(); }); io.observe(el);
  }
  function go(el, from) {
    if (!el) return;
    for (var d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
    el.querySelectorAll('.reveal').forEach(function (x) { x.classList.add('in'); });
    var me = ++run, mark = el === box ? $('psH') : el.querySelector('h2,h3') || el, root = document.scrollingElement || document.documentElement;
    var own = root.scrollHeight - innerHeight > 4, kick = mark.previousElementSibling, at = el.classList.contains('story') ? el : kick && kick.offsetHeight && kick.offsetHeight < 48 ? kick : mark, ended = false;
    var put = function (y) { window.scrollTo({ top: y, behavior: 'instant' }); };
    var stop = function () { if (me === run) run++; };
    addEventListener('touchstart', stop, { passive: true }); addEventListener('wheel', stop, { passive: true });
    function end() {
      if (ended) return; ended = true; removeEventListener('touchstart', stop); removeEventListener('wheel', stop); if (me !== run) return;
      if (own) put(scrollY + top(at)); else at.scrollIntoView({ block: 'start', behavior: 'instant' });
      if (!mark.hasAttribute('tabindex')) mark.tabIndex = -1; mark.focus({ preventScroll: true });
      setTimeout(function () { if (me === run) unseen(mark, function () {
        mark.scrollIntoView({ block: 'start', behavior: 'instant' });
        setTimeout(function () { if (me === run) unseen(mark, function () { if (el === box && from) { from.after(box); box.classList.add('here'); } }); }, 160);
      }); }, 120);
    }
    if (calm || !own) return end();
    var y0 = scrollY, t0 = performance.now(), ms = Math.min(1100, 500 + Math.abs(top(at)) / 14);
    (function step(t) { if (me !== run || ended) return; var p = Math.min(1, Math.max(0, (t - t0) / ms)), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; put(y0 + (scrollY + top(at) - y0) * e); p < 1 ? requestAnimationFrame(step) : end(); })(t0);
    setTimeout(end, ms + 250);
  }
  function say(id, text) { var p = $(id); if (p) { p.hidden = !text; p.textContent = text; } }
  function label() { return F[s.f].name + ', ' + D.formats[s.fmt].one; }
  var ACT = {
    ingredient: function () { var a = $(F[s.f].story); a.querySelector('details').open = true; go(a); },
    formula: function () { say('fxC', s.fmt === 'cans' ? 'You came from ' + label() + '. These are hydration stick amounts. The can is its own formula, and its panel is coming.' : ''); go($('explorer')); },
    tests: function () { var done = D.tests.filter(proven).length; say('vsC', label() + ': ' + (done ? done + ' of ' + D.tests.length + ' reports published.' : D.tests.length + ' checks planned. No reports published yet.')); go($('verification')); }
  };
  addEventListener('click', function (e) {
    if (!e.target.closest || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var b = e.target.closest('[data-pass],[data-go],[data-to],a[href^="#"]'); if (!b || b.classList.contains('afx-skip')) return;
    e.preventDefault(); e.stopPropagation();
    if (b.dataset.pass) { choose(b.dataset.pass, 'sticks'); go(box, b.closest('.story')); }
    else if (b.dataset.go) ACT[b.dataset.go]();
    else { var h = b.dataset.to || b.getAttribute('href').slice(1); if (h === 'passport') count(); go(document.getElementById(h), b.closest('.so-h')); }
  }, true);
  /* inside another app's frame, the frame may act on #links before we do: take the address off and keep the behavior */
  if (window.top !== window) document.querySelectorAll('a[href^="#"]:not(.afx-skip)').forEach(function (a) {
    a.dataset.to = a.getAttribute('href').slice(1); a.removeAttribute('href'); a.setAttribute('role', 'link'); a.tabIndex = 0;
    a.addEventListener('keydown', function (e) { if (e.key === 'Enter') a.click(); });
  });
  if (location.hash.length > 1) { var h0 = document.getElementById(location.hash.slice(1)); if (h0) setTimeout(function () { go(h0); }, 60); }
  /* restrained drift on the ingredient photography */
  var pics = [].slice.call(document.querySelectorAll('.story figure')), tick = false;
  if (!calm && pics.length) { var drift = function () { tick = false; pics.forEach(function (p) { var r = p.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) p.style.setProperty('--y', Math.max(0, Math.min(1, (innerHeight - r.top) / (innerHeight + r.height))).toFixed(3)); }); }; addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(drift); } }, { passive: true }); drift(); }
})();
