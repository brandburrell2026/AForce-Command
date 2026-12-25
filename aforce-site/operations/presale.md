# Sticks pre-sale

Status: built and **closed**. One-time boxes of 20 sticks. **Price: not set**, pending the final pre-sale strategy. The current draft says orders ship by February 28, 2027 and can be cancelled any time before shipping. Cans and AutoPilot are not offered.

While closed, the shop page shows the same flavor carousel with a waitlist button and no quantities, price, ship date or checkout. A Sticks / Cans switch shows both formats; cans are display-only and always lead to the waitlist, including after pre-sale opens.

Preview: `/shop?presale=preview` (checkout is disabled in preview).

## Before opening

0. Set the price once, in cents, in `data-price-cents` on `#preorder-form` in `shop/index.html`. Until then no price shows and checkout stays off.
1. Shopify store `aforce-v2` is active, with payments on and no storefront password blocking checkout.
2. These three variants are active, priced to match `data-price-cents`, titled as a 20-stick box, and published to the online store:
   - Watermelon Surge `43817245868150`
   - Berry Blast `43817131606134`
   - Soursop Edge `43817131638902`
3. Each variant can sell ahead of stock, with a limit that matches sellable production.
4. Shipping rates and sales tax are configured. The Shopify order email states the February 28, 2027 ship date.
5. Replace the `PRESALE-BLOCKER` line in `shop/index.html` with the final nutrition panels and ingredient lists. Tests fail if this is skipped.
6. Counsel has cleared `/legal/shipping-returns` and `/legal/terms`, and their draft notices are removed. The Shopify refund policy matches.
7. One real order is placed, received and refunded.

## Open or close

Change `data-presale` on `<html>` in **all three** of `index.html`, `shop/index.html` and `legal/shipping-returns/index.html` (`closed` or `open`), then run `node --test tests/*.test.cjs`.

If the ship date changes, search this folder for `February 28, 2027`.
