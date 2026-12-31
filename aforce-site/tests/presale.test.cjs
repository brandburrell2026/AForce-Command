"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, existsSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const root = join(__dirname, "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const shop = read("shop/index.html"), app = read("assets/shop/app.js"), css = read("assets/shop/styles.css"), dataSrc = read("assets/shop/data.js");
const box = { window: {} };
vm.runInNewContext(dataSrc, box);
const D = box.window.AFORCE;
const pageState = (p) => read(p).match(/<html[^>]*data-presale="(\w+)"/)[1];

test("checkout can only be open when every approval is recorded, with home and policy pages in step", () => {
  assert.ok(["closed", "notify", "open"].includes(D.presale.state));
  const open = D.presale.state === "open";
  if (open) assert.ok([...Object.values(D.presale.approved).map((v) => v === true), ...Object.values(D.presale.variants)].every(Boolean));
  for (const p of ["index.html", "shop/index.html", "legal/shipping-returns/index.html"]) assert.equal(pageState(p), open ? "open" : "closed", p);
});
test("the app keeps its own payment lock", () => {
  /* open to the public only with every approval; the private founder test needs a decrypted ticket, the live host and an unexpired date */
  assert.match(app, /live = !!review \|\| PRE\.state === 'open' && Object\.values\(PRE\.approved\)\.every\(v => v === true\)/);
  assert.match(app, /let review = null;/);
  assert.match(app, /if \(ticket && location\.hostname === 'www\.joinaforce\.com' && Date\.now\(\) < until && window\.AFORCE\.presale\.state === 'notify'\)/);
  assert.equal((app.match(/review = (?!null)/g) || []).length, 1, 'only the ticket can turn the private test on');
  assert.match(app, /e\.target\.id === 'go' && live/);
});
test("one cancellation promise and one ship date everywhere (founder decision, Dec 30 2026)", () => {
  const policy = read("legal/shipping-returns/index.html");
  assert.match(app, /Cancel any time before it ships for a full refund/);
  assert.match(policy, /Cancel any time before your order ships/);
  assert.ok(policy.includes(`Your order ships by ${D.presale.shipBy}.`) && read("index.html").includes(D.presale.shipBy));
  for (const t of [app, dataSrc, policy]) assert.doesNotMatch(t, /cancelHours|48 hours|no earlier than|order is final/i);
});
test("checkout points at the working store, sticks only, three boxes per order", () => {
  assert.equal(D.presale.store, "https://shop.joinaforce.com");
  assert.equal(D.presale.max, 3);
  assert.doesNotMatch(dataSrc, /drinkaforce/);
  assert.match(app, /count\(sticksIn\(\)\) > PRE\.max\) return null/);
});
test("one U.S. shipping rate on every page that states it", () => {
  const rate = D.presale.shipping;
  assert.match(rate, /^\$\d+\.\d\d$/);
  for (const p of ["index.html", "science/index.html", "legal/shipping-returns/index.html", "assets/shop/app.js"]) {
    const said = [...read(p).matchAll(/\$\d+\.\d\d(?=<\/span><\/div><div class="tot"><span>Before tax| U\.S\. shipping| per order)|(?<=U\.S\. shipping is )\$\d+\.\d\d/g)].map((m) => m[0]);
    assert.ok(said.length > 0, p); assert.deepEqual([...new Set(said)], [rate], p);
  }
});
test("prices are whole cents and the collection costs the same per box", () => {
  assert.ok(Number.isInteger(D.sticks.price) && D.sticks.price > 0);
  assert.equal(D.set.price, D.sticks.price * D.set.boxes);
});
test("the waitlist form is on the page and every waitlist link reaches it", () => {
  assert.match(shop, /id="shop-waitlist" class="founding"/);
  assert.match(shop, /data-signup-source="shop-waitlist"/);
  assert.match(shop, /launch-waitlist\.js/);
  assert.equal(D.waitlistUrl, "#shop-waitlist");
});
test("stick directions say 12 fl oz everywhere", () => {
  assert.match(D.sticks.prep, /12 fl oz \(355 mL\)/);
  /* other brands' own water directions are the only place 16 fl oz may appear */
  assert.doesNotMatch(shop + app + dataSrc.replace(/water: '[^']*'/g, ""), /16 fl oz|473 mL/);
});
test("the comparison names its source, states its limits and matches the labels read", () => {
  const want = { gt: [70, null, 32, 230], lo: [370, null, 11, 500], ba: [700, 65, 0, 510], lm: [200, 60, null, 1000], gz: [80, null, 0, 270], li: [370, null, 0, 500] };
  assert.deepEqual([...D.rivals].map((r) => r.id).sort(), Object.keys(want).sort());
  for (const r of D.rivals) { assert.deepEqual([r.K, r.Mg, r.added, r.Na], want[r.id], r.id); assert.match(r.url, /^https:/); assert.ok(r.checked); }
  assert.ok(D.rivalsRead);
  assert.match(app, /Neither one means zero/); assert.match(app, /does not by itself mean better hydration/); assert.match(app, /high-sweat exercise/);
  assert.match(shop, /id="note2"/);
  if (D.compareAmounts) assert.ok(D.presale.approved.nutrition, 'amounts need a verified AFORCE label');
  assert.match(app, /AFORCE: current formula/); assert.match(app, /not affiliated/);
});
test("every image the page uses exists", () => {
  const used = new Set((shop + css + app).match(/\/assets\/shop\/img\/[\w-]+\.webp/g));
  for (const k of ["red", "blue", "green"]) for (const n of ["s", "c6", "stick", "can", "v-stick", "v-can"]) used.add(`/assets/shop/img/${n}-${k}.webp`);
  for (const n of ["s-red", "s-blue", "s-green", "s-set", "c6-red", "c6-blue", "c6-green"]) used.add(`/assets/shop/img/${n}@2x.webp`);
  for (const f of used) assert.ok(existsSync(join(root, f)), f);
});
test("the terrace photo carries no visible caption (founder decision, Dec 27 2026)", () => {
  assert.match(shop, /terrace-real\.webp[^>]*>\s*<\/figure>/);
});
test("no ingredient list is published until the full current list is supplied", () => {
  for (const f of Object.values(D.flavors)) assert.equal(f.ing, undefined);
});
test("cans are sold only in packs of six and every item has a checkout slot", () => {
  assert.deepEqual([...D.packs].map((p) => p.cans), [6]);
  assert.deepEqual(Object.keys(D.presale.variants).sort(), [...Object.keys(D.flavors), ...[...D.canFlavors].map((k) => `${k}-6`)].sort());
  assert.doesNotMatch(shop + app, /c12-|data-pack="12"|Ritual Collection|six and twelve/);
  assert.match(app, /Object\.values\(PRE\.variants\)\.every\(Boolean\)/);
});
test("The First 200 promises only what the page can do", () => {
  const f = D.first200, sec = shop.match(/<section id="first200"[\s\S]*?<\/section>/)[0];
  assert.equal(f.boxes, D.presale.max);
  assert.ok(shop.indexOf('id="collection"') < shop.indexOf('id="first200"') && shop.indexOf('id="first200"') < shop.indexOf('id="elements"'));
  assert.ok(sec.includes(`$${D.sticks.price * f.boxes / 100}</strong> USD`) && sec.includes(`${D.sticks.perBox * f.boxes} sticks`));
  assert.match(sec, /Non-<span class="mir">N<\/span>egotiable/);
  assert.match(sec, /While supplies last\. Shipping applies\./);
  assert.doesNotMatch(sec, /remaining|only \d+ left|\$4\.90/i);
  assert.match(app, /free = gift && count\(sticksIn\(\)\) === F200\.boxes/);
  assert.match(sec, /^<section id="first200" hidden/);
});
test("the paid bottle is $45 and hidden until Shopify has it", () => {
  assert.equal(D.bottle.price, 4500);
  assert.match(app, /botOn = live && !review && !!BOT\.variant/);
  assert.match(shop, /id="f2O" hidden/);
  if (D.bottle.variant) assert.notEqual(D.bottle.variant, D.first200.bottleVariant);
});
test("the First 200 ends when Shopify says so, and when it cannot be asked", async () => {
  const handler = require("../api/first-200.js"), real = global.fetch;
  const ask = async (reply, url = "/api/first-200?variant=1234567", method = "GET") => {
    global.fetch = reply; const res = { setHeader() {}, end(b) { this.body = JSON.parse(b); } };
    await handler({ method, url }, res); return res;
  };
  const stock = (available) => async () => ({ ok: true, json: async () => ({ variants: [{ id: 1234567, available }, { id: 7654321, available: true }] }) });
  try {
    assert.equal((await ask(stock(true))).body.open, true);
    assert.equal((await ask(stock(false))).body.open, false);
    assert.equal((await ask(stock(true), "/api/first-200?variant=9999999")).body.open, false);
    assert.equal((await ask(async () => ({ ok: false, status: 404 }))).body.open, false);
    assert.equal((await ask(async () => { throw new Error("down"); })).body.open, false);
    assert.equal((await ask(stock(true), "/api/first-200?variant=../x")).statusCode, 400);
    assert.equal((await ask(stock(true), undefined, "POST")).statusCode, 405);
  } finally { global.fetch = real; }
});
