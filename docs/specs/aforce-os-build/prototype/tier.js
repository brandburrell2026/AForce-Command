/* AFORCE OS · membership preview (prototype only)
   One shared source of truth for what each plan can see and use.
   Founder preview: the header pill switches plans instantly, no checkout.
   Member journey: View plans and contextual invitations walk through a Demo purchase. Nothing is charged,
   no payment details are collected. Plans are cumulative: Performance includes Core, Ultimate includes both.
   Safety, privacy, Mind, crisis support and data controls are never gated. */
(function(){
if(window.AFTier)return;
const PLANS=[
 {k:'core',n:'Free',price:'AFORCE OS',pm:0,line:'Everything you need for every Moment. One Breath, hydration, Mind and AFORCE Read.',inc:''},
 {k:'perf',n:'Performance+',price:'[price]/month',pm:0,line:'Your primary AI coach, 45 video minutes a month, Clutch Replay and SkinIA compare.',inc:'Includes Free'},
 {k:'ult',n:'Elite',price:'[price]/month total',pm:0,line:'All four coaches, 100 shared video minutes a month, Body Twin, Concierge and Cascade.',inc:'Includes Free and Performance+',founder:true}];
const RANK={core:0,perf:1,ult:2};
/* Member-facing names: core = Free, perf = Performance+, ult = Elite (Dec 22 2026). The internal key 'perf' is kept from the
   Sept 2026 'OS Performance' tier so existing records and Apex entitlements keep working.
   Assignments. perf: founder-approved in the existing OS code (Clutch Replay, SkinIA longitudinal compare).
   ult: proposed for this preview, needs founder approval (no approved Elite list exists yet). */
const FEAT={
 clutch:{t:'perf',n:'Clutch Replay',status:'approved',sim:'Analysis is simulated'},
 skincompare:{t:'perf',n:'SkinIA compare',status:'approved',sim:'Sample photos'},
 infinity:{t:'ult',n:'AFORCE Infinity',status:'proposed'},
 bodytwin:{t:'ult',n:'Body Twin',status:'proposed',sim:'Sample data'},
 concierge:{t:'ult',n:'Concierge',status:'proposed',sim:'Actions are simulated'},
 cascade:{t:'ult',n:'Cascade',status:'proposed',sim:'Guided simulation'},
 nexus:{t:'ult',n:'NEXUS',status:'proposed',sim:'Guided simulation'}};
const KEY='aforce.tier';
let cur='core';try{const s=sessionStorage.getItem(KEY);if(RANK[s]!=null)cur=s}catch(e){}
const plan=k=>PLANS.find(p=>p.k===k);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const T={plans:PLANS,feat:FEAT,plan,
 get:()=>cur,name:k=>plan(k||cur).n,rank:k=>RANK[k||cur],
 atLeast:k=>RANK[cur]>=RANK[k],
 has:f=>!FEAT[f]||RANK[cur]>=RANK[FEAT[f].t],
 need:f=>FEAT[f]?FEAT[f].t:'core',
 set(k,src){if(RANK[k]==null||k===cur)return false;const from=cur;cur=k;try{sessionStorage.setItem(KEY,k)}catch(e){}pill();
  try{dispatchEvent(new CustomEvent('aftier',{detail:{from,to:k,src:src||'founder',down:RANK[k]<RANK[from]}}))}catch(e){}return true},
 reset(){closeSheet();T.set('core','reset');toast('Demo reset · Free · your data is untouched')}};
window.AFTier=T;

/* ---------- styles ---------- */
const css=`.afTP{position:absolute;top:calc(8px + env(safe-area-inset-top,0px));right:86px;z-index:95;min-height:24px;padding:0 10px 0 11px;border-radius:999px;border:1px solid rgba(247,244,239,.25);background:rgba(9,10,10,.82);color:#F7F4EF;font:500 9.5px/1 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.16em;text-transform:uppercase;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.afTP i{font-style:normal;font-size:8px;opacity:.75;letter-spacing:0}.afTP.p{border-color:rgba(247,244,239,.5)}.afTP.u{border-color:#E51E2A}
body.partOn .afTP{display:none}
.afTS{position:absolute;inset:0;z-index:130;display:none;align-items:flex-end;background:rgba(0,0,0,.55);font-family:Inter,system-ui,sans-serif;color:#F7F4EF}
.afTS.on{display:flex}
.afTS .in{width:100%;max-height:88%;overflow:auto;background:#121212;border-radius:26px 26px 0 0;padding:14px 20px calc(24px + env(safe-area-inset-bottom,0px));box-shadow:0 -12px 40px rgba(0,0,0,.6);animation:afTSup .28s cubic-bezier(.2,.8,.2,1)}
@keyframes afTSup{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.afTS .in{animation:none}}
.afTS .gr{width:38px;height:4px;border-radius:4px;background:rgba(247,244,239,.2);margin:0 auto 16px}
.afTS .ey{font:600 10.5px/1.3 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.16em;text-transform:uppercase;color:#8D8A84}
.afTS h2{font-size:24px;line-height:1.15;letter-spacing:-.015em;font-weight:600;margin:8px 0 6px}
.afTS p{font-size:14.5px;line-height:1.45;color:#B9B4AC;margin:0}
.afTS .pl{display:flex;flex-direction:column;gap:10px;margin:18px 0 6px}
.afTS .pr{display:flex;align-items:flex-start;gap:14px;width:100%;text-align:left;padding:15px 16px;border-radius:18px;background:rgba(247,244,239,.04);border:1px solid rgba(247,244,239,.1);color:inherit;font:inherit;cursor:pointer}
.afTS .pr[aria-checked="true"],.afTS .pr.cur{border-color:rgba(247,244,239,.55);background:rgba(247,244,239,.07)}
.afTS .pr b{display:block;font-size:16.5px;font-weight:600}.afTS .pr .pz{font:500 12px/1.3 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.06em;color:#F7F4EF;margin-top:3px}
.afTS .pr small{display:block;font-size:13px;line-height:1.4;color:#9C978F;margin-top:6px}
.afTS .ck{flex:none;width:24px;height:24px;border-radius:50%;border:1.5px solid rgba(247,244,239,.3);display:grid;place-items:center;margin-top:1px}
.afTS [aria-checked="true"] .ck,.afTS .cur .ck{border-color:#E51E2A;background:#E51E2A}
.afTS .ck svg{opacity:0}.afTS [aria-checked="true"] .ck svg,.afTS .cur .ck svg{opacity:1}
.afTS .tg{display:inline-block;margin-left:8px;padding:2px 7px;border-radius:999px;font:600 9px/1.4 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;background:rgba(229,30,42,.14);color:#FF6B73;vertical-align:2px}
.afTS .b1{display:block;width:100%;min-height:52px;border-radius:999px;border:0;background:#F7F4EF;color:#090A0A;font:600 16px Inter,system-ui,sans-serif;margin-top:18px;cursor:pointer}
.afTS .b1[disabled]{opacity:.55}
.afTS .b2{display:block;width:100%;min-height:46px;border:0;background:none;color:#B9B4AC;font:500 15px Inter,system-ui,sans-serif;margin-top:4px;cursor:pointer}
.afTS .px{display:flex;align-items:baseline;gap:8px;margin-top:16px}.afTS .px b{font-size:34px;font-weight:600;letter-spacing:-.02em}.afTS .px span{font-size:14px;color:#9C978F}
.afTS .rc{margin-top:16px;border-radius:16px;border:1px solid rgba(247,244,239,.1);padding:4px 16px}
.afTS .rc div{display:flex;justify-content:space-between;gap:12px;padding:11px 0;font-size:14px;border-top:1px solid rgba(247,244,239,.07)}.afTS .rc div:first-child{border-top:0}.afTS .rc span{color:#9C978F}
.afTS .nt{font-size:12.5px;color:#8D8A84;margin-top:12px;line-height:1.45}
.afTS .ft{display:flex;justify-content:space-between;align-items:center;margin-top:10px}
.afTS .lk{background:none;border:0;color:#B9B4AC;font:500 14px Inter,system-ui,sans-serif;min-height:44px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.afTS :focus-visible,.afTP:focus-visible{outline:2px solid #E51E2A;outline-offset:2px}
.afTT{position:absolute;left:50%;bottom:110px;transform:translateX(-50%);z-index:140;background:#F7F4EF;color:#090A0A;font:600 14px Inter,system-ui,sans-serif;padding:12px 18px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.45);opacity:0;pointer-events:none;transition:opacity .25s;white-space:nowrap}
.afTT.on{opacity:1}
.afTR{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:rgba(229,30,42,.12);border:1px solid rgba(229,30,42,.45);color:#F7F4EF;font:500 14px/1.35 Inter,system-ui,sans-serif;margin:0 0 14px}
.afTR i{flex:none;width:8px;height:8px;border-radius:50%;background:#E51E2A}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

const CK='<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2.5 6.2l2.3 2.3 4.7-5" stroke="#F7F4EF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
let scr=null,sheetEl=null,lastFocus=null,busy=false;
const host=()=>scr||(scr=document.querySelector('#phone .scr')||document.querySelector('.scr')||document.body);
function toast(t,ms){const h=host();let e=h.querySelector('.afTT');if(!e){e=document.createElement('div');e.className='afTT';e.setAttribute('role','status');h.appendChild(e)}e.textContent=t;e.classList.add('on');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('on'),ms||2200)}
T.toast=toast;
function pill(){const h=host();if(!h)return;let b=h.querySelector('.afTP');if(!b){b=document.createElement('button');b.className='afTP';b.type='button';b.onclick=()=>T.founder();h.appendChild(b)}
 b.innerHTML=`${plan(cur).n}<i aria-hidden="true">▾</i>`;b.setAttribute('aria-label',`Preview membership. Current plan ${plan(cur).n}. Change`);b.classList.toggle('p',cur==='perf');b.classList.toggle('u',cur==='ult')}
function openSheet(html,label,wire){const h=host();if(!sheetEl){sheetEl=document.createElement('div');sheetEl.className='afTS';sheetEl.setAttribute('role','dialog');sheetEl.setAttribute('aria-modal','true');
  sheetEl.addEventListener('click',e=>{if(e.target===sheetEl&&!busy)closeSheet(true)});sheetEl.addEventListener('keydown',e=>{if(e.key==='Escape'&&!busy)closeSheet(true)});h.appendChild(sheetEl)}
 if(!sheetEl.classList.contains('on'))lastFocus=document.activeElement;
 sheetEl.setAttribute('aria-label',label);sheetEl.innerHTML=`<div class="in"><div class="gr" aria-hidden="true"></div>${html}</div>`;sheetEl.classList.add('on');
 wire&&wire(sheetEl);const f=sheetEl.querySelector('[data-f]')||sheetEl.querySelector('button');if(f)setTimeout(()=>f.focus({preventScroll:true}),30)}
let onCancel=null;
function closeSheet(cancel){if(!sheetEl)return;sheetEl.classList.remove('on');sheetEl.innerHTML='';const c=onCancel;onCancel=null;try{lastFocus&&lastFocus.focus&&lastFocus.focus({preventScroll:true})}catch(e){}if(cancel&&c)c()}
T.close=()=>closeSheet(true);T.isOpen=()=>!!(sheetEl&&sheetEl.classList.contains('on'));

/* ---------- A. founder preview ---------- */
T.founder=()=>{onCancel=null;openSheet(`<div class="ey">Founder demo</div><h2>Preview membership</h2><p>Switches the whole phone instantly. Nothing is purchased or charged. Your Moments and data stay as they are.</p>
 <div class="pl" role="radiogroup" aria-label="Plan">${PLANS.map(p=>`<button class="pr" role="radio" aria-checked="${p.k===cur}" data-k="${p.k}" ${p.k===cur?'data-f':''}><span style="flex:1"><b>${p.n}${p.founder?'<span class="tg">Founder</span>':''}</b><div class="pz">${p.price}${p.inc?' · '+p.inc:''}</div><small>${p.line}</small></span><span class="ck" aria-hidden="true">${CK}</span></button>`).join('')}</div>
 <div class="ft"><button class="lk" data-reset>Reset demo</button><button class="lk" data-x style="text-decoration:none">Close</button></div>`,'Preview membership',el=>{
  el.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const k=b.dataset.k;closeSheet();if(T.set(k,'founder'))toast(`Previewing ${plan(k).n}`)});
  el.querySelector('[data-reset]').onclick=()=>T.reset();el.querySelector('[data-x]').onclick=()=>closeSheet()})};

/* ---------- B. member journey ----------
   invite(tier,{title,line,onDone,onCancel}) : focused plan preview → Demo purchase → confirm once → onDone()
   Cancel returns to the same place. A normal tap never switches the plan by itself. */
function checkout(k,o){const p=plan(k),down=RANK[k]<RANK[cur];busy=false;
 openSheet(`<div class="ey">${down?'Change plan':'Demo purchase'}</div><h2>${p.n}</h2><div class="px"><b>${p.pm?'$'+p.pm.toFixed(2):'$0'}</b><span>${p.pm?'per month · total plan price':'Free'}</span></div>
 <div class="rc"><div><span>Plan</span><b>${p.n}</b></div><div><span>Includes</span><b>${k==='core'?'Free':k==='perf'?'Free + Performance+':'Free, Performance+ and Elite'}</b></div>${down?'':`<div><span>Unlocks</span><b style="text-align:right">${esc(o.unlock||({perf:'Clutch Replay, SkinIA compare',ult:'Body Twin, Concierge, Cascade'})[k]||'')}</b></div>`}<div><span>Monthly total</span><b>${p.price.replace(' total','')}</b></div><div><span>Billing</span><b>Demo · no charge</b></div></div>
 <p class="nt">${down?'Your Moments, history and privacy choices stay. Paid features are hidden until you come back.':'This is a demo purchase. No payment details, no real charge. You can switch back any time.'}${k==='ult'?' [price]/month is the total price; it already includes Free and Performance+.':''}</p>
 <button class="b1" data-ok data-f>${down?'Switch to '+p.n:'Confirm demo purchase'}</button><button class="b2" data-no>Cancel</button>`,`Demo purchase · ${p.n}`,el=>{
  const ok=el.querySelector('[data-ok]');
  ok.onclick=()=>{if(busy)return;busy=true;ok.disabled=true;ok.textContent='Confirming…';
   setTimeout(()=>{T.set(k,'purchase');busy=false;onCancel=null;closeSheet();const msg=`${p.n} is ready.`;if(o&&o.onDone)o.onDone(msg);else toast(msg)},650)};
  el.querySelector('[data-no]').onclick=()=>closeSheet(true)})}
T.checkout=(k,o)=>{onCancel=o&&o.onCancel||null;checkout(k,o||{})};
T.invite=(f,o)=>{o=o||{};const k=FEAT[f]?FEAT[f].t:f;if(RANK[cur]>=RANK[k]){o.onDone&&o.onDone(null);return}const p=plan(k);onCancel=o.onCancel||null;
 openSheet(`<div class="ey">${p.n} · ${p.price}</div><h2>${esc(o.title||FEAT[f]&&FEAT[f].n||p.n)}</h2><p style="color:#E8E3DA">${esc(o.line||p.line)}</p>
 <div class="rc" style="margin-top:18px"><div><b>${p.n} · ${p.price}</b></div><div><span>${p.inc}${k==='ult'?'. [price]/month is the total plan price.':''}</span>${o.unlock?`<span style="display:block;margin-top:6px;color:#F7F4EF">Unlocks: ${esc(o.unlock)}</span>`:''}</div></div>
 ${FEAT[f]&&FEAT[f].sim?`<p class="nt">In this prototype: ${FEAT[f].sim.toLowerCase()}.</p>`:''}
 <button class="b1" data-ok data-f>Continue</button><button class="b2" data-no>Not now</button>`,`${p.n} · ${p.price}`,el=>{
  el.querySelector('[data-ok]').onclick=()=>checkout(k,o);el.querySelector('[data-no]').onclick=()=>closeSheet(true)})};
/* Deep links and direct entry: allowed → go; not allowed → focused plan preview, never a silent switch. */
T.guard=(f,go,o)=>{if(T.has(f)){go&&go();return true}T.invite(f,Object.assign({onDone:()=>go&&go()},o||{}));return false};
/* Inline confirmation inside the place the member returns to */
T.ribbon=(el,msg)=>{if(!el||!msg)return;const r=document.createElement('div');r.className='afTR';r.setAttribute('role','status');r.innerHTML=`<i aria-hidden="true"></i><span>${esc(msg)}</span>`;el.prepend(r);setTimeout(()=>{r.style.transition='opacity .5s';r.style.opacity='0';setTimeout(()=>r.remove(),520)},4200)};

const boot=()=>{pill()};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
