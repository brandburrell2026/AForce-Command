"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { preorderURL } = require("../assets/presale.js");
const read = (p) => readFileSync(join(__dirname, "..", p), "utf8");
const state = (html) => html.match(/<html[^>]*data-presale="(\w+)"/)[1];

test("combines flavors into one Shopify permalink", () => {
  const url = new URL(preorderURL([{ variantId: "1", quantity: 2 }, { variantId: "2", quantity: 0 }, { variantId: "3", quantity: 1 }], "February 28, 2027"));
  assert.equal(url.origin + url.pathname, "https://shop.drinkaforce.com/cart/1:2,3:1");
  assert.equal(url.searchParams.get("attributes[Order type]"), "Pre-order");
  assert.equal(url.searchParams.get("attributes[Ships by]"), "February 28, 2027");
});
test("rejects empty and malformed orders, and caps quantity", () => {
  assert.equal(preorderURL([], "x"), null);
  assert.equal(preorderURL([{ variantId: "1/../x", quantity: 1 }], "x"), null);
  assert.match(preorderURL([{ variantId: "1", quantity: 99 }], "x"), /\/cart\/1:10\?/);
});
test("home, shop and shipping terms are in the same pre-sale state", () => {
  assert.equal(state(read("index.html")), state(read("shop/index.html")));
  assert.equal(state(read("legal/shipping-returns/index.html")), state(read("shop/index.html")));
});
test("pre-sale cannot open without a price", () => {
  const shop = read("shop/index.html");
  if (state(shop) === "open") assert.match(shop, /data-price-cents="[1-9]\d*"/);
});
test("pre-sale cannot open while the nutrition panels are missing", () => {
  const shop = read("shop/index.html");
  if (state(shop) === "open") assert.doesNotMatch(shop, /PRESALE-BLOCKER/);
});
test("while closed, every ordering element is marked open-only", () => {
  const shop = read("shop/index.html");
  for (const tag of shop.match(/<[^>]*class="(?:ps-qty|ps-summary)"[^>]*>/g)) assert.match(tag, /data-when="open"/);
});
