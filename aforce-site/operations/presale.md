# Shop and pre-sale

`/shop` uses the storefront design approved by Julius Burrell on December 27, 2026 (design frozen). Files: `shop/index.html` and `assets/shop/`.

Status: **`notify`**. Visitors see prices, choose flavors and quantities, and join the waitlist. There is no order and no payment. Cans are display and waitlist only.

- Product facts, prices and settings: `assets/shop/data.js`. That file is public, so keep internal notes out of it.
- The competitor comparison in the design is not published. It needs legal approval first.
- The ingredient list is not published. Add the complete current list from the manufacturer first.
- Serving weights follow the supplier panel: 12 g, and 13 g for Soursop Edge. Pack artwork needs to match before opening.
- The terrace photo carries an AI disclosure. Keep it with the photo.
- The proposed pre-order terms are not shown while the state is `notify`. Confirm the cancellation policy before opening.

## Before opening

1. Shopify store `aforce-v2` is active, with payments on and no storefront password blocking checkout.
2. These variants are active, titled as a 20-stick box, published to the online store, and priced to match `sticks.price`:
   - Watermelon Surge `43817245868150`
   - Berry Blast `43817131606134`
   - Soursop Edge `43817131638902`
3. Each variant can sell ahead of stock, with a limit that matches sellable production.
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
