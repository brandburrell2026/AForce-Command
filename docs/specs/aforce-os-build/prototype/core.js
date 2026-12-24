/* AFORCE OS · shared core (prototype)
   One product registry, one consumption ledger, one routine, one consent record,
   shared by HydroScan, SkinIA Light Lab, Precision and the app.
   Stored on this device only (localStorage). Nutrient values: number = verified label value,
   0 = label says zero, null = not on file (never shown as zero). */
(function(){
if(window.AF)return;
const KEY='aforce.core.v1';
const CHECKED='Dec 12, 2026';
/* ---------- product records ---------- */
const P={
 'gatorade-tq-lemonlime-20':{name:'Gatorade Thirst Quencher',flavor:'Lemon-Lime',form:'rtd',containerOz:20,serving:'1 bottle · 20 fl oz · 591 mL',
  n:{calories:140,sugar:34,addedSugar:34,carbs:36,sodium:270,potassium:80,magnesium:null,caffeine:0,protein:0},
  ingredients:'Water, sugar, dextrose, citric acid, salt, sodium citrate, monopotassium phosphate, gum arabic, glycerol ester of rosin, natural flavor, Yellow 5',
  status:'verified',source:'Package nutrition label, as listed by US retailers',checked:CHECKED,hydration:'pending'},
 'lmnt-raw-stick':{name:'LMNT Drink Mix',flavor:'Raw Unflavored',form:'powder',perServing:'1 stick (6 g)',mixOz:[16,32],
  n:{calories:null,sugar:0,addedSugar:0,carbs:null,sodium:1000,potassium:200,magnesium:60,caffeine:0,protein:0},
  ingredients:'Salt (sodium chloride), magnesium malate, potassium chloride',
  status:'verified',source:'Manufacturer ingredients and nutrition page',checked:CHECKED,hydration:'water-only',directions:'Mix one stick with 16 to 32 fl oz of water'},
 'water-16_9':{name:'Water',flavor:'',form:'rtd',containerOz:16.9,serving:'Bottle · 16.9 fl oz · 500 mL',n:{calories:0,sugar:0,addedSugar:0,carbs:0,sodium:0,potassium:0,magnesium:0,caffeine:0,protein:0},status:'verified',source:'Plain water',checked:CHECKED,hydration:'full'},
 'aforce-watermelon-12':{name:'AFORCE',flavor:'Watermelon Surge',form:'rtd',containerOz:12,serving:'Can · 12 fl oz · 355 mL',
  n:{calories:null,sugar:null,addedSugar:null,carbs:null,sodium:null,potassium:null,magnesium:null,caffeine:null,protein:null},
  facts:['pH 8.8+ (lab-tested, Nov 2026)','Coconut water powder','Not a high-sodium formula'],
  status:'record-pending',source:'Label proof found (May 31, 2026). Not verified: serving size and net contents disagree, and some % Daily Values do not match their amounts. Numbers stay hidden until the formulation record is confirmed.',checked:null,hydration:'full',
  proof:{date:'2026-05-31',servingOz:12,netMl:325,n:{calories:25,sodium:20,carbs:13,fiber:2,sugar:4,addedSugar:0,protein:0,calcium:200,iron:1.4,potassium:820},
   issues:['Serving size 12 fl oz (355 mL) but net contents 325 mL (11 oz)','Potassium 820 mg is 17% DV, label says 15%','Iron 1.4 mg is 8% DV, label says 4%','Dietary fiber 2 g is 7% DV, label says 9%','Sodium 20 mg is 1% DV, label says 0%','"Net Wt." should read "Net Contents" for a liquid']}},
 'coffee-brewed':{name:'Coffee',flavor:'Brewed, hot',form:'rtd',containerOz:10,serving:'Ceramic cup · about 10 fl oz',
  n:{calories:null,sugar:null,addedSugar:null,carbs:null,sodium:null,potassium:null,magnesium:null,caffeine:null,protein:null},
  status:'unknown-strength',source:'Caffeine varies by bean and brew. Not on file.',checked:null,hydration:'pending'},
 'demo-volt-energy-16':{name:'Volt Energy',flavor:'Demo label · fictional',form:'rtd',containerOz:16,serving:'Can · 16 fl oz',
  n:{calories:10,sugar:0,addedSugar:0,carbs:3,sodium:200,potassium:null,magnesium:null,caffeine:200,protein:0},
  status:'fictional',source:'Fictional demonstration label',checked:CHECKED,hydration:'pending'},
 'demo-ignite-pre':{name:'Ignite Pre-Workout',flavor:'Demo label · fictional',form:'powder',perServing:'1 scoop',mixOz:[10,12],
  n:{calories:5,sugar:0,addedSugar:0,carbs:1,sodium:null,potassium:null,magnesium:null,caffeine:250,protein:0},
  status:'fictional',source:'Fictional demonstration label',checked:CHECKED,hydration:'pending'},
 'demo-northfield-collagen':{name:'Northfield Collagen Peptides',flavor:'Unflavored · demo label · fictional',form:'powder',perServing:'1 scoop (11 g)',mixOz:[8,16],
  n:{calories:40,sugar:0,addedSugar:0,carbs:0,sodium:40,potassium:null,magnesium:null,caffeine:0,protein:10,collagen:10},
  status:'fictional',source:'Fictional demonstration label',checked:CHECKED,hydration:'water-only',oral:true,skin:true},
 'demo-lumen-c-serum':{name:'Lumen Daily C Serum',flavor:'Demo label · fictional',form:'topical',perServing:'3 to 4 drops',
  n:{},status:'fictional',source:'Fictional demonstration label',checked:CHECKED,topical:true,skin:true},
 'demo-coastline-sport-20':{name:'Coastline Sports Drink',flavor:'Demo label · fictional',form:'rtd',containerOz:20,serving:'Bottle · 20 fl oz',
  n:{calories:130,sugar:32,addedSugar:32,carbs:34,sodium:null,potassium:60,magnesium:null,caffeine:0,protein:0},
  conflict:{field:'sodium',values:[[210,'Bottle label'],[160,'Product database']]},
  status:'fictional',source:'Fictional demonstration label',checked:CHECKED,hydration:'pending'},
 'generic-electrolyte':{name:'Electrolyte drink',flavor:'Brand not identified',form:'rtd',containerOz:16.9,serving:'Size you set',n:{calories:null,sugar:null,addedSugar:null,carbs:null,sodium:null,potassium:null,magnesium:null,caffeine:null,protein:null},status:'generic',source:'Picked by you · no label on file',checked:null,hydration:'pending'},
 'other-drink':{name:'Other drink',flavor:'Not identified',form:'rtd',containerOz:null,serving:'Size you set',n:{calories:null,sugar:null,addedSugar:null,carbs:null,sodium:null,potassium:null,magnesium:null,caffeine:null,protein:null},status:'generic',source:'Member entry',checked:CHECKED},
 'water':{name:'Water',flavor:'',form:'rtd',containerOz:null,serving:'Size you set',n:{calories:0,sugar:0,addedSugar:0,carbs:0,sodium:0,potassium:0,magnesium:0,caffeine:0,protein:0},status:'generic',source:'Plain water',checked:CHECKED},
 'generic-sports':{name:'Sports drink',flavor:'Brand not identified',form:'rtd',containerOz:20,serving:'Size you set',n:{calories:null,sugar:null,addedSugar:null,carbs:null,sodium:null,potassium:null,magnesium:null,caffeine:null,protein:null},status:'generic',source:'Picked by you · no label on file',checked:null,hydration:'pending'}
};
const FIELDS=[['sugar','Sugar','g'],['addedSugar','Added sugar','g'],['carbs','Carbohydrates','g'],['calories','Calories',''],['sodium','Sodium','mg'],['potassium','Potassium','mg'],['magnesium','Magnesium','mg'],['caffeine','Caffeine','mg'],['protein','Protein','g']];
/* ---------- state ---------- */
const blank=()=>({v:1,ledger:[],routine:[],consent:{skinia:true,labs:true,labsInHydro:false,labsInBreath:true,labsInSkin:false,healthInBreath:false},labs:{reports:[],obs:[],seeded:false,deleted:null,audit:[]},eyes:[],lessons:[],quiet:false,precision:false});
function load(){try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&s.v===1){const b=blank(),o=Object.assign(b,s);o.consent=Object.assign(blank().consent,s.consent||{});if(!o.labs||!Array.isArray(o.labs.reports))o.labs=blank().labs;o.labs.audit=o.labs.audit||[];o.eyes=o.eyes||[];return o}}catch(e){}return blank()}
let S=load();const subs=[];
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}subs.forEach(f=>{try{f(S)}catch(e){}})}
addEventListener('storage',e=>{if(e.key===KEY){S=load();subs.forEach(f=>{try{f(S)}catch(_){}})}});
const uid=p=>p+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
/* ---------- deterministic serving math ---------- */
function portion(e){const p=P[e.pid];if(!p)return 0;
 if(p.form==='powder')return (e.servings||1)*(e.drank==null?1:e.drank);
 return p.containerOz?(e.oz/p.containerOz):0}
function nutrients(e){const p=P[e.pid],k=portion(e),o={};if(!p)return o;for(const [f] of FIELDS){const v=p.n[f];o[f]=v==null?null:v*k}if(p.n.collagen!=null)o.collagen=p.n.collagen*k;return o}
function fluidOz(e){const p=P[e.pid];if(!p||p.topical)return 0;if(p.form==='powder')return (e.waterOz||0)*(e.drank==null?1:e.drank);return e.oz||0}
/* ---------- ledger: a scan is not consumption ---------- */
const L={
 add(x){const e=Object.assign({id:x.id||uid('c'),t:Date.now(),status:'scanned',source:'HydroScan'},x);if(S.ledger.some(z=>z.id===e.id))return e.id;S.ledger.push(e);save();return e.id},
 get:id=>S.ledger.find(z=>z.id===id),
 confirm(id,patch){const e=L.get(id);if(!e||e.status==='confirmed'&&!patch)return;Object.assign(e,patch||{},{status:'confirmed',ct:Date.now()});save()},
 undo(id){const e=L.get(id);if(e){e.status='undone';save()}},
 cancel(id){const e=L.get(id);if(e){e.status='cancelled';save()}},
 correct(id,pid){const e=L.get(id);if(e){e.corrected=e.pid;e.pid=pid;save()}},
 today(){const d=new Date();d.setHours(0,0,0,0);return S.ledger.filter(e=>e.t>=d.getTime())},
 totals(extra){const T={fluid:0,unknown:{}},rows=L.today().filter(e=>e.status==='confirmed').concat(extra?[extra]:[]);
  for(const [f] of FIELDS)T[f]=0;
  for(const e of rows){const n=nutrients(e);for(const [f] of FIELDS){if(n[f]==null){T.unknown[f]=(T.unknown[f]||0)+1}else T[f]+=n[f]}T.fluid+=fluidOz(e)}
  T.caffeineDrinks=rows.filter(e=>{const p=P[e.pid];return p&&(p.n.caffeine>0||(p.n.caffeine==null&&/coffee|energy|pre/i.test(e.pid)))}).length;T.count=rows.length;return T},
 clearToday(){const d=new Date();d.setHours(0,0,0,0);S.ledger=S.ledger.filter(e=>e.t<d.getTime());save()}
};
/* ---------- routine (SkinIA): added is not consumed ---------- */
const R={
 list:()=>S.routine.slice(),
 has:pid=>S.routine.some(r=>r.pid===pid),
 add(pid,start){if(R.has(pid))return;const p=P[pid]||{};S.routine.push({pid,name:p.name||pid,kind:p.topical?'Topical':'Oral',start:start||'Today',added:Date.now()});save()},
 remove(pid){S.routine=S.routine.filter(r=>r.pid!==pid);save()}
};
/* ---------- lab records (synthetic only in this prototype) ----------
   One record per report. Each result keeps its own provenance (page), any member correction,
   and is never invented: unread pages produce no results. */
const LOINC={glu:['2345-7','Glucose, fasting',['mg/dL'],'mg/dL'],a1c:['4548-4','Hemoglobin A1c',['%'],'%'],chol:['2093-3','Cholesterol, total',['mg/dL'],'mg/dL'],
 ldl:['13457-7','LDL cholesterol',['mg/dL'],'mg/dL'],hdl:['2085-9','HDL cholesterol',['mg/dL'],'mg/dL'],tg:['2571-8','Triglycerides',['mg/dL'],'mg/dL'],
 vitd:['1989-3','Vitamin D, 25-OH',['ng/mL','nmol/L'],'ng/mL'],b12:['2132-9','Vitamin B12',['pg/mL'],'pg/mL'],fe:['2498-4','Iron',['ug/dL'],'ug/dL'],
 ferr:['2276-4','Ferritin',['ng/mL'],'ng/mL'],tsh:['3016-3','TSH',['m[IU]/L'],'m[IU]/L'],crea:['2160-0','Creatinine',['mg/dL'],'mg/dL'],
 egfr:['98979-8','eGFR',['mL/min/{1.73_m2}'],'mL/min/{1.73_m2}'],alt:['1742-6','ALT',['U/L'],'U/L'],na:['2951-2','Sodium',['mmol/L'],'mmol/L'],
 k:['2823-3','Potassium',['mmol/L'],'mmol/L'],testo:['2986-8','Testosterone, total',['ng/dL'],'ng/dL'],
 /* sex-hormone identities are kept separate; codes to be confirmed by clinical review before release */
 tfree:['2991-8','Testosterone, free',['pg/mL','ng/dL'],'pg/mL'],tbio:['2990-0','Testosterone, bioavailable',['ng/dL'],'ng/dL'],
 e2:['2243-4','Estradiol (E2)',['pg/mL'],'pg/mL'],shbg:['13967-5','Sex hormone-binding globulin (SHBG)',['nmol/L'],'nmol/L']};
const UNITS={'mg/dL':'mg/dL','%':'%','ng/mL':'ng/mL','nmol/L':'nmol/L','pg/mL':'pg/mL','µg/dL':'ug/dL','ug/dL':'ug/dL','mIU/L':'m[IU]/L','uIU/mL':'m[IU]/L','mL/min/1.73m²':'mL/min/{1.73_m2}','mL/min/1.73m2':'mL/min/{1.73_m2}','U/L':'U/L','mmol/L':'mmol/L','ng/dL':'ng/dL','mIU/mL':'m[IU]/mL'};
const UNIT_SHOW={'ug/dL':'µg/dL','m[IU]/L':'mIU/L','mL/min/{1.73_m2}':'mL/min/1.73m²'};
const DAY=864e5,dayOf=iso=>new Date(iso+'T12:00:00').getTime();
function audit(what){S.labs.audit.push({t:Date.now(),what});if(S.labs.audit.length>60)S.labs.audit.shift()}
const LABS={
 LOINC,UNITS,unitShow:u=>UNIT_SHOW[u]||u,
 /* who may read: 'precision' needs the main switch; other capabilities need their own switch too */
 allowed(cap){const c=S.consent;if(!c.labs)return false;if(cap==='precision')return true;if(cap==='hydro')return !!c.labsInHydro;if(cap==='breath')return !!c.labsInBreath;if(cap==='skin')return !!c.labsInSkin;return false},
 reports(cap){if(!cap||!LABS.allowed(cap))return [];return S.labs.reports.filter(r=>r.status==='confirmed').sort((a,b)=>a.collected<b.collected?-1:1)},
 draft:id=>S.labs.reports.find(r=>r.id===id),
 addDraft(r){S.labs.reports=S.labs.reports.filter(x=>!(x.status==='review'&&x.docId===r.docId));S.labs.reports.push(Object.assign({status:'review',added:Date.now()},r));audit('Report read: '+r.collected);save();return r.id},
 confirm(id){const r=LABS.draft(id);if(!r)return;r.status='confirmed';r.confirmedAt=Date.now();r.results=r.results.filter(x=>!x.discard);{const nc=r.results.filter(x=>x.corrected).length;if(nc)audit('Corrected by member: '+nc+' result'+(nc>1?'s':''))}audit('Report confirmed: '+r.collected+' · '+r.results.length+' results');save()},
 discardDraft(id){S.labs.reports=S.labs.reports.filter(r=>!(r.id===id&&r.status==='review'));save()},
 outdated:r=>Date.now()-dayOf(r.collected)>365*DAY,
 latest(cap){const a=LABS.reports(cap);return a.length?a[a.length-1]:null},
 current(cap){const l=LABS.latest(cap);return l&&!LABS.outdated(l)?l:null},
 /* every value of one marker across confirmed reports, each with its own provenance */
 series(code,cap){const out=[];for(const r of LABS.reports(cap))for(const x of r.results)if(x.code===code)out.push({collected:r.collected,report:r.id,lab:r.lab,value:x.value,unit:x.unit,range:x.range,page:x.page,corrected:x.corrected||null,repeat:!!x.repeat});return out},
 flag(x){const r=String(x.range||'');const v=+x.value;if(r.startsWith('<'))return v>=+r.slice(1)?'hi':'';if(r.startsWith('>'))return v<=+r.slice(1)?'lo':'';const m=r.split(/[–-]/).map(Number);if(m.length===2&&!isNaN(m[0]))return v<m[0]?'lo':v>m[1]?'hi':'';return ''},
 setConsent(k,v){S.consent[k]=v;audit((v?'Allowed: ':'Turned off: ')+k);save()},
 deleteAll(){const n=S.labs.reports.length;S.labs.reports=[];S.labs.obs=[];S.labs.glp=null;S.labs.summary=null;S.labs.deleted={t:Date.now(),count:n};S.labs.seeded=true;audit('Deleted all lab history ('+n+' reports)');save();return n},
 /* proof that nothing connected can still read deleted or revoked records */
 verify(){return ['precision','hydro','breath','skin'].map(c=>({cap:c,reports:LABS.reports(c).length,results:LABS.reports(c).reduce((n,r)=>n+r.results.length,0)}))}
};
/* ---------- private health observations: part of the ONE private health record (S.labs).
   Same main switch, same deletion, same audit. Never read by Circle, coaches, Replay, ads or plan engines.
   Classification is deterministic; nothing is inferred beyond what the member said. ---------- */
const PH_K={appetite:'Low appetite',nausea:'Nausea',gi:'Constipation or digestion',sleep:'Interrupted sleep',sweats:'Night sweats',flush:'Hot flashes',energy:'Lower energy',desire:'Change in sexual desire',erect:'Erection difficulties',cycle:'Menstrual changes',dry:'Dryness or discomfort'};
const PH_RX=[['appetite',/\b(no appetite|low appetite|not hungry|can'?t eat much|barely eat(ing)?|lost my appetite|food noise is gone)\b/i],['nausea',/\b(nause(a|ous)|queasy|feel sick to my stomach)\b/i],['gi',/\b(constipat\w*|bloat(ed|ing)|haven'?t gone to the bathroom)\b/i],['sweats',/\bnight sweats?\b|\bsweat(ing|y)? (at|in the) night\b/i],['flush',/\bhot flash(es)?\b|\bhot flush(es)?\b/i],['erect',/\berect(ion|ile)\b|\bED\b/],['desire',/\b(libido|sex drive|sexual desire|desire for sex|interest in sex|no desire)\b/i],['cycle',/\b(period|periods|menstrual|my cycle)\b/i],['dry',/\b(vaginal )?dryness\b|\bpain(ful)? (during|with) sex\b/i],['sleep',/\b(kept waking( up)?|interrupted sleep|couldn'?t stay asleep|can'?t stay asleep|broken sleep|wak(e|ing) up (several|multiple|a few|many) times|wak(e|ing) up (at|in the) night)\b/i],['energy',/\b(low energy|no energy|exhausted all|always tired|energy (is|has been) (low|down))\b/i]];
const PH_FLAG=/\b(bleeding after menopause|post-?menopausal bleeding|lump in my (testicle|breast)|testicular (lump|pain)|breast lump|erection (that )?(won'?t go down|lasting (hours|over)))\b/i;
function PHS(){if(!S.labs.obs)S.labs.obs=[];return S.labs.obs}
const PH={K:PH_K,
 classify(t){t=String(t||'');if(PH_FLAG.test(t))return {flag:true};const hits=PH_RX.filter(([,r])=>r.test(t)).map(([k])=>k);return hits.length?{kinds:[...new Set(hits)]}:null},
 canWrite:src=>!!S.consent.labs&&(src!=='breath'||!!S.consent.healthInBreath),
 add(kind,o){o=o||{};if(!PH_K[kind]||!PH.canWrite(o.src))return null;const d=o.date||new Date().toISOString().slice(0,10);const a=PHS();
  /* one observation per kind per day: a repeat replaces, never double counts */
  const i=a.findIndex(x=>x.kind===kind&&x.date===d);const x={id:uid('obs'),kind,date:d,src:o.src||'tap',text:o.text||null,synthetic:!!o.synthetic};if(i>=0)a[i]=x;else a.push(x);
  audit('Private observation: '+PH_K[kind]+' · '+(o.src||'tap'));save();return x},
 remove(id){S.labs.obs=PHS().filter(x=>x.id!==id);audit('Observation removed');save()},
 list(cap){if(!LABS.allowed(cap==='breath'?'breath':'precision'))return [];return PHS().slice().sort((a,b)=>a.date<b.date?-1:1)}
};
/* ---------- feature flags: every capability can be switched off alone; nothing else breaks ---------- */
const FLAGS={wut_check_enabled:true,wut_optical_enabled:false,precision_private_health:true,skin_optical_evolution:true,glp1_support:true};
/* ---------- GLP-1 Support (Performance Protocol, Master Spec v2.0 §50-62). Medication context lives in the ONE private health record (S.labs).
   Member-confirmed only, never inferred. No dose is collected. It changes timing and order of preparation only:
   never HydroState, fluid quantities, medication, or diagnosis. No medication name in notifications or analytics. ---------- */
const GLP={MEDS:['Semaglutide','Tirzepatide','Liraglutide','Other','Prefer not to say'],DAYS:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],
 PRI:['Hydration','Protein consistency','Recovery','Daily routine','Low-appetite support','Energy','Movement','Reminder support'],
 get(){return S.labs.glp||null},
 enable(o){if(!S.consent.labs)return null;S.labs.glp=Object.assign({on:true,med:null,sched:'Weekly',day:null,pri:['Hydration','Protein consistency','Movement'],feel:{},done:{},since:Date.now()},S.labs.glp||{},o||{},{on:true});audit('GLP-1 Support turned on');save();return S.labs.glp},
 set(k,v){const g=S.labs.glp;if(!g)return;g[k]=v;save()},
 medDay(){const g=S.labs.glp;return g&&g.day?GLP.DAYS.indexOf(g.day):-1},
 off(){S.labs.glp=null;audit('GLP-1 Support turned off and its context deleted');save()}};
/* ---------- Eye Check sessions: measured, unavailable and simulated never mixed ---------- */
const EYES={
 add(x){S.eyes.push(Object.assign({id:uid('eye'),t:Date.now()},x));if(S.eyes.length>60)S.eyes.shift();save()},
 list:kind=>S.eyes.filter(e=>!kind||e.kind===kind).slice(),
 clear(){S.eyes=[];save()}
};
/* ---------- validated messaging between AFORCE frames ---------- */
function send(win,type,data){try{win.postMessage({af:1,type,data},location.origin)}catch(e){}}
function listen(fn){addEventListener('message',e=>{if(e.origin!==location.origin)return;const d=e.data;if(!d||d.af!==1||typeof d.type!=='string')return;fn(d.type,d.data||{},e)})}
/* ---------- demo seeds ---------- */
function at(h,m){const d=new Date();d.setHours(h,m||0,0,0);return d.getTime()}
const SEEDS={
 comboDay(){L.clearToday();
  L.add({id:'seed-coffee',pid:'coffee-brewed',oz:10,t:at(7,10),status:'confirmed'});
  L.add({id:'seed-pre',pid:'demo-ignite-pre',servings:1,waterOz:12,t:at(11,30),status:'confirmed'});
  L.add({id:'seed-energy',pid:'demo-volt-energy-16',oz:16,t:at(14,5),status:'scanned'});},
 ava(){if(!R.has('demo-northfield-collagen')){}},
 /* Ava's two earlier synthetic reports. Seeded once; never re-created after a deletion unless the demo is reset. */
 avaLabs(force){if(S.labs.seeded&&!force)return;const V={glu:[92,90],a1c:[5.3,5.4],chol:[176,180],ldl:[98,101],hdl:[58,60],tg:[84,80],vitd:[19,22],b12:[480,505],fe:[70,68],ferr:[24,21],tsh:[1.9,1.7],crea:[0.80,0.81],egfr:[98,97],alt:[17,20],na:[140,139],k:[4.2,4.4],testo:[26,29]};
  const RG={glu:'70–99',a1c:'4.0–5.6',chol:'<200',ldl:'<100',hdl:'>39',tg:'<150',vitd:'30–100',b12:'232–1245',fe:'50–170',ferr:'15–150',tsh:'0.45–4.5',crea:'0.57–1.00',egfr:'>59',alt:'0–32',na:'134–144',k:'3.5–5.2',testo:'8–48'};
  [['2024-03-08','seed-r24',0],['2025-09-16','seed-r25',1]].forEach(([d,id,i])=>{if(S.labs.reports.some(r=>r.id===id))return;
   S.labs.reports.push({id,docId:id,lab:'Meridian Demo Labs',collected:d,status:'confirmed',synthetic:true,pages:1,rejectedPages:[],confirmedAt:dayOf(d)+3*DAY,
    results:Object.keys(V).map(c=>({code:c,loinc:LOINC[c][0],name:LOINC[c][1],value:V[c][i],unit:LOINC[c][3],range:RG[c],page:1}))})});
  S.labs.seeded=true;S.labs.deleted=null;save()},
 /* Precision private health demo. who: 'ava' (she/her) or 'marcus' (he/him). Synthetic, labelled. */
 privateHealth(who){who=who==='marcus'?'marcus':'ava';const P={
   ava:{lab:'Meridian Demo Labs',dates:['2025-03-11','2025-12-09','2026-06-02','2026-11-18'],v:{testo:[27,29,24,22],tfree:[2.1,2.3,1.8,1.6],e2:[142,118,64,41],shbg:[71,74,80,86]},
     rg:{testo:'8–48',tfree:'0.3–4.1',e2:'21–251',shbg:'17–124'},held:[['Progesterone','0.4','ng/mL'],['FSH','38.2','mIU/mL']],
     obs:[['sweats',[2,5,9,12,16,19,23,26]],['sleep',[2,3,9,12,16,19,26]],['flush',[5,12,19,23]],['energy',[9,16]],['dry',[20]]]},
   marcus:{lab:'Meridian Demo Labs',dates:['2024-10-08','2025-06-12','2026-03-20','2026-11-24'],v:{testo:[612,548,431,345],tfree:[118,104,82,63],tbio:[262,231,182,141],e2:[31,29,26,24],shbg:[38,40,42,44]},
     rg:{testo:'264–916',tfree:'46–224',tbio:'110–575',e2:'8–35',shbg:'10–57'},held:[['LH','3.1','mIU/mL'],['Prolactin','9.4','ng/mL']],
     obs:[['sleep',[1,4,8,11,15,18,22,25]],['energy',[4,11,18,25]],['desire',[8,15,22]],['erect',[15]]]}}[who];
  S.labs.reports=S.labs.reports.filter(r=>!/^seed-ph-/.test(r.id));
  P.dates.forEach((d,i)=>{const res=Object.keys(P.v).map(c=>({code:c,loinc:LOINC[c][0],name:LOINC[c][1],value:P.v[c][i],unit:LOINC[c][3],range:P.rg[c],page:1}));
   S.labs.reports.push({id:'seed-ph-'+i,docId:'seed-ph-'+i,lab:P.lab,collected:d,status:'confirmed',synthetic:true,pages:1,rejectedPages:[],confirmedAt:dayOf(d)+2*DAY,results:res,
    held:i===P.dates.length-1?P.held.map(([n,v,u])=>({name:n,shown:v,unit:u})):[]})});
  if(who==='marcus')S.labs.reports=S.labs.reports.filter(r=>/^seed-ph-/.test(r.id));
  else{S.labs.seeded=false;SEEDS.avaLabs(true)}
  const today=new Date();S.labs.obs=[];P.obs.forEach(([k,days])=>days.forEach(n=>{const d=new Date(today.getTime()-(28-n)*DAY).toISOString().slice(0,10);S.labs.obs.push({id:uid('obs'),kind:k,date:d,src:'sample',synthetic:true})}));
  S.labs.member=who;S.labs.deleted=null;S.labs.summary=null;audit('Sample member loaded: '+who);save();return who}
};
window.AF={P,FIELDS,state:()=>S,save,on:f=>subs.push(f),L,R,LABS,PH,FLAGS,GLP,EYES,nutrients,fluidOz,portion,send,listen,SEEDS,reset(){S=blank();save()},
 fmt(v,u){if(v==null)return 'Not on file';const r=u==='g'?Math.round(v*10)/10:Math.round(v);return r+(u?' '+u:'')}};
})();
