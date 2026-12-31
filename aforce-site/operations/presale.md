# Shop and pre-sale

`/shop` uses the storefront design approved by Julius Burrell on December 27, 2026 (design frozen). Files: `shop/index.html` and `assets/shop/`.

Status: **`open`** for hydration sticks. Approvals confirmed by the founder on December 30, 2026: terms cleared by counsel, ship date, prices, nutrition, stick weights and directions. Cans are not on sale. Ships to the United States, Canada, the United Kingdom and the European Union. If a destination or rate changes in Shopify, update `index.html`, `assets/shop/app.js` and `legal/shipping-returns/index.html`.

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
