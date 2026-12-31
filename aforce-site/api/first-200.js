/* Is the First 200 bottle still available? Reads the public Shopify product, returns yes or no. No secrets, no counts. */
"use strict";
const PRODUCT = "https://shop.joinaforce.com/products/aforce-ritual-glass-bottle.js";
module.exports = async function handler(req, res) {
  const send = (status, body, cache) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", cache);
    res.end(JSON.stringify(body));
  };
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return send(405, { error: "method_not_allowed" }, "no-store"); }
  const id = new URL(req.url, "https://www.joinaforce.com").searchParams.get("variant") || "";
  if (!/^\d{6,20}$/.test(id)) return send(400, { error: "invalid_variant" }, "no-store");
  try {
    const r = await fetch(PRODUCT, { signal: AbortSignal.timeout(4000), headers: { Accept: "application/json" } });
    if (!r.ok) throw new Error("shopify_" + r.status);
    const v = ((await r.json()).variants || []).find((x) => String(x.id) === id);
    return send(200, { open: !!v && v.available === true }, "public, max-age=0, s-maxage=15");
  } catch {
    /* not confirmed means not offered */
    return send(200, { open: false }, "no-store");
  }
};
