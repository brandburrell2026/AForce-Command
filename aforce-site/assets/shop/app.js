{
const D = window.AFORCE, F = D.flavors, $ = id => document.getElementById(id);
const usd = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
document.documentElement.classList.add('js');
const s = { fmt: 'sticks', flavor: 'red', set: false, pack: 6 };
const PRE = D.presale, closed = PRE.state === 'closed', notify = PRE.state === 'notify', live = PRE.state === 'open' && Object.values(PRE.approved).every(v => v === true);
const SHIP = `${live ? 'Ships' : 'Planned to ship'} by ${PRE.shipBy}`; /* a commitment only once pre-orders are opened */
const CTA = 'Notify me when ordering opens';
let bag = {}, wantsOS = false, share = false;
/* ONE BAG. Stick keys are flavors ('red'); can keys are flavor-pack ('red-6').
   Sticks are the order. Cans are a waitlist: no price, no subtotal, never in the checkout link. */
const FL = Object.keys(F), isCan = k => k.includes('-'), sticksIn = () => FL.filter(k => bag[k] > 0), cansIn = () => D.packs.flatMap(p => FL.map(k => `${k}-${p.id}`)).filter(k => bag[k] > 0);
const count = ks => ks.reduce((t, k) => t + bag[k], 0), subtotal = () => count(sticksIn()) * D.sticks.price;
const many = (n, w) => `${n} ${w}${n === 1 ? '' : w === 'box' ? 'es' : 's'}`;
function checkoutURL() {
  const items = sticksIn().map(k => `${PRE.variants[k]}:${bag[k]}`);
  if (!items.length) return null;
  const at = { 'Order type': 'Pre-order', 'Ships by': PRE.shipBy };
  if (wantsOS) at['AFORCE OS updates'] = 'Yes';
  return `${PRE.store}/cart/${items.join(',')}?` + Object.entries(at).map(([k, v]) => `attributes[${encodeURIComponent(k)}]=${encodeURIComponent(v)}`).join('&');
}
try { bag = JSON.parse(localStorage.getItem('aforce-bag') || '{}') || {}; } catch (e) {}
const full = f => `${F[f].name} & ${F[f].algae}`;
const isSet = () => s.fmt === 'sticks' && s.set;
const packOf = k => D.packs.find(p => p.id === +k.split('-')[1]);
const sku = k => isCan(k)
  ? F[k.split('-')[0]] && packOf(k) && { name: full(k.split('-')[0]), detail: `${packOf(k).name}, ${packOf(k).cans} cans`, img: `/assets/shop/img/c${packOf(k).id}-${k.split('-')[0]}.webp` }
  : F[k] && { name: full(k), detail: `Box of ${D.sticks.perBox} sticks`, price: D.sticks.price, img: `/assets/shop/img/s-${k}.webp` };
const cap = k => isCan(k) ? D.canMax : PRE.max;
/* a bag saved before this version held the collection as one item: open it out into its three boxes */
if (bag.set > 0) for (const k of FL) bag[k] = (bag[k] || 0) + bag.set;
for (const k in bag) { if (!sku(k) || !(bag[k] > 0) || (closed && !isCan(k))) delete bag[k]; else bag[k] = Math.min(cap(k), Math.floor(bag[k])); }

/* product photography: one set, crossfaded */
const shots = {};
function show(src, alt) {
  const i = shots[src] || load(src); wanted = src;
  /* the photo on stage stays until the next one is decoded, so the stage is never empty */
  const swap = () => { if (wanted === src) for (const k in shots) { const on = k === src; shots[k].classList.toggle('on', on); shots[k].alt = on ? alt : ''; } };
  i.complete && i.naturalWidth ? swap() : i.decode().then(swap, swap);
}
let wanted;
/* the lighter file by default, the double-size one on sharp screens and whenever someone zooms */
function load(src) { const i = new Image(); i.sizes = '(max-width:940px) 100vw, max(54vw,100vh)'; i.srcset = `${src} 1400w, ${src.replace('.webp', '@2x.webp')} 2800w`; i.src = src; i.alt = ''; shots[src] = i; $('set').append(i); return i; }
/* once the page has settled, fetch the other flavors quietly */
/* draw every photograph before it is scrolled to */
for (const i of document.images) i.decode().catch(() => {});
if (!navigator.connection?.saveData) addEventListener('load', () => setTimeout(() => { for (const k of [...Object.keys(F).map(k => `s-${k}`), 's-set', `c6-${s.flavor}`, `c12-${s.flavor}`]) { const u = `/assets/shop/img/${k}.webp`; shots[u] || load(u); } }, 1200));
/* figures glide between flavors */
const raf = new WeakMap();
function glide(el, to) {
  const from = +el.dataset.v || 0; el.dataset.v = to; cancelAnimationFrame(raf.get(el));
  if (calm || !from || from === to) { el.textContent = to; return; }
  const t0 = performance.now(), step = t => { const p = Math.min((t - t0) / 600, 1), e = 1 - (1 - p) ** 3; el.textContent = Math.round(from + (to - from) * e); if (p < 1) raf.set(el, requestAnimationFrame(step)); };
  raf.set(el, requestAnimationFrame(step));
}
const nutrition = n => '<table class="nut">' + [['Calories', n.cal], ['Total fat', n.fat + ' g'], ['Sodium', n.Na + ' mg'], ['Total carbohydrate', n.carb + ' g'], ['Dietary fiber', n.fiber + ' g', 1], ['Total sugars', n.sugars + ' g', 1], ['Added sugars', n.added + ' g', 1], ['Potassium', n.K + ' mg'], ['Magnesium', n.Mg + ' mg'], ['Calcium', n.Ca + ' mg'], ['Iron', n.iron + ' mg']].map(r => `<tr${r[2] ? ' class="in"' : ''}><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('') + '</table>';
const fold = (t, h) => `<details><summary>${t}</summary><div>${h}</div></details>`;

/* a row has two jobs, kept apart: its name shows that flavor, its control sets how many */
const stepper = (k, name, what) => `<div class="qty add" role="group" aria-label="${name}, ${what}" data-g="${k}"><button type="button" data-k="${k}" data-d="-1">&minus;</button><output aria-live="off"></output><button type="button" data-k="${k}" data-d="1">+</button></div>`;
function rows() {
  const cans = s.fmt === 'cans', th = cans ? 'can' : 'stick';
  $('rows').innerHTML = FL.map(k => `<div class="rw"><button type="button" class="vw" data-v="${k}"><img src="/assets/shop/img/${th}-${k}.webp" alt=""><span><b>${F[k].name}</b><small>& ${F[k].algae}</small></span></button>${!cans && closed ? '' : cans ? stepper(`${k}-${s.pack}`, full(k), `${s.pack} cans, waitlist`) : stepper(k, full(k), 'boxes')}</div>`).join('')
    + (cans ? '' : `<div class="rw sig"><button type="button" class="vw" data-v="set"><span class="trio">${FL.map(k => `<img src="/assets/shop/img/stick-${k}.webp" alt="">`).join('')}</span><span><b>${D.set.name}</b><em>${D.set.idea}</em><small>${D.set.line}, 60 sticks, ${usd(D.set.price)}</small></span></button>${closed ? '' : `<div class="qty add"><button type="button" data-all aria-label="Add ${D.set.name}, one box of each flavor">+</button></div>`}</div>`);
  marks();
}
/* updated in place, so a control never loses focus or flickers */
function marks() {
  $('panel').querySelectorAll('.vw,.gt button').forEach(b => { const on = b.dataset.v === (isSet() ? 'set' : s.flavor); on ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); });
  $('panel').querySelectorAll('[data-g]').forEach(g => {
    const k = g.dataset.g, n = bag[k] || 0, [less, more] = g.querySelectorAll('button'), what = `${full(k.split('-')[0])}${isCan(k) ? `, ${packOf(k).cans} cans` : ''}`;
    g.classList.toggle('on', n > 0); g.querySelector('output').textContent = n || ''; less.disabled = !n;
    less.setAttribute('aria-label', n === 1 ? `Remove ${what}` : `One fewer, ${what}`);
    more.setAttribute('aria-label', n ? `One more, ${what}` : `Add ${what}${isCan(k) ? ' to your waitlist choices' : ''}`);
    more.setAttribute('aria-disabled', n >= cap(k));
  });
  const c = (id, n) => { $(id).innerHTML = n ? `${n}<span class="vh"> selected</span>` : ''; };
  c('ctS', count(sticksIn())); c('ctC', count(cansIn())); D.packs.forEach(p => c(`ctP${p.id}`, count(cansIn().filter(k => packOf(k) === p))));
}
$('packs').innerHTML = D.packs.map(p => `<label><input type="radio" name="pack" value="${p.id}"${p.id === s.pack ? ' checked' : ''}><span>${p.name.replace('The ', '').replace(' Collection', '')}<br><small style="font-weight:400">${p.cans} cans</small><span class="ct" id="ctP${p.id}"></span></span></label>`).join('');

/* FIND YOUR FLAVOR: one flavor at a time, always the one on view, with the same quantity as its row */
$('gT').innerHTML = FL.map(k => `<button type="button" data-v="${k}" data-c="${k}"><b>${F[k].algae}</b><small>${F[k].name}</small></button>`).join('');
let gKey = '';
function guide() {
  const f = F[s.flavor], n = f.n, cans = s.fmt === 'cans', key = cans ? `${s.flavor}-${s.pack}` : s.flavor;
  if (key !== gKey) {
    gKey = key;
    $('gP').innerHTML = `<h3 data-c="${s.flavor}">${f.algae}</h3><p>${f.learn}</p><dl><div><dt>Flavor</dt><dd>${f.taste}</dd></div><div><dt>Choose it if</dt><dd>${f.pick}</dd></div>`
      + (cans ? '' : `<div><dt>Per stick</dt><dd>${f.algaeAmount ? `${f.algaeAmount} mg ${f.algae.toLowerCase()}, ` : ''}${n.K}&nbsp;mg potassium, ${n.Mg}&nbsp;mg magnesium, ${n.Ca}&nbsp;mg calcium, ${n.fiber}&nbsp;g dietary fiber<span class="small">Supplier values, pending final label verification.</span></dd></div>`)
      + `</dl><div class="gq"><p><b>${f.name}</b><br><span class="small">${cans ? `${s.pack} cans, coming soon` : `Box of ${D.sticks.perBox}, ${usd(D.sticks.price)}`}</span></p>${!cans && closed ? '' : stepper(key, full(s.flavor), cans ? `${s.pack} cans, waitlist` : 'boxes')}</div>`;
  }
  $('gC').innerHTML = cans ? '' : $('gC').innerHTML || `<p class="lg">Curious about all three?</p><h3>${D.set.name}</h3><p>${D.set.idea}</p><div class="gq"><p><b>${usd(D.set.price)}</b><br><span class="small">Three boxes, 60 sticks. The same price per stick.</span></p>${closed ? '' : `<button type="button" class="ga" data-all>Add one of each</button>`}</div>`;
  marks();
}

function product() {
  const cans = s.fmt === 'cans', off = cans || closed || notify, set = isSet(), f = F[s.flavor], p = D.packs.find(x => x.id === s.pack);
  const name = set ? D.set.name : full(s.flavor), unit = cans ? p.price : set ? D.set.price : D.sticks.price;
  $('pName').textContent = name; $('pNote').textContent = set ? `${D.set.idea} One box each of watermelon, berry and soursop.` : f.note;
  show(cans ? `/assets/shop/img/c${p.id}-${s.flavor}.webp` : set ? '/assets/shop/img/s-set.webp' : `/assets/shop/img/s-${s.flavor}.webp`, cans ? `${p.cans} ${name} cans on a limestone ledge` : `${name} hydration sticks on a limestone ledge`);
  guide(); $('packF').hidden = !cans; $('buy').hidden = off; $('buy').style.display = off ? 'none' : ''; $('wait').hidden = !off; $('wait').style.display = off ? '' : 'none';
    const sticks = (set ? D.set.boxes : 1) * D.sticks.perBox;
  /* nothing chosen: the price of what is shown. Something chosen: the real subtotal */
  const nB = count(sticksIn()), nC = count(cansIn()), perStick = `${usd(D.sticks.price / D.sticks.perBox)} per stick`;
  $('price').textContent = usd(cans || !nB ? unit : subtotal());
  $('per').innerHTML = cans ? `${p.name}<br>${p.cans} cans` : nB ? `${notify ? 'Your selection' : 'Subtotal'}, ${many(nB, 'box')}<br>${nB * D.sticks.perBox} sticks, ${perStick}` : `${set ? `${D.set.boxes} boxes, ` : 'Box of '}${sticks} sticks<br>${perStick}`;
  /* the formulation, beside the decision */
  $('facts').hidden = cans; if (!cans) {
    /* always one flavor's own numbers. The collection has no single panel, so it shows none */
    $('factL').hidden = set;
    if (!set) $('factL').innerHTML = [['K', 'Potassium', 'mg'], ['Mg', 'Magnesium', 'mg'], ['Ca', 'Calcium', 'mg'], ['fiber', 'Dietary fiber', 'g'], ['added', 'Added sugars', 'g']].map(([k, t, u]) => `<div><dt>${t}</dt><dd>${f.n[k]}<small> ${u}</small></dd></div>`).join('') + `<div><dt>Signature algae</dt><dd class="w">${f.algae}</dd></div>`;
    $('factN').textContent = set ? 'Chlorella, dulse and sea moss, one in each flavor. Nutrition differs by flavor. Tap a flavor to see its own values.' : `Per stick of ${name}. Formulated with coconut water powder and organic agave inulin. Supplier values, pending final label verification.`;
  }
  $('wait').textContent = notify ? CTA : 'Join the waitlist';
  $('terms').textContent = notify ? `${cans ? 'Coming soon. ' : ''}Proposed price, before shipping and tax. No payment required today. Add your email to our launch list and we will tell you when ordering opens.` : cans ? 'Coming soon. The price is proposed and cans are not yet for sale. Cans you choose are listed as a waitlist in your bag, and nothing is charged.' : closed ? 'Proposed price. Join the waitlist to hear when pre-orders open.' : `${live ? '' : 'Proposed price. '}Pre-order, paid in full. ${SHIP}. Shipping and tax are shown at checkout, before you pay.`;
  const open = [...$('info').querySelectorAll('details')].map(d => d.open);
  $('info').innerHTML = cans
    ? fold('Nutrition', D.rtd.approved && D.rtd.panel ? nutrition(D.rtd.panel) : '<p class="small">The nutrition panel will be published once the final can label is approved.</p>') + fold('How to enjoy', '<p class="small">Open and enjoy when the collection becomes available.</p>')
    : set ? fold('Ingredients', Object.keys(F).map(k => `<p class="small" style="margin-bottom:14px"><b>${full(k)}</b><br>${F[k].ing}</p>`).join('') + '<p class="small">Planned formula. The final pack label will list exactly what is inside.</p>') + fold('How to prepare', `<p class="small">${D.sticks.prep}</p>`)
    : fold('Ingredients', `<p class="small">${f.ing}</p><p class="small" style="margin-top:12px">Planned formula. The final pack label will list exactly what is inside.</p>`) + fold('Nutrition, per stick', `<p class="small" style="margin-bottom:12px">Serving weight ${f.n.grams} g. Supplier values, pending final label verification.${f.n.grams === D.sticks.packPrints ? '' : ` The pack shown prints ${D.sticks.packPrints} g. The final weight is being confirmed.`}</p>` + nutrition(f.n)) + fold('How to prepare', `<p class="small">${D.sticks.prep}</p>`);
  [...$('info').querySelectorAll('details')].forEach((d, i) => { d.open = !!open[i]; });
  /* the bar speaks for the selection first, and for the product on view only while nothing is chosen */
  const inS = sticksIn(), inC = cansIn();
  $('sN').textContent = nB ? (inS.length === 1 ? full(inS[0]) : inS.map(k => `${bag[k]} ${F[k].name.split(' ')[0]}`).join(', ')) : nC ? (inC.length === 1 ? sku(inC[0]).name : `${nC} can packs`) : cans ? `${name}, ${p.cans} cans` : name;
  $('sP').textContent = nB ? `${usd(subtotal())}, ${many(nB, 'box')}${nC ? ', plus cans' : ''}` : nC ? 'Coming soon' : cans ? 'Coming soon' : `${usd(unit)}, ${sticks} sticks`;
  $('sB').textContent = notify ? 'Notify me' : nB ? 'Pre-order' : nC || off ? 'Join the waitlist' : 'Pre-order';
}

/* ingredient story: plain rows, so the wordmark above them is never taken apart */
const SIX = [
  ['Agave inulin', () => `Formulated with organic agave inulin. Each stick has ${F[s.flavor].n.fiber} g of dietary fiber.`],
  ['Flavor-specific algae', () => `${F[s.flavor].algae} in ${F[s.flavor].name}. Watermelon carries chlorella, berry carries dulse and soursop carries sea moss.`],
  ['0 g added sugars', () => `${F[s.flavor].name} has ${F[s.flavor].n.sugars} g of total sugars and 0 g of added sugars per stick. Those are two different lines on a label, so we show you both.`],
  ['Rooted in coconut', () => 'Evaporated coconut water powder is the first ingredient listed in all three sticks.'],
  ['Calcium citrate', () => `A calcium source in the mineral formulation. ${F[s.flavor].name} has ${F[s.flavor].n.Ca} mg of calcium per stick.`],
  ['Electrolytes', () => `${F[s.flavor].n.K} mg of potassium and ${F[s.flavor].n.Mg} mg of magnesium in one stick of ${F[s.flavor].name}.`]
];
$('six').innerHTML = SIX.map(x => `<div><h3><span class="red">${x[0][0]}</span>${x[0].slice(1)}</h3><p class="small"></p></div>`).join('');
/* the three ingredients, as one collection; a card also puts that flavor on view everywhere */
$('ids').innerHTML = FL.map(k => `<button type="button" class="id${F[k].photo ? '' : ' pack'}" data-id="${k}"><span class="iz"><img src="${F[k].photo || `/assets/shop/img/s-${k}.webp`}" alt="" decoding="sync"></span><span class="ia">${F[k].algae}</span><span class="if">${F[k].name}</span><span class="in">${F[k].algaeNote}</span></button>`).join('');
$('idC').hidden = !(D.illustrative && FL.some(k => F[k].photo));
$('ids').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) view(b.dataset.id); });
const story = () => { $('ids').querySelectorAll('[data-id]').forEach(b => b.dataset.id === s.flavor ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); $('six').querySelectorAll('p').forEach((p, i) => { p.textContent = SIX[i][1](); }); };

function elements() {
  const n = F[s.flavor].n;
  $('flE').innerHTML = Object.keys(F).map(k => `<label><input type="radio" name="fle" value="${k}"${k === s.flavor ? ' checked' : ''}>${F[k].name}</label>`).join('');
  document.querySelectorAll('[data-m]').forEach(el => glide(el, n[el.dataset.m]));
  $('eNote').textContent = `One ${n.grams} g stick of ${full(s.flavor)}. Supplier values, pending final label verification.`;
  $('uS').textContent = `${n.sugars} g total sugars.`;
}
/* the proposed pre-order terms, in one place */
const TERMS = [
  ['Payment', 'You pay in full when you place a pre-order. Shipping and tax are shown at checkout before you pay.'],
  [`Your first ${PRE.cancelHours} hours`, `Change your mind for any reason. Email ${PRE.cancelEmail} within ${PRE.cancelHours} hours of placing your order and we will refund everything you paid, including shipping and tax.`],
  [`After ${PRE.cancelHours} hours`, 'Your order is final, except where applicable law or our own obligations require otherwise.'],
  ['If we are late', `We plan to ship by ${PRE.shipBy}. If we cannot, we will email you before that date with a new one, and you can wait or cancel for a full refund. If the new date is more than 30 days later, or we cannot give one, we will cancel and refund your order unless you tell us you want to wait.`],
  ['Damaged or incorrect items', 'Email us and we will replace or refund them.']
].map(([t, p]) => `<p><b>${t}</b><br>${p}</p>`).join('') + (PRE.approved.terms ? `<p><a class="link" href="${PRE.termsUrl}">Read the full policy</a></p>` : '');
let termsOpen = false; $('sum').addEventListener('toggle', e => { if (e.target.id === 'pt') termsOpen = e.target.open; }, true);
const line = k => { const p = sku(k); return `<div class="li"><img src="${p.img}" alt=""><div><h3>${p.name}</h3><p class="small">${p.detail}</p><div class="r"><div class="qty" role="group" aria-label="Quantity, ${p.name}, ${p.detail}"><button data-k="${k}" data-d="-1" aria-label="${bag[k] === 1 ? 'Remove' : 'One fewer'}">&minus;</button><output aria-live="off">${bag[k]}</output><button data-k="${k}" data-d="1" aria-label="One more" aria-disabled="${bag[k] >= cap(k)}">+</button></div><b>${p.price ? usd(p.price * bag[k]) : 'Waitlist'}</b></div></div></div>`; };
/* the customer's own choices, for the launch list: only ever sent by their own action */
const picks = () => [...sticksIn(), ...cansIn()], choices = () => picks().map(k => `${k}:${bag[k]}`).join(',');
const listURL = () => { if (!D.waitlistTakesChoices || !share || !picks().length) return D.waitlistUrl; const u = new URL(D.waitlistUrl, location.href); u.searchParams.set('choices', choices()); return u.href; };
const mailURL = () => `mailto:${PRE.cancelEmail}?subject=${encodeURIComponent('My AFORCE choices')}&body=${encodeURIComponent(`Please tell me when ordering opens. I am interested in:\n\n${picks().map(k => `${sku(k).name}, ${isCan(k) ? `${packOf(k).cans} cans` : `box of ${D.sticks.perBox} sticks`}: ${bag[k]}`).join('\n')}\n\nThis is not an order.`)}`;
function drawBag() {
  const S = sticksIn(), C = cansIn(), n = count(S), c = count(C), all = n + c;
  $('bagN').textContent = all; $('bagOpen').setAttribute('aria-label', `Bag${all}, open bag, ${many(n, 'box')}${notify ? '' : ' to order'}${c ? `, ${many(c, 'can pack')} on the waitlist` : ''}`);
  try { localStorage.setItem('aforce-bag', JSON.stringify(bag)); } catch (e) {}
  $('lines').innerHTML = (n ? `<section aria-label="Hydration sticks, your ${notify ? 'selection' : 'order'}">${c ? '<p class="grp">Hydration sticks</p>' : ''}${S.map(line).join('')}</section>` : '')
    + (c ? `<section aria-label="Can waitlist, not part of your order"><p class="grp">Can waitlist</p><p class="small">${notify ? 'Coming soon. Not included in the total.' : 'Coming soon. Not part of this order, and nothing is charged.'}</p>${C.map(line).join('')}${n && !notify ? `<p class="wl"><a class="link" href="${D.waitlistUrl}" data-close>Join the can waitlist</a></p>` : ''}</section>` : '')
    || '<p class="lead" style="border-top:1px solid var(--c14);padding-top:20px">Nothing here yet. Choose a flavor to begin.</p>';
  /* before ordering opens: a selection and a total, never an order */
  $('sum').innerHTML = notify && all ? `${n ? `<div class="tot"><span>Proposed total</span><span>${usd(subtotal())}</span></div><div class="small"><span>${many(n, 'box')}, ${n * D.sticks.perBox} sticks</span><span>Before shipping and tax</span></div>` : ''}<div class="small"><span>Due today</span><span>$0</span></div>
${D.waitlistTakesChoices ? `<label class="os"><input type="checkbox" id="share" autocomplete="off"${share ? ' checked' : ''}><span><b>Include my choices with my sign-up</b><br>Flavors, formats and quantities only. Optional.</span></label>` : ''}<a class="btn" id="list" href="${listURL()}" data-close>${CTA}</a><p class="small">This is not an order. Your bag stays saved on this device.${D.waitlistTakesChoices ? '' : ` The launch list takes your email only. <a class="link" id="mail" href="${mailURL()}">Email us your choices</a> if you would like us to have them too.`}</p>`
    : n ? `<div class="tot"><span>Subtotal</span><span>${usd(subtotal())}</span></div><div class="small"><span>${many(n, 'box')}, ${n * D.sticks.perBox} sticks</span><span>${SHIP}</span></div><div class="small"><span>Shipping and tax</span><span>Shown at checkout</span></div>
<label class="os"><input type="checkbox" id="os" autocomplete="off"${wantsOS ? ' checked' : ''}><span><b>Tell me when AFORCE OS opens</b><br>Our preparation app, in development. Optional.</span></label>
<div class="rv48"><h3>Reserve your ritual</h3><p class="small">Payment is collected in full when you pre-order. You can cancel within ${PRE.cancelHours} hours of ordering for a full refund. After that, your order is final, except where the law or our own obligations require otherwise. If we can\u2019t ship by ${PRE.shipBy}, you can cancel for a full refund.${PRE.approved.terms ? '' : ' Proposed terms, pending legal approval.'}</p>
<details id="pt"${termsOpen ? ' open' : ''}><summary>Pre-order terms</summary><div class="small">${TERMS}</div></details></div>
<button class="btn" id="go"${live ? '' : ' disabled'}>${live ? 'Pre-order now' : 'Preview, checkout off'}</button>`
    : c ? `<div class="tot"><span>Due today</span><span>$0</span></div><a class="btn" href="${D.waitlistUrl}" data-close>Join the waitlist</a>` : '<button class="btn" data-close>Explore the collection</button>';
}
const limit = k => isCan(k) ? `You can choose up to ${D.canMax} of each can pack.` : notify ? `You can choose up to ${PRE.max} boxes of each flavor.` : `Pre-orders are limited to ${PRE.max} boxes of each flavor.`;
/* one line for the eye when a limit is met, one line for screen readers on every change */
const say = (seen, heard = seen) => { const o = $('bag').open; $('note').textContent = o ? seen : ''; $('lim').textContent = o ? '' : seen; $('lim').hidden = o || !seen; $(o ? 'saidB' : 'said').textContent = heard; };
const redraw = () => { marks(); product(); drawBag(); };
function change(k, d) {
  const n = (bag[k] || 0) + d; if (n > cap(k)) { say(limit(k)); return; }
  if (n > 0) bag[k] = n; else delete bag[k];
  redraw();
  const p = sku(k); say('', `${p.name}, ${isCan(k) ? `${p.detail}, ${n > 0 ? `${n} on the waitlist` : 'removed'}.` : `${n > 0 ? many(n, 'box') : 'removed'}. ${notify ? 'Proposed total' : 'Subtotal'} ${usd(subtotal())}.`}`);
}
function addAll() {
  if (FL.some(k => (bag[k] || 0) + 1 > PRE.max)) { say(limit(FL[0])); return; }
  FL.forEach(k => { bag[k] = (bag[k] || 0) + 1; }); redraw(); say('', `${D.set.name} added, one box of each flavor. ${notify ? 'Proposed total' : 'Subtotal'} ${usd(subtotal())}.`);
}
/* Pre-order: with nothing chosen yet, it takes the product on view, then opens the bag */
function order() { if (!sticksIn().length) { if (isSet()) addAll(); else change(s.flavor, 1); } if (!$('bag').open) $('bag').showModal(); }
$('bag').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (e.target === $('bag')) $('bag').close(); if (e.target.id === 'os') wantsOS = e.target.checked; if (e.target.id === 'share') { share = e.target.checked; $('list').href = listURL(); } if (e.target.id === 'go' && live) { const u = checkoutURL(); if (u) location.assign(u); } if (b) { const { k, d } = b.dataset; change(k, +d); (($('lines').querySelector(`[data-k="${k}"][data-d="${d}"]`)) || $('bag').querySelector('.x')).focus(); } });
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) e.target.closest('dialog').close(); });
$('bagOpen').onclick = () => { say(''); $('bag').showModal(); }; $('menuOpen').onclick = () => $('menu').showModal();
$('panel').onsubmit = e => { e.preventDefault(); order(); };
$('sB').onclick = () => { if (notify) $('wait').click(); else if (sticksIn().length || !(cansIn().length || s.fmt === 'cans' || closed)) order(); else if (cansIn().length) $('bag').showModal(); else $('wait').click(); };
$('wait').href = $('wait2').href = D.waitlistUrl; $('strip').hidden = !D.preview;
const view = v => { s.set = v === 'set'; if (F[v]) s.flavor = v; marks(); product(); elements(); story(); lineup(); };
for (const id of ['rows', 'guide']) $(id).addEventListener('click', e => {
  const v = e.target.closest('[data-v]'), b = e.target.closest('[data-k]');
  if (v) view(v.dataset.v);
  else if (e.target.closest('[data-all]')) { addAll(); view('set'); }
  else if (b) { const { k, d } = b.dataset, g = b.parentNode; change(k, +d); if (d > 0) view(k.split('-')[0]); else if (!bag[k]) g.lastElementChild.focus(); }
  /* the panel is redrawn when the flavor changes: keep the keyboard where it was */
});
/* the two can collections open the selector on that pack */
document.querySelectorAll('[data-pack]').forEach(a => a.addEventListener('click', () => { s.fmt = 'cans'; s.set = false; s.pack = +a.dataset.pack; document.querySelector('[name=fmt][value=cans]').checked = true; document.querySelector(`[name=pack][value="${s.pack}"]`).checked = true; rows(); product(); lineup(); }));
document.addEventListener('change', e => {
  const { name, value: v } = e.target;
  if (name === 'fmt') { s.fmt = v; say(''); rows(); product(); lineup(); }
  if (name === 'pack') { s.pack = +v; say(''); rows(); product(); }
  if (name === 'fle') { view(v); document.querySelector(`[name=fle][value=${v}]`).focus({ preventScroll: true }); }
});
D.checkoutURL = checkoutURL; D.waitlist = () => Object.fromEntries(cansIn().map(k => [k, bag[k]])); /* lets the team inspect the exact handoffs */
/* THE LINE-UP. Optional: photography is the default, and nothing here loads or moves until it is opened.
   Approved cutouts only. The product on view stands forward; its neighbors stay sharp. */
const LU = $('lu'), LT = $('luT'), items = [];
let open3 = false, last = null;
const seat = d => { const all = isSet(), a = Math.abs(d), side = d * LT.clientWidth * (s.fmt === 'cans' ? .32 : .27); return { transform: `translate(-50%,0) translateX(${side}px) scale(${all ? .9 : 1 - Math.min(a, 1) * .2})`, z: 3 - Math.round(a) }; };
const place = (slide = 0) => { const at = FL.indexOf(s.flavor); items.forEach(x => {
  const on = x.fmt === s.fmt; let d = FL.indexOf(x.k) - at; d = d > 1 ? d - 3 : d < -1 ? d + 3 : d;
  const p = seat(d + slide), was = x.d; x.d = d; x.el.classList.toggle('on', on); x.el.style.zIndex = p.z; x.el.style.transform = p.transform;
  x.el.alt = on && (d === 0 || isSet()) ? `AFORCE ${full(x.k)} ${x.fmt === 'cans' ? 'can' : 'hydration stick'}` : '';
  /* the one that goes round leaves on one side and arrives on the other, instead of crossing the stage */
  if (on && !calm && !slide && was != null && Math.abs(d - was) > 1) x.el.animate([{ transform: seat(was).transform, opacity: 1 }, { transform: seat(was * 1.35).transform, opacity: 0, offset: .4 }, { transform: seat(d * 1.35).transform, opacity: 0, offset: .41 }, { transform: p.transform, opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)' });
}); };
function lineup() {
  if (!open3) return;
  if (!items.some(x => x.fmt === s.fmt)) FL.forEach(k => { const el = new Image(); el.src = `/assets/shop/img/v-${s.fmt === 'cans' ? 'can' : 'stick'}-${k}.webp`; el.className = s.fmt; el.draggable = false; LT.append(el); items.push({ k, fmt: s.fmt, el }); });
  place();
}
const step = n => { view(FL[(FL.indexOf(s.flavor) + n + 3) % 3]); $('said').textContent = `${full(s.flavor)} on view`; };
$('luB').onclick = () => { open3 = !open3; LU.classList.toggle('on', open3); LT.inert = !open3; $('luN').hidden = !open3; $('luB').setAttribute('aria-expanded', open3); $('luB').textContent = open3 ? 'Back to photography' : 'Explore the lineup'; lineup(); };
$('luP').onclick = () => step(-1); $('luX').onclick = () => step(1);
LT.onpointerdown = e => { last = { x: e.clientX, id: e.pointerId, m: 0 }; };
LT.onpointermove = e => { if (!last || e.pointerId !== last.id || isSet()) return; last.m = e.clientX - last.x; if (Math.abs(last.m) > 6) { if (!LT.hasPointerCapture(e.pointerId)) LT.setPointerCapture(e.pointerId); LT.classList.add('drag'); place(Math.max(-1, Math.min(1, last.m / (LT.clientWidth * .5)))); } };
LT.onpointerup = LT.onpointercancel = e => {
  if (!last) return; const m = last.m; last = null; LT.classList.remove('drag');
  if (e.type === 'pointerup' && Math.abs(m) > LT.clientWidth * .1) step(m < 0 ? 1 : -1);
  else { place(); if (e.type === 'pointerup' && Math.abs(m) <= 6) { const r = LT.getBoundingClientRect(), t = (e.clientX - r.left) / r.width; if (isSet()) view(FL[(FL.indexOf(s.flavor) + (t < .36 ? 2 : t > .64 ? 1 : 0)) % 3]); else if (t < .36) step(-1); else if (t > .64) step(1); } }
};
new ResizeObserver(() => open3 && place()).observe(LT);
$('mN').textContent = D.sticks.perBox; $('mP').textContent = usd(D.sticks.price);
rows(); product(); elements(); story(); drawBag();
const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: 0, rootMargin: '0px 0px -6% 0px' });
document.querySelectorAll('.rv').forEach(x => io.observe(x));
/* quiet purchase bar: only between the selector and the canned-collection close */
const bar = () => { const a = $('info').getBoundingClientRect().bottom < 0, z = $('cans').getBoundingClientRect().top < innerHeight; $('stick').classList.toggle('on', a && !z); };
addEventListener('scroll', bar, { passive: true }); bar();

/* ZOOM. On a mouse, the photograph magnifies under the pointer. On touch, a tap zooms in and a second tap zooms out.
   In the line-up, the pack under the pointer comes forward. */
const ST = $('set');
const aim = e => { const r = ST.getBoundingClientRect(); ST.style.setProperty('--zx', `${(e.clientX - r.left) / r.width * 100}%`); ST.style.setProperty('--zy', `${(e.clientY - r.top) / r.height * 100}%`); };
const zoom = on => { ST.classList.toggle('zoom', on); const i = on && ST.querySelector(':scope>img.on'); if (i && i.sizes !== '2800px') i.sizes = '2800px'; };
const overUI = e => open3 || e.target.closest('button');
let tap = null;
ST.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; if (overUI(e)) { zoom(false); return; } aim(e); zoom(true); });
ST.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') zoom(false); });
ST.addEventListener('pointerdown', e => { tap = e.pointerType === 'mouse' || overUI(e) ? null : { x: e.clientX, y: e.clientY }; });
ST.addEventListener('pointerup', e => { if (!tap) return; const still = Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8; tap = null; if (still) { const on = !ST.classList.contains('zoom'); if (on) aim(e); zoom(on); } });
$('luB').addEventListener('click', () => zoom(false));
const near = e => { const hit = e && e.pointerType === 'mouse' && !last ? items.filter(x => x.fmt === s.fmt).sort((p, q) => q.el.style.zIndex - p.el.style.zIndex).find(x => { const r = x.el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }) : null; items.forEach(x => x.el.classList.toggle('near', x === hit)); };
LT.addEventListener('pointermove', near); LT.addEventListener('pointerleave', () => near(null));
}
