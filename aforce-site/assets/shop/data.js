/* AFORCE shop: product facts and settings. The page reads everything from here.
   This file is public. Keep internal notes out of it. See operations/presale.md.
   presale.state: 'notify' = choose and join the waitlist, no order and no payment. 'open' = Shopify checkout,
   and only when every line in presale.approved is true. sticks.price and packs[].price must equal the Shopify variant prices. */
window.AFORCE = {
  preview: false,
  presale: {
    state: 'open', store: 'https://shop.joinaforce.com', shipBy: 'February 28, 2027', max: 3, /* boxes per order, any mix of flavors */ shipping: '$9.90',
    variants: { red: '69635927834842', blue: '69635927769306', green: '69635927802074' },
    approved: { terms: true, shipDate: true, nutrition: true, packWeights: true, preparation: true, prices: true },
    termsUrl: '/legal/shipping-returns#preorders', cancelEmail: 'info@alkalineforce.com'
  },
  waitlistUrl: '#shop-waitlist',
  waitlistTakesChoices: false,
  /* THE FIRST 200. Shown only while Shopify confirms gift bottles are in stock, so it ends by itself at 200. on: false ends it at once.
     bottleVariant is the gift bottle's Shopify variant, code the Shopify discount that makes it free. See operations/presale.md. */
  first200: { on: true, boxes: 3, bottleVariant: '69679220097242', code: 'FIRST200' },
  /* the same bottle, bought on its own. It appears only once variant holds the paid bottle's Shopify variant number; price must match Shopify */
  bottle: { variant: '69679220064474', price: 4500, max: 3, name: 'AFORCE Ritual Glass Bottle', detail: '16 oz clear glass, steel cap' },
  sticks: { perBox: 20, price: 7000, prep: 'Mix one stick with 12 fl oz (355 mL) of water, then stir or shake.' },
  set: { name: 'The Complete Collection', line: 'One box of each', idea: 'One ritual. Three expressions.', boxes: 3, price: 21000 },
  canMax: 10,
  canFlavors: [], /* cans in the pre-sale: none yet, sticks open first. Add 'red' here and its variant as 'red-6' when the can is ready */
  packs: [
    { id: 6, name: 'The Everyday Collection', cans: 6, price: 3000 }
  ],
  illustrative: false,
  flavors: {
    red: { learn: 'A freshwater green alga, made up of single microscopic cells.', taste: 'Bright watermelon.', pick: 'You like a fruit flavor that is bright and familiar.', algaeAmount: null,
      photo: null, name: 'Watermelon Surge', algae: 'Chlorella', algaeNote: 'A freshwater green alga.', note: 'Bright watermelon. A fresh place to begin.',
      n: { grams: 12, cal: 30, K: 600, Mg: 230, Ca: 170, Na: 35, fiber: 2, carb: 8, sugars: 2, added: 0, protein: 0, fat: 0, iron: 1 } },
    blue: { learn: 'A red seaweed from cold northern coasts, long eaten in Ireland and Iceland.', taste: 'Mixed berry.', pick: 'You reach for berry first.', algaeAmount: null,
      photo: null, name: 'Berry Blast', algae: 'Dulse', algaeNote: 'A red seaweed from cold northern coasts.', note: 'Mixed berry. A different expression of your daily ritual.',
      n: { grams: 12, cal: 30, K: 600, Mg: 230, Ca: 170, Na: 28, fiber: 2, carb: 8, sugars: 2, added: 0, protein: 0, fat: 0, iron: 0.5 } },
    green: { learn: 'Irish moss, a red seaweed of Atlantic shores, long used in Irish kitchens.', taste: 'Tropical soursop.', pick: 'You want something tropical and less expected.', algaeAmount: null,
      photo: null, name: 'Soursop Edge', algae: 'Sea Moss', algaeNote: 'Irish moss, a red seaweed of Atlantic shores.', note: 'Tropical soursop, for a different kind of everyday.',
      n: { grams: 13, cal: 30, K: 730, Mg: 263, Ca: 190, Na: 35, fiber: 2, carb: 8, sugars: 3, added: 0, protein: 0, fat: 0, iron: 0.9 } }
  },
  rtd: { approved: false, panel: null },
  /* Read from each Nutrition Facts label. Recheck before launch and every quarter. null = no amount stated.
     ns = "not a significant source of" on the label. Neither means zero. */
  /* false = ingredients only. Set true once the final AFORCE label is verified and the claims are reviewed. */
  compareAmounts: false,
  rivalsRead: 'December 27, 2026',
  rivals: [
    { id: 'gt', brand: 'Gatorade', name: 'Gatorade Thirst Quencher Lemon Lime', serving: 'one 35 g packet', K: 70, Mg: null, Ca: 'ns', fiber: 'ns', added: 32, sugars: 32, Na: 230, water: '16 fl oz', url: 'https://www.pepsicoproductfacts.com/Home/Product?gtin=00052000047004',
      checked: 'The original powder, in its single-serve packet. Read from the Nutrition Facts and ingredient list on the brand owner\u2019s product facts page, updated December 6, 2026.', ing: { coco: false, inulin: false, algae: false, sugar: true } },
    { id: 'lo', brand: 'Liquid I.V.', name: 'Liquid I.V. Hydration Multiplier Lemon Lime', serving: 'one 16 g stick', K: 370, Mg: null, Ca: 'ns', fiber: 'ns', added: 11, sugars: 11, Na: 500, water: '16 fl oz', url: 'https://www.liquid-iv.com/products/lemon-lime-hydration-multiplier',
      checked: 'The original formula. Read from the Nutrition Facts image and ingredient list on the brand page.', ing: { coco: false, inulin: false, algae: false, sugar: true } },
    { id: 'ba', brand: 'BODYARMOR', name: 'BODYARMOR Flash I.V. Lemon Lime', serving: 'one 7 g packet', K: 700, Mg: 65, Ca: 80, fiber: null, added: 0, sugars: 0, Na: 510, water: '16 to 32 fl oz', url: 'https://www.heb.com/product-detail/product/15392016',
      checked: 'Read from retailer listings of the Nutrition Facts, ingredient list and pack directions.', ing: { coco: true, inulin: false, algae: false, sugar: false } },
    { id: 'lm', brand: 'LMNT', name: 'LMNT Citrus Salt', serving: 'one 6 g stick', K: 200, Mg: 60, Ca: 'ns', fiber: 'ns', added: null, sugars: 0, Na: 1000, water: null, url: 'https://drinklmnt.com/products/lmnt-recharge-electrolyte-drink',
      checked: 'Read from the Nutrition Facts image and ingredient list on the brand page.', ing: { coco: false, inulin: false, algae: false, sugar: false } },
    { id: 'gz', more: true, brand: 'Gatorade', name: 'Gatorade Zero Lemon Lime', serving: 'one 3.5 g stick', K: 80, Mg: null, Ca: 'ns', fiber: 'ns', added: 0, sugars: 0, Na: 270, water: '20 fl oz', url: 'https://www.gatorade.com/powders/gatorade-zero/lemon-lime-single-serve-sticks',
      checked: 'Read from the Nutrition Facts and ingredient list on the brand page, updated by the brand on December 6, 2026. An older answer on the same page says 70 mg of potassium. We use the 80 mg on the label.', ing: { coco: false, inulin: false, algae: false, sugar: false } },
    { id: 'li', more: true, brand: 'Liquid I.V.', name: 'Liquid I.V. Sugar-Free Lemon Lime', serving: 'one 13 g stick', K: 370, Mg: null, Ca: 'ns', fiber: 'ns', added: 0, sugars: 0, Na: 500, water: '16 fl oz', url: 'https://www.liquid-iv.com/products/lemon-lime-hydration-multiplier-sugar-free',
      checked: 'Read from the Nutrition Facts image and ingredient list on the brand page. Some retailers still show an earlier label with 530 mg of sodium and 380 mg of potassium.', ing: { coco: false, inulin: false, algae: false, sugar: false } }
  ]
};
