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

Section `#first200` on `/shop`. Settings: `first200` and `bottle` in `assets/shop/data.js`. The Shopify numbers are filled in, so merging shows the $45 bottle at once: set the bottle to Active in Shopify first, or it cannot be bought.

It ends by itself at 200, in two places:

1. **Checkout (the hard stop).** Discount code `FIRST200`: buy three stick boxes, get one gift bottle free. Total uses 200, one per customer.
2. **The page.** `/api/first-200` reads whether the gift bottle is in stock. At zero, or if Shopify cannot be read, the offer disappears and only the $45 bottle is left. It is checked again when someone presses Pre-order now.

To end it by hand, set `first200.on` to `false`.

Shopify setup:

- One product with the web address `aforce-ritual-glass-bottle`, priced $45, with two variants: `For purchase` and `First 200 gift`. Never make the gift variant $0. Only the discount makes it free, so nobody can order one without three boxes.
- Track stock on both. `First 200 gift` starts at 200. Do not sell either when out of stock.
- Do not restock the gift variant when an order is cancelled unless that bottle should be offered again.
- Put the product on the First Release shipping profile with its real weight.
- `First 200 gift` goes in `first200.bottleVariant`; `For purchase` goes in `bottle.variant`.

Before opening, place these tests: three boxes with the gift; one box with a paid bottle; three boxes at zero gift stock; a second order from the same customer, who must not be charged for a gift bottle.

The photograph is a design image, not the finished bottle. The founder had its "Design preview" label removed on Dec 31 2026. Replace the image once the finished bottle is photographed.

## U.S. shipping rate

$9.90 per order from Dec 31 2026 (was $4.90). To change it: publish the new number on the site first (`presale.shipping` in `data.js`, the home FAQ, `/science`, `/legal/shipping-returns`), then the Shopify rate, the Shopify shipping policy and the Shopify home page. Raising Shopify first would charge people more than the page says.
