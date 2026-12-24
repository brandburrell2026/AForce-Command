/* AFORCE OS · facilitator test kit (prototype only)
   Open: long-press (0.7 s) the SIMULATED badge in Light Lab, or the Demo button in the app.
   Everything is stored on this phone (localStorage). Nothing is sent anywhere. */
(function(){
 if(window.__TK)return;const LS=localStorage;
 const get=(k,d)=>{try{const v=LS.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}};
 const set=(k,v)=>{try{LS.setItem(k,JSON.stringify(v))}catch(e){}};
 const TK=window.__TK={hooks:{}};
 /* count every tap while a task is running, in any AFORCE page */
 addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('#tkPanel'))return;const t=get('aforce.tk.task',null);if(t){t.taps=(t.taps||0)+1;set('aforce.tk.task',t)}},true);
 const css=`#tkPanel{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.55);font:15px/1.45 Inter,-apple-system,system-ui,sans-serif;color:#F7F4EF}
 #tkPanel .in{width:min(420px,100%);max-height:88vh;overflow:auto;background:#121212;border-radius:24px 24px 0 0;padding:18px 18px 26px;box-shadow:0 -10px 40px rgba(0,0,0,.5)}
 #tkPanel h3{font-size:18px;margin:0 0 2px}#tkPanel .k{font:600 11px/1.3 ui-monospace,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:#8D8A84;margin:16px 0 8px}
 #tkPanel button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
 #tkPanel .b{display:block;width:100%;min-height:48px;border-radius:999px;background:#F7F4EF;color:#090A0A;font-weight:650;margin-top:8px}
 #tkPanel .b2{display:block;width:100%;min-height:46px;border-radius:999px;box-shadow:inset 0 0 0 1px #33312D;font-weight:600;margin-top:8px}
 #tkPanel .r{color:#FF6B73}
 #tkPanel .row{display:flex;gap:8px;align-items:center}
 #tkPanel input,#tkPanel select{flex:1;min-height:44px;border-radius:12px;border:0;background:#1C1C1B;color:#F7F4EF;padding:0 12px;font:inherit;box-shadow:inset 0 0 0 1px #33312D}
 #tkPanel .seg{display:flex;gap:4px;padding:4px;border-radius:999px;background:#0B0B0B;box-shadow:inset 0 0 0 1px #232322}
 #tkPanel .seg button{flex:1;min-height:40px;border-radius:999px;font-size:13px;font-weight:600;color:#8D8A84}
 #tkPanel .seg button[aria-pressed=true]{background:#F7F4EF;color:#090A0A}
 #tkPanel .live{border-radius:16px;background:#1A1A19;padding:12px 14px;margin-top:8px}
 #tkPanel table{width:100%;border-collapse:collapse;font-size:12.5px}#tkPanel td,#tkPanel th{padding:5px 4px;border-bottom:1px solid #232322;text-align:left}
 #tkPanel .n{font-size:12.5px;color:#8D8A84}
 #tkPill{position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:2147482999;font:600 11px/1 ui-monospace,Menlo,monospace;letter-spacing:.08em;color:#090A0A;background:#E6C47A;padding:6px 10px;border-radius:999px;pointer-events:none;opacity:.92}`;
 function fmt(ms){const s=Math.round(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
 function pill(){let p=document.getElementById('tkPill');const t=get('aforce.tk.task',null);
  if(!t){if(p)p.remove();return}
  if(!p){p=document.createElement('div');p.id='tkPill';p.setAttribute('aria-hidden','true');document.body.appendChild(p)}
  p.textContent=`TASK ${t.n} · ${fmt(Date.now()-t.t0)} · ${t.taps||0} taps`}
 setInterval(pill,500);
 function csv(){const L=get('aforce.tk.log',[]);return ['participant,round,task,seconds,taps,result,ended_at'].concat(L.map(r=>[r.p,r.round,r.n,r.sec,r.taps,r.res,r.at].map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(','))).join('\n')}
 function open(){if(document.getElementById('tkPanel'))return;
  if(!document.getElementById('tkCss')){const s=document.createElement('style');s.id='tkCss';s.textContent=css;document.head.appendChild(s)}
  const d=document.createElement('div');d.id='tkPanel';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label','Facilitator test kit');
  document.body.appendChild(d);render();d.addEventListener('click',e=>{if(e.target===d)close()})}
 function close(){const d=document.getElementById('tkPanel');if(d)d.remove()}
 function render(){const d=document.getElementById('tkPanel');if(!d)return;const t=get('aforce.tk.task',null),L=get('aforce.tk.log',[]),p=get('aforce.tk.p',''),rd=get('aforce.tk.round','1'),H=TK.hooks;
  d.innerHTML=`<div class="in"><div class="row" style="justify-content:space-between"><h3>Facilitator kit</h3><button aria-label="Close" id="tkX" style="width:44px;height:44px;font-size:22px">×</button></div>
  <p class="n">For the person running the test. Stays on this phone.</p>
  <div class="k">Participant</div><div class="row"><input id="tkP" placeholder="P1" value="${p}" aria-label="Participant ID"><select id="tkR" aria-label="Round">${['1','2','3','4','5','Retest','Follow-up'].map(r=>`<option ${r===rd?'selected':''}>${r}</option>`).join('')}</select></div>
  <div class="k">Task timer</div>
  ${t?`<div class="live"><b>Task ${t.n}</b> running · ${fmt(Date.now()-t.t0)} · ${t.taps||0} taps</div>
   <div class="row"><button class="b" id="tkDone" style="flex:1">Done</button><button class="b2" id="tkHelp" style="flex:1">Needed help</button><button class="b2 r" id="tkGave" style="flex:1">Gave up</button></div>`
  :`<div class="row"><input id="tkN" inputmode="numeric" placeholder="Task number" aria-label="Task number"><button class="b" id="tkGo" style="width:auto;padding:0 22px;margin:0">Start</button></div><p class="n" style="margin-top:6px">Close this panel after Start. Long-press again to end the task.</p>`}
  ${H.cond?`<div class="k">Capture conditions</div><div class="seg" id="tkC">${[['auto','Real camera'],['good','Force pass'],['dark','Low light'],['motion','Motion'],['far','Too far']].map(([v,l])=>`<button data-v="${v}" aria-pressed="${H.cond.get()===v}">${l}</button>`).join('')}</div>`:''}
  ${H.depth?`<div class="k">Depth camera (check 7)</div><div class="seg" id="tkD"><button data-v="1" aria-pressed="${H.depth.get()}">Has depth camera</button><button data-v="0" aria-pressed="${!H.depth.get()}">No depth camera</button></div>`:''}
  <div class="k">Results · ${L.length}</div>
  ${L.length?`<table><tr><th>P</th><th>Task</th><th>Time</th><th>Taps</th><th>Result</th></tr>${L.slice(-8).reverse().map(r=>`<tr><td>${r.p}</td><td>${r.n}</td><td>${r.sec}s</td><td>${r.taps}</td><td>${r.res}</td></tr>`).join('')}</table>`:'<p class="n">No tasks logged yet.</p>'}
  <button class="b2" id="tkCsv">Export results (CSV)</button>
  <div class="k">Between participants</div>
  <button class="b" id="tkReset">Reset for next participant</button>
  <p class="n" style="margin-top:6px">Clears all app data and demo state. Results are kept until you clear them.</p>
  <button class="b2 r" id="tkClear">Clear results</button></div>`;
  const $=s=>d.querySelector(s);
  $('#tkX').onclick=close;
  $('#tkP').onchange=e=>set('aforce.tk.p',e.target.value.trim());
  $('#tkR').onchange=e=>set('aforce.tk.round',e.target.value);
  if($('#tkGo'))$('#tkGo').onclick=()=>{const n=$('#tkN').value.trim();if(!n){$('#tkN').focus();return}set('aforce.tk.p',$('#tkP').value.trim()||'P?');set('aforce.tk.task',{n,t0:Date.now(),taps:0});close()};
  const end=res=>{const t=get('aforce.tk.task',null);if(!t)return;const L=get('aforce.tk.log',[]);L.push({p:get('aforce.tk.p','P?'),round:get('aforce.tk.round','1'),n:t.n,sec:Math.round((Date.now()-t.t0)/1000),taps:t.taps||0,res,at:new Date().toISOString()});set('aforce.tk.log',L);LS.removeItem('aforce.tk.task');pill();render()};
  if($('#tkDone')){$('#tkDone').onclick=()=>end('done');$('#tkHelp').onclick=()=>end('needed help');$('#tkGave').onclick=()=>end('gave up')}
  if($('#tkC'))d.querySelectorAll('#tkC button').forEach(b=>b.onclick=()=>{H.cond.set(b.dataset.v);render()});
  if($('#tkD'))d.querySelectorAll('#tkD button').forEach(b=>b.onclick=()=>{H.depth.set(b.dataset.v==='1');render()});
  $('#tkCsv').onclick=async()=>{const c=csv();let ok=false;try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c],{type:'text/csv'}));a.download='aforce-usability-results.csv';document.body.appendChild(a);a.click();a.remove();ok=true}catch(e){}
   try{await navigator.clipboard.writeText(c);$('#tkCsv').textContent='Downloaded · also copied'}catch(e){$('#tkCsv').textContent=ok?'Downloaded':'Copy failed: long-press to select'}};
  $('#tkReset').onclick=()=>{const keep={};['aforce.tk.log','aforce.tk.round','aforce.mv'].forEach(k=>{const v=LS.getItem(k);if(v!=null)keep[k]=v});
   Object.keys(LS).filter(k=>k.startsWith('aforce')).forEach(k=>LS.removeItem(k));Object.entries(keep).forEach(([k,v])=>LS.setItem(k,v));
   try{sessionStorage.clear()}catch(e){}let top=window;try{while(top.parent&&top.parent!==top&&top.parent.location.href)top=top.parent}catch(e){}
   try{if(top!==window&&/index\.html|\/$/.test(top.location.pathname))top.location.hash='';top.location.reload()}catch(e){location.reload()}};
  $('#tkClear').onclick=()=>{if(confirm?true:true){LS.removeItem('aforce.tk.log');render()}};
 }
 TK.open=open;
 /* long-press trigger */
 TK.bind=function(el){if(!el||el.__tk)return;el.__tk=1;let tm;const start=e=>{tm=setTimeout(()=>{tm=null;el.__tkFired=1;open()},700)};const stop=()=>{if(tm){clearTimeout(tm);tm=null}};
  el.addEventListener('pointerdown',start);['pointerup','pointerleave','pointercancel'].forEach(ev=>el.addEventListener(ev,stop));
  el.addEventListener('click',e=>{if(el.__tkFired){el.__tkFired=0;e.preventDefault();e.stopImmediatePropagation()}},true);
  el.addEventListener('contextmenu',e=>e.preventDefault())};
})();
