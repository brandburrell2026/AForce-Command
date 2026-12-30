/* AFORCE Science: product facts for the Science page. The page reads them from here. This file is public: keep internal notes out.
   labelApproved: true only after final label sign-off. cans: null until the can has its own approved panel; never copy stick values.
   algaeMg: null shows "Amount not yet confirmed". tests: a line shows Published only with a result and a report link. */
window.AFORCE_SCIENCE = {
  labelApproved: false,
  shop: '/shop',
  formats: {
    sticks: { name: 'Hydration sticks', one: 'hydration stick', serving: '1 stick', pack: '20 sticks per box',
      prep: 'Mix one stick with 12 fl oz (355 mL) of water, then stir or shake. Planned directions, pending manufacturer confirmation.' },
    cans: { name: 'Ready-to-drink cans', one: 'ready-to-drink can', serving: '1 can, 12 fl oz (355 mL)', pack: 'Coming soon',
      prep: 'Ready to drink. No mixing.' }
  },
  cans: { red: { panel: null, ing: null }, blue: { panel: null, ing: null }, green: { panel: null, ing: null } },
  flavors: {
    red: { name: 'Watermelon Surge', algae: 'Chlorella', algaeMg: null, story: 'chlorella',
      n: { cal: 30, K: 600, Mg: 230, Ca: 170, Na: 35, fiber: 2, carb: 8, sugars: 2, added: 0, protein: 0, fat: 0, iron: 1 },
      ing: 'Evaporated coconut water powder, organic agave inulin, magnesium citrate, natural flavoring, allulose, calcium citrate, potassium carbonate, chlorella, citric acid, silicon dioxide, sea salt, organic stevia extract.' },
    blue: { name: 'Berry Blast', algae: 'Dulse', algaeMg: null, story: 'dulse',
      n: { cal: 30, K: 600, Mg: 230, Ca: 170, Na: 28, fiber: 2, carb: 8, sugars: 2, added: 0, protein: 0, fat: 0, iron: 0.5 },
      ing: 'Evaporated coconut water powder, organic agave inulin, natural flavoring, magnesium citrate, allulose, calcium citrate, potassium carbonate, citric acid, silicon dioxide, sea salt, organic stevia extract, dulse powder.' },
    green: { name: 'Soursop Edge', algae: 'Sea Moss', algaeMg: null, story: 'seamoss',
      n: { cal: 30, K: 730, Mg: 263, Ca: 190, Na: 35, fiber: 2, carb: 8, sugars: 3, added: 0, protein: 0, fat: 0, iron: 0.9 },
      ing: 'Evaporated coconut water powder, organic agave inulin, magnesium citrate, allulose, calcium citrate, potassium carbonate, natural flavoring, citric acid, silicon dioxide, sea salt, organic stevia extract, Irish moss powder.' }
  },
  /* VERIFICATION. status: 'none' until a genuine report exists AND its publication is approved. Then:
     { status:'done', result:'...', format:'sticks', flavor:'red', batch:'...', lab:'...', method:'...', date:'...', url:'...' }
     Every one of these is required. If any is missing, the line stays Planned. */
  tests: [
    ['Ingredient identity and sourcing', 'Species, origin and processing of each signature algae, confirmed by the supplier.'],
    ['Mineral composition', 'Potassium, magnesium, calcium and sodium measured in the finished product.'],
    ['Iodine', 'Measured because seaweeds naturally vary in iodine.'],
    ['Heavy metals and contaminants', 'Screened because algae can take up metals from the water they grow in.'],
    ['Microbiological quality', 'Checked in the finished product.'],
    ['Finished-product pH', 'Measured as sold for cans, and as prepared for sticks.'],
    ['Stability and shelf life', 'Confirmed over time, in the final packaging.']
  ].map(([name, why]) => ({ name, why, status: 'none' })),
  /* BATCH PASSPORTS. A pack QR code opens /science?batch=CODE#passport. Add one entry per released batch:
     'CODE': { flavor:'red', format:'sticks', made:'...', bestBy:'...', report:'https://...' } */
  batches: {}
};
