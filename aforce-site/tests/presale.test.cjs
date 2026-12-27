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
  assert.match(app, /live = PRE\.state === 'open' && Object\.values\(PRE\.approved\)\.every\(v => v === true\)/);
  assert.match(app, /e\.target\.id === 'go' && live/);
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
  assert.doesNotMatch(shop + app + dataSrc, /16 fl oz|473 mL/);
});
test("the competitor comparison is not published", () => {
  assert.doesNotMatch(shop + app + dataSrc, /gatorade|liquid i\.v|bodyarmor|lmnt/i);
});
test("every image the page uses exists", () => {
  const used = new Set((shop + css + app).match(/\/assets\/shop\/img\/[\w-]+\.webp/g));
  for (const k of ["red", "blue", "green"]) for (const n of ["s", "c6", "stick", "can", "v-stick", "v-can"]) used.add(`/assets/shop/img/${n}-${k}.webp`);
  for (const n of ["s-red", "s-blue", "s-green", "s-set", "c6-red", "c6-blue", "c6-green"]) used.add(`/assets/shop/img/${n}@2x.webp`);
  for (const f of used) assert.ok(existsSync(join(root, f)), f);
});
test("AI-generated people are disclosed next to the photo", () => {
  assert.match(shop, /terrace-real\.webp[^>]*>\s*<figcaption>The people in this image are AI-generated\.<\/figcaption>/);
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
