(async function hydrationShop(){
const until = Date.parse('2026-12-31T05:00:00Z');
let review = null;
const ticket = location.hash.match(/^#review=([a-f0-9]{64})$/);
if (ticket && location.hostname === 'www.joinaforce.com' && Date.now() < until && window.AFORCE.presale.state === 'notify') {
  history.replaceState(null,'',location.pathname + location.search);
  try {
    const bytes = Uint8Array.from(atob('At03b5xCwl5EjVLC4EuBhQwSnzxcaNCBypJrBpurpzidDluVZkdea0BjdngGamgz2tlTJszPXDiJKNwawqRCh0F8B5RgnLhiX4xO2tKCTBU0jeBL46/gkxBpmT7AMcq21RqomRmL6HWW4l8Qb0eDnzyzuzFfh0G9VPm222zY3xKh3RKdNMieq4xE+DlB1MDQTh4l+glVxmQz73eKR//aO0rkjoH0O35eRp3hvgKbA+cwrHV1c03TzW3BmjKvekEY/9mXMyI2PgLBkorFV1ZfM0h6JMgVaYsi0nzucO44S63XIGZV5y7yOCtGL81cBKUNceifsM3L25XTXANsBU2Ehx4DBVW3D9trz0858l1unaWispVprgEcMvFVjqqqHenTJflEzTa2yADVzBAV9QKQnvmBHcgDnvn1V1vcNOEkXAS3XCFdZWkEe3ZmMqJeAO2kdlHAiR6OneNGeVAfDWldo814BlEs6Um4F4zpAL7dj9aN1eHqY1x9Ksw9oi3ckSLfo7GV5bKC9a/j0MOrog0o9VWffHG9TGpZOiZHWLY0V0qZ8WJmljkFMJ5YfBvWUCfcQocFHRwJramBWu+U3s4Yjs9tY7lKYCiQfGW0NrbNTvP4BksMe9hwtzykieEYBsElvXUoVSke5giOXWBlXC3cBnJjnknxbKH8K3mG/Hl4xOYMbUph8M7/jwrgP+c8XGTcuKWy43iT1AwdJ1DuJ0lD0TFa7L6R+KVQPcSdMUzuMFCtxCAeZRaJcGTS0xeabr+O7hoP8CsovkuWT0BSVpRdOIAC8bCCUgCKK654QKsv6LzI8gKALwIVojwPTRWvJ0l7F3V31sv7KA=='), c=>c.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw',Uint8Array.from(ticket[1].match(/../g), h=>parseInt(h,16)), 'AES-GCM',false,['decrypt']);
    const data = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12));
    review = JSON.parse(new TextDecoder().decode(data));
  } catch { review = null; }
}
{
const D = window.AFORCE, F = D.flavors, $ = id => document.getElementById(id);
const usd = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
document.documentElement.classList.add('js');
const s = { fmt: 'sticks', flavor: 'red', set: false, pack: 6, rival: 'gt' };
/* links from the Science page open on the right product: /shop?format=sticks|cans|set&flavor=red|blue|green */
{ let q = new URLSearchParams(location.search);
  /* no product in the link: open on the one last looked at here or on the Science page */
  if (!q.has('flavor') && !q.has('format')) try { q = new URLSearchParams(sessionStorage.getItem('aforce-view') || ''); } catch (e) {}
  const f = q.get('flavor'), m = q.get('format');
  if (Object.keys(F).includes(f)) s.flavor = f;
  if (m === 'cans') { s.fmt = 'cans'; document.querySelector('[name=fmt][value=cans]').checked = true; } else if (m === 'set') s.set = true; }
const PRE = D.presale, closed = PRE.state === 'closed', notify = !review && PRE.state === 'notify', live = !!review || PRE.state === 'open' && Object.values(PRE.approved).every(v => v === true) && Object.values(PRE.variants).every(Boolean);
const SHIP = `${live ? 'Ships' : 'Planned to ship'} by ${PRE.shipBy}`; /* a commitment only once pre-orders are opened */
const CTA = 'Notify me when ordering opens';
/* the U.S. rate is shown only where the device's own clock is set to a U.S. time zone; everyone else is sent to checkout for theirs */
const zone = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } })();
const inUS = /^(US\/.+|Navajo|Pacific\/Honolulu|America\/(New_York|Detroit|Chicago|Menominee|Denver|Boise|Shiprock|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Indianapolis|Fort_Wayne|Knox_IN|Louisville|Puerto_Rico|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+))$/.test(zone);
/* the gift is offered only while Shopify says a gift bottle is left */
let gift = false;
const F200 = D.first200, BOT = D.bottle, botOn = live && !review && !!BOT.variant;
let bag = {}, wantsOS = false, share = false;
/* ONE BAG. Stick keys are flavors ('red'); can keys are flavor-pack ('red-6').
   Both are part of the same pre-sale, total and checkout link. */
const FL = Object.keys(F), isCan = k => k.includes('-'), sticksIn = () => FL.filter(k => bag[k] > 0), canOn = f => !review && D.canFlavors.includes(f), cansIn = () => D.packs.flatMap(p => D.canFlavors.map(k => `${k}-${p.id}`)).filter(k => bag[k] > 0);
const count = ks => ks.reduce((t, k) => t + bag[k], 0), botN = () => bag.bottle || 0, picks = () => [...sticksIn(), ...cansIn(), ...(botN() ? ['bottle'] : [])], subtotal = () => picks().reduce((t, k) => t + bag[k] * sku(k).price, 0);
const many = (n, w) => `${n} ${w}${n === 1 ? '' : w === 'box' ? 'es' : 's'}`;
function checkoutURL() {
  if (review) {
    const key = ['blue','red','green'].map(k => bag[k] || 0).join(',');
    const token = review[key];
    return !cansIn().length && token && Date.now() < until ? 'https://shop.joinaforce.com/76698452186/invoices/' + token : null;
  }
  const items = picks().map(k => `${k === 'bottle' ? BOT.variant : PRE.variants[k]}:${bag[k]}`);
  if (!items.length || count(sticksIn()) > PRE.max) return null;
  const free = gift && count(sticksIn()) === F200.boxes;
  if (free) items.push(`${F200.bottleVariant}:1`);
  const at = { 'Order type': 'Pre-order', 'Ships by': PRE.shipBy };
  if (wantsOS) at['AFORCE OS updates'] = 'Yes';
  return `${PRE.store}/cart/${items.join(',')}?` + Object.entries(at).map(([k, v]) => `attributes[${encodeURIComponent(k)}]=${encodeURIComponent(v)}`).join('&') + (free ? `&discount=${encodeURIComponent(F200.code)}` : '');
}
if (!review) try { bag = JSON.parse(localStorage.getItem('aforce-bag') || '{}') || {}; } catch (e) {}
const full = f => `${F[f].name} & ${F[f].algae}`;
const isSet = () => s.fmt === 'sticks' && s.set;
const packOf = k => D.packs.find(p => p.id === +k.split('-')[1]);
const sku = k => k === 'bottle' ? botOn && { name: BOT.name, detail: BOT.detail, price: BOT.price, img: '/assets/shop/img/bottle-ritual-2.webp' } : isCan(k)
  ? canOn(k.split('-')[0]) && packOf(k) && { name: full(k.split('-')[0]), detail: `${packOf(k).name}, ${packOf(k).cans} cans`, price: packOf(k).price, img: `/assets/shop/img/c${packOf(k).id}-${k.split('-')[0]}.webp` }
  : F[k] && { name: full(k), detail: `Box of ${D.sticks.perBox} sticks`, price: D.sticks.price, img: `/assets/shop/img/s-${k}.webp` };
const cap = k => k === 'bottle' ? BOT.max : isCan(k) ? D.canMax : PRE.max, unit1 = k => k === 'bottle' ? 'bottle' : isCan(k) ? 'can pack' : 'box';
/* a bag saved before this version held the collection as one item: open it out into its three boxes */
if (bag.set > 0) for (const k of FL) bag[k] = (bag[k] || 0) + bag.set;
for (const k in bag) { if (!sku(k) || !(bag[k] > 0) || closed) delete bag[k]; else bag[k] = Math.min(cap(k), Math.floor(bag[k])); }
for (const k of sticksIn().reverse()) while (bag[k] && count(sticksIn()) > PRE.max) { if (!--bag[k]) delete bag[k]; } /* a bag saved before the three-box limit */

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
if (!navigator.connection?.saveData) addEventListener('load', () => setTimeout(() => { for (const k of [...Object.keys(F).map(k => `s-${k}`), 's-set', `c6-${s.flavor}`]) { const u = `/assets/shop/img/${k}.webp`; shots[u] || load(u); } }, 1200));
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
  $('rows').innerHTML = FL.map(k => `<div class="rw"><button type="button" class="vw" data-v="${k}"><img src="/assets/shop/img/${th}-${k}.webp" alt=""><span><b>${F[k].name}</b><small>& ${F[k].algae}</small></span></button>${closed ? '' : cans && !canOn(k) ? '<span class="soon">Coming later</span>' : cans ? stepper(`${k}-${s.pack}`, full(k), `packs of ${s.pack} cans`) : stepper(k, full(k), 'boxes')}</div>`).join('')
    + (cans ? '' : `<div class="rw sig"><button type="button" class="vw" data-v="set"><span class="trio">${FL.map(k => `<img src="/assets/shop/img/stick-${k}.webp" alt="">`).join('')}</span><span><b>${D.set.name}</b><em>${D.set.idea}</em><small>60 sticks. Three signature formulas. One daily ritual.<br>${usd(D.set.price)} | ${usd(D.set.price / 60)} per stick</small></span></button>${closed ? '' : `<div class="qty add"><button type="button" data-all aria-label="Add ${D.set.name}, one box of each flavor">+</button></div>`}</div>`);
  marks();
}
/* updated in place, so a control never loses focus or flickers */
function marks() {
  $('panel').querySelectorAll('.vw,.gt button').forEach(b => { const on = b.dataset.v === (isSet() ? 'set' : s.flavor); on ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); });
  $('panel').querySelectorAll('[data-g]').forEach(g => {
    const k = g.dataset.g, n = bag[k] || 0, [less, more] = g.querySelectorAll('button'), what = `${full(k.split('-')[0])}${isCan(k) ? `, ${packOf(k).cans} cans` : ''}`;
    g.classList.toggle('on', n > 0); g.querySelector('output').textContent = n || ''; less.disabled = !n;
    less.setAttribute('aria-label', n === 1 ? `Remove ${what}` : `One fewer, ${what}`);
    more.setAttribute('aria-label', n ? `One more, ${what}` : `Add ${what}`);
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
      + (cans ? '' : `<div><dt>Per stick</dt><dd>${f.algaeAmount ? `${f.algaeAmount} mg ${f.algae.toLowerCase()}, ` : ''}${n.K}&nbsp;mg potassium, ${n.Mg}&nbsp;mg magnesium, ${n.Ca}&nbsp;mg calcium, ${n.fiber}&nbsp;g dietary fiber<span class="small">Supplier values.</span></dd></div>`)
      + `</dl><div class="gq"><p><b>${f.name}</b><br><span class="small">${cans ? canOn(s.flavor) ? `${s.pack} cans, ${usd(packOf(key).price)}` : 'Coming later' : `Box of ${D.sticks.perBox}, ${usd(D.sticks.price)}`}</span></p>${closed || (cans && !canOn(s.flavor)) ? '' : stepper(key, full(s.flavor), cans ? `packs of ${s.pack} cans` : 'boxes')}</div>`;
  }
  $('gC').innerHTML = cans ? '' : $('gC').innerHTML || `<p class="lg">Curious about all three?</p><h3>${D.set.name}</h3><p>${D.set.idea}</p><div class="gq"><p><b>${usd(D.set.price)}</b><br><span class="small">Three boxes, 60 sticks. The same price per stick.</span></p>${closed ? '' : `<button type="button" class="ga" data-all>Add one of each</button>`}</div>`;
  marks();
}

function product() {
  try { sessionStorage.setItem('aforce-view', `format=${isSet() ? 'set' : s.fmt}&flavor=${s.flavor}`); } catch (e) {}
  const cans = s.fmt === 'cans', off = closed || notify || (cans && !canOn(s.flavor)), set = isSet(), f = F[s.flavor], p = D.packs.find(x => x.id === s.pack);
  const name = set ? D.set.name : full(s.flavor), unit = cans ? p.price : set ? D.set.price : D.sticks.price;
  $('pName').textContent = name; $('pNote').textContent = set ? `${D.set.idea} One box each of watermelon, berry and soursop.` : f.note;
  show(cans ? `/assets/shop/img/c${p.id}-${s.flavor}.webp` : set ? '/assets/shop/img/s-set.webp' : `/assets/shop/img/s-${s.flavor}.webp`, cans ? `${p.cans} ${name} cans on a limestone ledge` : `${name} hydration sticks on a limestone ledge`);
  guide(); $('packF').hidden = !cans || D.packs.length < 2; $('buy').hidden = off; $('buy').style.display = off ? 'none' : ''; $('wait').hidden = !off; $('wait').style.display = off ? '' : 'none';
    const sticks = (set ? D.set.boxes : 1) * D.sticks.perBox;
  /* nothing chosen: the price of what is shown. Something chosen: the real subtotal */
  const nB = count(sticksIn()), nC = count(cansIn()), chosen = [nB && many(nB, 'box'), nC && many(nC, 'can pack'), botN() && many(botN(), 'bottle')].filter(Boolean).join(', '), perStick = `${usd(D.sticks.price / D.sticks.perBox)} per stick`;
  /* always the format on view, so a stick total never stands in for the price of a can pack. The bag holds the full total */
  const later = cans && !canOn(s.flavor), nV = later ? 0 : cans ? nC : nB, mine = `${notify ? 'Your selection' : 'Subtotal'}, ${many(nV, cans ? 'can pack' : 'box')}`;
  $('price').textContent = usd(nV ? nV * (cans ? p.price : D.sticks.price) : unit);
  $('per').innerHTML = cans ? `${nV ? mine : `${p.name}, ${p.cans} cans`}<br>${later ? 'Coming later' : nV ? `${usd(p.price)} per ${p.cans}-pack` : `${usd(p.price / p.cans)} per can`}` : nV ? `${mine}<br>${nV * D.sticks.perBox} sticks, ${perStick}` : `${set ? `${D.set.boxes} boxes, ` : 'Box of '}${sticks} sticks<br>${perStick}`;
  /* the formulation, beside the decision */
  $('facts').hidden = cans; if (!cans) {
    /* always one flavor's own numbers. The collection has no single panel, so it shows none */
    $('factL').hidden = set;
    if (!set) $('factL').innerHTML = [['K', 'Potassium', 'mg'], ['Mg', 'Magnesium', 'mg'], ['Ca', 'Calcium', 'mg'], ['fiber', 'Dietary fiber', 'g'], ['added', 'Added sugars', 'g']].map(([k, t, u]) => `<div><dt>${t}</dt><dd>${f.n[k]}<small> ${u}</small></dd></div>`).join('') + `<div><dt>Signature algae</dt><dd class="w">${f.algae}</dd></div>`;
    $('factN').textContent = set ? 'Chlorella, dulse and sea moss, one in each flavor. Nutrition differs by flavor. Tap a flavor to see its own values.' : `Per stick of ${name}. Formulated with coconut water powder and organic agave inulin. Nutrition values provided by our supplier.`;
  }
  $('wait').textContent = notify ? CTA : 'Join the waitlist';
  $('terms').textContent = review ? (cans ? 'Cans are unavailable for this test.' : 'Private test · $9.90 U.S. shipping per order · ' + SHIP + '. Test card only.') : later ? `Watermelon Surge cans come first. Add your email to our launch list to hear about ${f.name} cans.` : notify ? `Proposed price, before shipping and tax. No payment required today. Add your email to our launch list and we will tell you when ordering opens.` : closed ? 'Proposed price. Join the waitlist to hear when pre-orders open.' : `${live ? '' : 'Proposed price. '}First Release Pre-Order · ${SHIP}. ${inUS ? `${PRE.shipping} U.S. shipping per order. Tax shown at checkout.` : 'Prices here are in U.S. dollars. Shipping, tax and your local price are shown at checkout, before you pay.'}${live ? ' Payment collected today. Cancel anytime before shipment for a full refund.' : ''}`;
  const open = [...$('info').querySelectorAll('details')].map(d => d.open);
  $('info').innerHTML = cans
    ? fold('Nutrition', D.rtd.approved && D.rtd.panel ? nutrition(D.rtd.panel) : '<p class="small">The nutrition panel will be published once the final can label is approved.</p>') + fold('How to enjoy', '<p class="small">Open and enjoy when the collection becomes available.</p>')
    : fold('Ingredients', '<p class="small">All three flavors include coconut water powder, organic agave inulin, allulose and organic stevia extract. <a class="link" href="/science#passport">See every ingredient, flavor by flavor</a>.</p>') + (set ? '' : fold('Nutrition, per stick', `<p class="small" style="margin-bottom:12px">Serving weight ${f.n.grams} g. Supplier values. The pack photos show earlier artwork with a different net weight.</p>` + nutrition(f.n))) + fold('How to prepare', `<p class="small">${D.sticks.prep}</p>`);
  [...$('info').querySelectorAll('details')].forEach((d, i) => { d.open = !!open[i]; });
  /* the bar speaks for the selection first, and for the product on view only while nothing is chosen */
  const inS = sticksIn(), inC = cansIn();
  $('sN').textContent = nB ? (inS.length === 1 ? full(inS[0]) : inS.map(k => `${bag[k]} ${F[k].name.split(' ')[0]}`).join(', ')) + (nC ? ', plus cans' : '') : nC ? (inC.length === 1 ? sku(inC[0]).name : `${nC} can packs`) : cans ? `${name}, ${p.cans} cans` : name;
  $('sP').textContent = nB + nC ? `${usd(subtotal())}, ${chosen}` : cans ? `${usd(unit)}, ${p.cans} cans` : `${usd(unit)}, ${sticks} sticks`;
  $('sB').textContent = notify ? 'Notify me' : closed ? 'Join the waitlist' : 'Reserve Yours';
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
  $('eNote').textContent = `One ${n.grams} g stick of ${full(s.flavor)}. Supplier values.`;
  $('uS').textContent = `${n.sugars} g total sugars.`;
}
const ROWS = [['K', 'Potassium'], ['Mg', 'Magnesium'], ['Ca', 'Calcium'], ['fiber', 'Dietary fiber'], ['added', 'Added sugars'], ['sugars', 'Total sugars'], ['Na', 'Sodium']];
const rivals = more => D.rivals.filter(r => !!r.more === more).map(r => `<label><input type="radio" name="riv" value="${r.id}"${r.id === s.rival ? ' checked' : ''}>${more ? r.name.replace(' Lemon Lime', '') : r.brand}</label>`).join('');
$('riv').innerHTML = rivals(false); $('riv2').innerHTML = rivals(true);
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
/* says who lists more of what, whichever way it falls, and what the other label leaves unstated */
function sumUp(n, r) {
  const more = { us: [], them: [] }, less = { us: [], them: [] }, none = [];
  for (const [k, t] of ROWS) { const w = t.toLowerCase(), v = r[k]; if (typeof v !== 'number') none.push(w); else if (v !== n[k]) (k === 'added' || k === 'sugars' ? less : more)[(k === 'added' || k === 'sugars' ? n[k] < v : n[k] > v) ? 'us' : 'them'].push(w); }
  const say = (who, m, l) => m.length || l.length ? `${who} lists ${[m.length ? `more ${list(m)}` : '', l.length ? `less ${list(l)}` : ''].filter(Boolean).join(', and ')}.` : '';
  return [say('AFORCE', more.us, less.us), say(r.brand, more.them, less.them), none.length ? `The ${r.brand} label gives no amount for ${none.length > 1 ? `${none.slice(0, -1).join(', ')} or ${none[none.length - 1]}` : none[0]}.` : ''].filter(Boolean).join(' ');
}
function compare() {
  const n = F[s.flavor].n, r = D.rivals.find(x => x.id === s.rival);
  const u = k => ROWS.findIndex(x => x[0] === k) > 2 && k !== 'Na' ? 'g' : 'mg', cell = (k, v) => typeof v === 'number' ? `${v.toLocaleString('en-US')}<small> ${u(k)}</small>` : `<span class="nd">${v === 'ns' ? 'Not a significant source' : 'Not declared'}</span>`;
  const w = v => v ? 'Listed' : 'Not listed';
  $('vs').innerHTML = `<caption class="vh">AFORCE ${F[s.flavor].name} and ${r.name}, ${D.compareAmounts ? 'amounts per serving and ingredients' : 'ingredients'}</caption><thead><tr><td></td><th scope="col" id="kA"><span class="wm">AFORCE™</span><small>${F[s.flavor].name}<br>${n.grams} g stick, 12 fl oz water</small></th><th scope="col" id="kB">${r.name}<small>${r.serving.replace('one ', '')}, ${r.water ? `${r.water} water` : 'water not stated'}</small></th></tr></thead><tbody>`
    + (D.compareAmounts ? ROWS.map(([k, t]) => `<tr><th scope="row">${t}</th><td class="us" data-a="${k}">${cell(k, n[k])}</td><td data-b="${k}">${cell(k, r[k])}</td></tr>`).join('') : '')
    + [['Coconut water powder', 1, 'coco'], ['Organic agave inulin', 1, 'inulin'], [F[s.flavor].algae, 1, 'algae'], ['Sugar or dextrose', 0, 'sugar']].map(x => `<tr class="in"><th scope="row">${x[0]}</th><td class="us">${w(x[1])}</td><td>${w(r.ing[x[2]])}</td></tr>`).join('') + '</tbody>';
  $('sumup').textContent = D.compareAmounts ? sumUp(n, r) : 'See what goes into each one, side by side. The full nutrition for each flavor is above.';
  $('srcL').innerHTML = `${r.name}: ${D.compareAmounts ? 'Nutrition Facts label and ingredient' : 'ingredient'} list for ${r.serving}, read ${D.rivalsRead}. <a class="link" href="${r.url}">See the source</a>. AFORCE: current formula.`;
  $('note2').textContent = `Serving sizes and water amounts differ.${D.compareAmounts ? ' A higher amount of any mineral does not by itself mean better hydration.' : ' A different ingredient list does not by itself mean better hydration.'} Long, high-sweat exercise may call for a different approach to sodium.`;
  $('src').innerHTML = `<p>${r.checked}</p>${D.compareAmounts ? '<p style="margin-top:10px">Not declared means the label does not state an amount. Not a significant source is the label\'s own wording. Neither one means zero.</p>' : ''}<p style="margin-top:10px">Not listed means the ingredient does not appear on that ingredient list. Sweeteners are not compared here. Our complete ingredient list will be published with the final label.</p><p style="margin-top:10px">Brand names belong to their owners. AFORCE is not affiliated with or endorsed by them.</p>`;
}

/* the proposed pre-order terms, in one place */
const TERMS = [
  ['Payment', 'Your card is charged in full when you place a pre-order. ' + (inUS ? `We ship within the United States for ${PRE.shipping} per order. Tax is shown at checkout before you pay.` : 'Shipping and tax for your country are shown at checkout before you pay.')],
  ['Cancel any time before it ships', `Change your mind for any reason. Email ${PRE.cancelEmail} with your order number before your order ships and we will refund everything you paid, including shipping and tax.`],
  ['If we are late', `Your order ships by ${PRE.shipBy}. If we cannot meet that date, we will email you before that date with a new one, and you can wait or cancel for a full refund. If the new date is more than 30 days later, or we cannot give one, we will cancel and refund your order unless you tell us you want to wait.`],
  ['After delivery', 'Return unopened, sealed boxes within 30 days of delivery for a refund. Original shipping is not refunded. If something arrives damaged or wrong, email us and we will replace or refund it.']
].map(([t, p]) => `<p><b>${t}</b><br>${p}</p>`).join('') + (PRE.approved.terms ? `<p><a class="link" href="${PRE.termsUrl}">Read the full policy</a></p>` : '');
let termsOpen = false; $('sum').addEventListener('toggle', e => { if (e.target.id === 'pt') termsOpen = e.target.open; }, true);
const line = k => { const p = sku(k); return `<div class="li"><img src="${p.img}" alt=""><div><h3>${p.name}</h3><p class="small">${p.detail}</p><div class="r"><div class="qty" role="group" aria-label="Quantity, ${p.name}, ${p.detail}"><button data-k="${k}" data-d="-1" aria-label="${bag[k] === 1 ? 'Remove' : 'One fewer'}">&minus;</button><output aria-live="off">${bag[k]}</output><button data-k="${k}" data-d="1" aria-label="One more" aria-disabled="${bag[k] >= cap(k)}">+</button></div><b>${usd(p.price * bag[k])}</b></div></div></div>`; };
/* the customer's own choices, for the launch list: only ever sent by their own action */
const choices = () => picks().map(k => `${k}:${bag[k]}`).join(',');
const listURL = () => { if (!D.waitlistTakesChoices || !share || !picks().length) return D.waitlistUrl; const u = new URL(D.waitlistUrl, location.href); u.searchParams.set('choices', choices()); return u.href; };
const mailURL = () => `mailto:${PRE.cancelEmail}?subject=${encodeURIComponent('My AFORCE choices')}&body=${encodeURIComponent(`Please tell me when ordering opens. I am interested in:\n\n${picks().map(k => `${sku(k).name}, ${isCan(k) ? `${packOf(k).cans} cans` : `box of ${D.sticks.perBox} sticks`}: ${bag[k]}`).join('\n')}\n\nThis is not an order.`)}`;
const tally = (n, c) => [n && many(n, 'box'), c && many(c, 'can pack'), botN() && many(botN(), 'bottle')].filter(Boolean).join(', ');
function drawBag() {
  const S = sticksIn(), C = cansIn(), n = count(S), c = count(C), b = botN(), all = n + c + b;
  $('bagN').textContent = all; $('bagOpen').setAttribute('aria-label', `Bag${all}, open bag, ${tally(n, c) || '0 boxes'}`);
  if (!review) try { localStorage.setItem('aforce-bag', JSON.stringify(bag)); } catch (e) {}
  $('lines').innerHTML = (n ? `<section aria-label="Hydration sticks, your ${notify ? 'selection' : 'order'}">${c ? '<p class="grp">Hydration sticks</p>' : ''}${S.map(line).join('')}</section>` : '')
    + (c ? `<section aria-label="Cans, your ${notify ? 'selection' : 'order'}">${n ? '<p class="grp">Ready to drink</p>' : ''}${C.map(line).join('')}</section>` : '')
    + (b ? `<section aria-label="Bottle, your order">${line('bottle')}</section>` : '')
    + (gift && n === F200.boxes ? `<p class="small f2w"><b>Your three boxes qualify for The First 200.</b> One complimentary Ritual Glass Bottle is added at checkout.${b ? ' The bottle above is an extra one.' : ''}</p>` : '')
    || '<p class="lead" style="border-top:1px solid var(--c14);padding-top:20px">Nothing here yet. Choose a flavor to begin.</p>';
  /* before ordering opens: a selection and a total, never an order */
  $('sum').innerHTML = review && all ? `<div class="tot"><span>Subtotal</span><span>${usd(subtotal())}</span></div><div class="small"><span>U.S. shipping</span><span>$9.90</span></div><div class="tot"><span>Before tax</span><span>${usd(subtotal()+490)}</span></div><p class="small">${SHIP}. Private test only. Check out as guest with a test card.</p>
${checkoutURL() ? '<button class="btn" id="go">Pre-order now · Test checkout</button>' : '<p role="status">Choose 1–3 boxes of one flavor, one of each selected flavor, or two of all three flavors.</p>'}` : notify && all ? `<div class="tot"><span>Proposed total</span><span>${usd(subtotal())}</span></div><div class="small"><span>${tally(n, c)}</span><span>Before shipping and tax</span></div><div class="small"><span>Due today</span><span>$0</span></div>
${D.waitlistTakesChoices ? `<label class="os"><input type="checkbox" id="share" autocomplete="off"${share ? ' checked' : ''}><span><b>Include my choices with my sign-up</b><br>Flavors, formats and quantities only. Optional.</span></label>` : ''}<a class="btn" id="list" href="${listURL()}" data-close>${CTA}</a><p class="small">This is not an order. Your bag stays saved on this device.${D.waitlistTakesChoices ? '' : ` The launch list takes your email only. <a class="link" id="mail" href="${mailURL()}">Email us your choices</a> if you would like us to have them too.`}</p>`
    : all ? `<div class="tot"><span>Subtotal</span><span>${usd(subtotal())}</span></div><div class="small"><span>${tally(n, c)}</span><span>${SHIP}</span></div><div class="small"><span>Shipping and tax</span><span>Shown at checkout</span></div>
<label class="os"><input type="checkbox" id="os" autocomplete="off"${wantsOS ? ' checked' : ''}><span><b>Tell me when AFORCE OS opens</b><br>Our preparation app, in development. Optional.</span></label>
<div class="rv48"><h3>${gift && n === F200.boxes && !b ? 'Secure your first release — ' + usd(subtotal()) : 'Reserve your ritual'}</h3><p class="small">Payment is collected in full when you pre-order. Your order ships by ${PRE.shipBy}. Cancel any time before it ships for a full refund. If the date changes, we will email you the new date and you can cancel for a full refund.${PRE.approved.terms ? '' : ' Proposed terms, pending legal approval.'}</p>
<details id="pt"${termsOpen ? ' open' : ''}><summary>Pre-order terms</summary><div class="small">${TERMS}</div></details></div>
<button class="btn" id="go"${live ? '' : ' disabled'}>${live ? 'Complete Your Pre-Order' : 'Preview, checkout off'}</button>`
    : '<button class="btn" data-close>Shop the First Release</button>';
}
const limit = k => k === 'bottle' ? `You can choose up to ${BOT.max} bottles.` : isCan(k) ? `You can choose up to ${D.canMax} of each can pack.` : notify ? `You can choose up to ${PRE.max} boxes, any mix of flavors.` : `Pre-orders are limited to ${PRE.max} boxes per order, any mix of flavors.`;
/* one line for the eye when a limit is met, one line for screen readers on every change */
const say = (seen, heard = seen) => { const o = $('bag').open; $('note').textContent = o ? seen : ''; $('lim').textContent = o ? '' : seen; $('lim').hidden = o || !seen; $(o ? 'saidB' : 'said').textContent = heard; };
const redraw = () => { marks(); product(); drawBag(); };
function change(k, d) {
  const n = (bag[k] || 0) + d; if (n > cap(k) || (d > 0 && F[k] && count(sticksIn()) + d > PRE.max)) { say(limit(k)); return; }
  if (n > 0) bag[k] = n; else delete bag[k];
  redraw();
  const p = sku(k); say('', `${p.name}, ${`${n > 0 ? many(n, unit1(k)) : 'removed'}. ${notify ? 'Proposed total' : 'Subtotal'} ${usd(subtotal())}.`}`);
}
function addAll() {
  if (count(sticksIn()) + FL.length > PRE.max) { say(limit(FL[0])); return; }
  FL.forEach(k => { bag[k] = (bag[k] || 0) + 1; }); redraw(); say('', `${D.set.name} added, one box of each flavor. ${notify ? 'Proposed total' : 'Subtotal'} ${usd(subtotal())}.`);
}
/* THE FIRST 200: keep what is already chosen, then fill to three with the flavors chosen least. An empty bag becomes one of each */
$('f2R').hidden = inUS;
/* three states: the offer, the bottle on its own once the offer has ended, or nothing */
const setGift = on => { gift = !!on && live && !review; const el = $('first200'); el.hidden = !gift && !botOn;
  el.querySelectorAll('[data-gift]').forEach(x => { x.hidden = !gift; }); el.querySelectorAll('[data-only]').forEach(x => { x.hidden = gift; }); drawBag(); };
const askGift = async () => { if (!F200.on || !F200.bottleVariant || !live || review) return false;
  try { const r = await fetch(`/api/first-200?variant=${F200.bottleVariant}`, { signal: AbortSignal.timeout(5000) }); return r.ok && (await r.json()).open === true; } catch (e) { return false; } };
D.setGift = setGift; setGift(false); askGift().then(setGift);
$('f2O').hidden = !botOn; $('f2G').textContent = usd(BOT.price);
$('f2A').onclick = () => { say(''); if (!botN()) change('bottle', 1); if (!$('bag').open) $('bag').showModal(); };
$('f2C').onclick = e => {
  if (closed) return; e.preventDefault();
  if (s.fmt !== 'sticks') { s.fmt = 'sticks'; document.querySelector('[name=fmt][value=sticks]').checked = true; rows(); }
  while (count(sticksIn()) < F200.boxes) { const k = [...FL].sort((a, b) => (bag[a] || 0) - (bag[b] || 0))[0]; bag[k] = (bag[k] || 0) + 1; }
  view(sticksIn().length === FL.length ? 'set' : bag[s.flavor] ? s.flavor : sticksIn()[0]); drawBag();
  say('Three boxes selected. To change your mix, take one away, then add another.');
  const h = $('flvH'); h.tabIndex = -1; h.focus({ preventScroll: true }); h.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
};
/* Pre-order: with nothing chosen yet, it takes the product on view, then opens the bag */
function order() { if (!sticksIn().length && !cansIn().length) { if (isSet()) addAll(); else if (s.fmt === 'cans' && !canOn(s.flavor)) { $('wait').click(); return; } else if (s.fmt === 'cans') change(`${s.flavor}-${s.pack}`, 1); else change(s.flavor, 1); } if (!$('bag').open) $('bag').showModal(); }
/* asked again at the last moment: if the bottles ran out while someone was choosing, they are told before they pay */
async function pay(b) {
  if (gift && count(sticksIn()) === F200.boxes) { b.disabled = true; const still = await askGift(); b.disabled = false; if (!still) { setGift(false); say('The First 200 offer is no longer available. Your boxes are still here, without the complimentary bottle.'); $('note').scrollIntoView({ block: 'center' }); return; } }
  const u = checkoutURL(); if (u) location.assign(u);
}
$('bag').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (e.target === $('bag')) $('bag').close(); if (e.target.id === 'os') wantsOS = e.target.checked; if (e.target.id === 'share') { share = e.target.checked; $('list').href = listURL(); } if (e.target.id === 'go' && live) pay(e.target); if (b) { const { k, d } = b.dataset; change(k, +d); (($('lines').querySelector(`[data-k="${k}"][data-d="${d}"]`)) || $('bag').querySelector('.x')).focus(); } });
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) e.target.closest('dialog').close(); });
$('bagOpen').onclick = () => { say(''); $('bag').showModal(); };
$('panel').onsubmit = e => { e.preventDefault(); order(); };
$('sB').onclick = () => { if (notify) $('wait').click(); else if (closed) $('wait').click(); else order(); };
$('wait').href = $('wait2').href = D.waitlistUrl; $('strip').hidden = !D.preview; if (review) { $('strip').textContent='Private test only'; const note=document.createElement('div'); note.textContent='PRIVATE TEST · Hydration sticks only · Use a test card'; note.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;pointer-events:none;background:#111;color:white;text-align:center;font:600 12px/20px Arial'; document.body.append(note); }
const view = v => { s.set = v === 'set'; if (F[v]) s.flavor = v; marks(); product(); elements(); story(); compare(); lineup(); };
for (const id of ['rows', 'guide']) $(id).addEventListener('click', e => {
  const v = e.target.closest('[data-v]'), b = e.target.closest('[data-k]');
  if (v) view(v.dataset.v);
  else if (e.target.closest('[data-all]')) { addAll(); view('set'); }
  else if (b) { const { k, d } = b.dataset, g = b.parentNode; change(k, +d); if (d > 0) view(k.split('-')[0]); else if (!bag[k]) g.lastElementChild.focus(); }
  /* the panel is redrawn when the flavor changes: keep the keyboard where it was */
});
/* the can pack link opens the selector on the first can */
document.querySelectorAll('[data-pack]').forEach(a => a.addEventListener('click', () => { s.fmt = 'cans'; s.set = false; s.flavor = D.canFlavors[0] || 'red'; s.pack = +a.dataset.pack; document.querySelector('[name=fmt][value=cans]').checked = true; document.querySelector(`[name=pack][value="${s.pack}"]`).checked = true; rows(); product(); lineup(); }));
document.addEventListener('change', e => {
  const { name, value: v } = e.target;
  if (name === 'riv') { s.rival = v; compare(); }
  if (name === 'fmt') { s.fmt = v; say(''); rows(); product(); lineup(); }
  if (name === 'pack') { s.pack = +v; say(''); rows(); product(); }
  if (name === 'fle') { view(v); document.querySelector(`[name=fle][value=${v}]`).focus({ preventScroll: true }); }
});
if (!review) D.checkoutURL = checkoutURL; D.waitlist = () => Object.fromEntries(cansIn().map(k => [k, bag[k]])); /* lets the team inspect the exact handoffs */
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
rows(); product(); elements(); story(); compare(); drawBag();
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

})();
