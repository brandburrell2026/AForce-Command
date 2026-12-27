/* AFORCE shop: product facts and settings. The page reads everything from here.
   This file is public. Keep internal notes out of it. See operations/presale.md.
   presale.state: 'notify' = choose and join the waitlist, no order and no payment. 'open' = Shopify checkout,
   and only when every line in presale.approved is true. sticks.price and packs[].price must equal the Shopify variant prices. */
window.AFORCE = {
  preview: true,
  presale: {
    state: 'notify', store: 'https://shop.drinkaforce.com', shipBy: 'February 28, 2027', max: 10,
    variants: { red: '43817245868150', blue: '43817131606134', green: '43817131638902',
      'red-6': '' },
    approved: { terms: false, shipDate: false,
      nutrition: false,
      packWeights: false,
      preparation: false,
      prices: false,
      cans: false },
    termsUrl: '/legal/shipping-returns#preorders', cancelEmail: 'info@alkalineforce.com', cancelHours: 48
  },
  waitlistUrl: '#shop-waitlist',
  waitlistTakesChoices: false,
  sticks: { perBox: 20, price: 7000, prep: 'Mix one stick with 12 fl oz (355 mL) of water, then stir or shake. Planned directions, pending manufacturer confirmation. Follow the final pack instructions when products launch.' },
  set: { name: 'The Complete Collection', line: 'One box of each', idea: 'One ritual. Three expressions.', boxes: 3, price: 21000 },
  canMax: 10,
  canFlavors: ['red'], /* cans in the pre-sale. The other flavors are shown as coming later */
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
};
