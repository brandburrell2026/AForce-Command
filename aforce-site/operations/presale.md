# Shop and pre-sale

`/shop` uses the storefront design approved by Julius Burrell on December 27, 2026 (design frozen). Files: `shop/index.html` and `assets/shop/`.

Status: **`open`** for hydration sticks. Approvals confirmed by the founder on December 30, 2026: terms cleared by counsel, ship date, prices, nutrition, stick weights and directions. Cans are not on sale. United States only.

- Product facts, prices and settings: `assets/shop/data.js`. That file is public, so keep internal notes out of it.
- The brand comparison shows ingredients only. Set `compareAmounts` to `true` after the final AFORCE label is verified and counsel has reviewed the claims. It uses each brand's own label. Recheck every value before opening and every quarter, then update `rivalsRead`. Sweeteners are left out until the full AFORCE ingredient list is published.
- The ingredient list is not published. Add the complete current list from the manufacturer first.
- Serving weights follow the supplier panel: 12 g, and 13 g for Soursop Edge. Pack artwork needs to match before opening.
- The terrace photo carries an AI disclosure. Keep it with the photo.
- The proposed pre-order terms are not shown while the state is `notify`. Cancellation: any time before the order ships, for a full refund (founder decision, December 30, 2026). Counsel still has to clear the wording.

## Before opening

1. Shopify store at `shop.joinaforce.com` is active, with payments on and no storefront password blocking checkout.
2. These variants are active, titled as a 20-stick box, published to the online store, and priced to match `sticks.price`:
   - Watermelon Surge `69635927834842`
   - Berry Blast `69635927769306`
   - Soursop Edge `69635927802074`
   - The Watermelon Surge can 6-pack. Add its variant number to `presale.variants` as `red-6`, priced to match `packs[0].price`. Checkout stays locked while any number is blank. To add a can flavor later, add it to `canFlavors` and give it a variant number.
3. Each variant can sell ahead of stock, with a limit that matches sellable production.
   Cans also need an approved label and nutrition panel, and a confirmed ship date, before `approved.cans` is set.
4. Shipping rates and sales tax are configured. The Shopify order email states the ship date.
5. Final nutrition panels, ingredient lists and net weight match the approved pack for the batch being sold.
6. Counsel has cleared the terms. `/legal/shipping-returns`, `/legal/terms`, the shop terms in `assets/shop/app.js` and the Shopify refund policy all say the same thing.
7. One real order is placed, received and refunded.

## Open or close

1. In `assets/shop/data.js`, set each `presale.approved` line to `true` only when it is done, then set `presale.state` to `open`.
2. Set `data-presale="open"` on `<html>` in `index.html`, `shop/index.html` and `legal/shipping-returns/index.html`.
3. Run `node --test tests/*.test.cjs`.

To close, set the state back to `notify` and the three pages to `closed`.

If the ship date changes, search this folder for `February 28, 2027`.

## The First 200

Section `#first200` on `/shop`. Settings: `first200` in `assets/shop/data.js`. Set `on` to `false` when the offer ends.

- The page shows no counter. It does not count orders, reserve a bottle or enforce one per customer. Until the bottle is stock-tracked, work out the first 200 from paid three-box orders in Shopify.
- To connect stock: create the bottle in Shopify as its own item, $0, 200 in stock, not sold when out of stock, one per order, shipping weight set, hidden from search. Put its variant number in `bottleVariant`. A three-box order then carries one bottle to checkout.
- Before filling it, place a test order and a test with the bottle at zero stock. A sold-out bottle must not stop someone buying the sticks.
- The photograph is a design preview. Replace it, and remove the label, once the finished bottle is photographed.
- The bottle can also be bought on its own for $45 (founder decision, December 31, 2026): `bottle` in `data.js`. The option stays hidden until `variant` is filled. Use a separate Shopify item from the free one, so the two are never confused, and put both on the First Release shipping profile.
