/* AFORCE OS · Infinity — the next layer of the same app.
   Body Twin, One Breath intake, Concierge, NEXUS / Universal Cascade, Medication (Compatibility Guard),
   Mind, Performance Age (sample). Runs inside the same phone screen as the rest of the prototype.
   Real in this prototype: navigation, state, the guided demo, check-ins, approvals.
   Simulated: speech, wearables, camera, airline request, every model. Nothing here diagnoses. */
(function(){
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const NN='<span class="nn" aria-hidden="true"><span>N</span><span class="b"></span><span class="f">N</span></span>';
const IMG=k=>`inf/${k}.jpg`;
const CHK='<svg viewBox="0 0 22 22" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="10" stroke="#3a3833" stroke-width="1.2"/><path class="inf-dc" d="M6.5 11.3l3 3 6-6.6" stroke="#E51E2A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHEV='<svg width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden="true"><path d="M1 1l6 6-6 6" stroke="#76726C" stroke-width="1.6"/></svg>';
const vib=p=>{try{if(G.gest&&navigator.vibrate)navigator.vibrate(p)}catch(e){}};
const S0=()=>({tw:{layer:'rep',focus:null,ang:0},dose:false,allLabs:false,m:'atlas',knee:null,shoulder:null,light:false,reach:false,band:{m:'pro',c:'black'},mk:0,mine:false,seat:null,mood:null,mrm:false,heard:false});
let S=S0(),cur='today',root,V,T=[];const G={gest:false};
const later=(f,ms)=>{const t=setTimeout(f,ms);T.push(t);return t};
const clearT=()=>{T.forEach(clearTimeout);T=[]};

/* ---------- shell ---------- */
const TABS=[['today','Today','<svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="7"/><circle cx="9" cy="9" r="1.5" fill="currentColor"/></svg>'],
 ['body','Body','<svg viewBox="0 0 18 18"><circle cx="9" cy="3.6" r="2"/><path d="M9 6.2v6M5 8.2l4-1.4 4 1.4M6.6 16.4L9 12.2l2.4 4.2"/></svg>'],
 ['orb'],
 ['concierge','Concierge','<svg viewBox="0 0 18 18"><path d="M3 6h12M3 10h12M3 14h7"/><circle cx="14" cy="14" r="1.6" fill="currentColor"/></svg>'],
 ['you','You','<svg viewBox="0 0 18 18"><circle cx="9" cy="6.4" r="3"/><path d="M3.4 16c.8-3 3-4.6 5.6-4.6s4.8 1.6 5.6 4.6"/></svg>']];
const TABOF={make:'body',sq:'body',today:'today',body:'body',knee:'body',shoulder:'body',movement:'body',concierge:'concierge',nexus:'concierge',you:'you',meds:'you',health:'you',mind:'you',age:'you'};
function mount(){if(root)return;const scr=$('#phone .scr')||$('.scr');if(!scr)return;
 root=document.createElement('section');root.className='inf';root.setAttribute('aria-label','AFORCE OS Infinity');
 root.innerHTML=`<div class="inf-v" id="infV"></div><nav class="inf-bar" aria-label="Infinity">${TABS.map(([id,l,ic])=>id==='orb'?`<button class="inf-tab" data-ia="breath" aria-label="One Breath"><span class="o">${NN}</span>Breath</button>`:`<button class="inf-tab" data-ig="${id}">${ic}${l}</button>`).join('')}</nav><div class="inf-cap" id="infCap" role="status" aria-live="polite"><span></span><b><i></i></b></div><div class="inf-toast" id="infToast" role="status"></div>`;
 scr.appendChild(root);V=$('#infV',root);
 root.addEventListener('click',onClick);
}
const top=(right)=>`<div class="inf-top"><button class="inf-back" data-ia="exit" aria-label="Back to AFORCE OS"><svg width="9" height="14" viewBox="0 0 9 14" fill="none" aria-hidden="true"><path d="M8 1L2 7l6 6" stroke="currentColor" stroke-width="1.7"/></svg><span class="inf-mark">${NN}</span>AFORCE OS</button>${right||'<span class="inf-ey">Infinity</span>'}</div>`;
const back=(to,label)=>`<div class="inf-top"><button class="inf-back" data-ig="${to}"><svg width="9" height="14" viewBox="0 0 9 14" fill="none" aria-hidden="true"><path d="M8 1L2 7l6 6" stroke="currentColor" stroke-width="1.7"/></svg>${label}</button><span class="inf-ey">Infinity</span></div>`;
const tag=(t,c)=>`<span class="inf-tag ${c||''}">${t}</span>`;
let toastT;function toast(t){const e=$('#infToast');if(!e)return;e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),2400)}

/* ---------- screens ---------- */
const SCR={
today:()=>`${top('<button class="inf-av" data-ig="you" aria-label="You">JB</button>')}
 <div class="inf-ey r">Infinity · preview</div>
 <h1 class="inf-h1 inf-greet" style="margin-top:12px">${DAY?`${DAY.clk&&/PM/.test(DAY.clk)&&parseInt(DAY.clk)<12&&parseInt(DAY.clk)>=5?"Good evening":DAY.clk&&/PM/.test(DAY.clk)?"Good afternoon":"Good morning"},<br>${DAY.p.n}.`:"Good evening,<br>Julius."}</h1>
 <button class="inf-core" data-ia="breath" aria-label="One Breath. Tap to talk">
  <canvas id="infCore" aria-hidden="true"></canvas>
  <span class="inf-coreMark">${NN}</span>
 </button>
 <div class="inf-coreSt"><i></i><span id="infCoreSt">Ready · tap the core and say it once</span></div>
 <div class="inf-noticed" aria-label="What AFORCE noticed">
  <span><b>Sleep</b>Short night</span><span><b>Knee</b>${S.knee?S.knee:'Reported'}</span><span><b>London</b>9:40 AM</span>
 </div>
 <button class="inf-card" data-ig="concierge" style="display:flex;width:100%;text-align:left;gap:14px;align-items:center;margin-top:18px">
  <div style="flex:1"><div class="inf-ey">Next Moment</div><div class="inf-h3" style="margin-top:7px">London tomorrow.</div><div class="inf-n" style="margin-top:3px">Flight 9:40 AM · ${S.heard?'Concierge organized it':'Concierge is ready'}</div></div>${CHEV}</button>
 <button class="inf-card" data-ig="body" style="display:flex;width:100%;gap:14px;align-items:center;margin-top:10px;text-align:left">
  <div style="width:54px;height:72px;border-radius:12px;background:#000 url(${IMG('atlas_full')}) center 30%/cover;flex:none"></div>
  <div style="flex:1"><div class="inf-ey">Body Twin</div><div class="inf-h3" style="margin-top:7px">Right knee</div><div class="inf-n">${S.knee?'Today: '+S.knee:'Reported yesterday · check in today'}</div></div>${tag('Reported','rep')}</button>
 <p class="inf-n" style="margin-top:16px;display:flex;align-items:center;gap:8px"><i style="width:6px;height:6px;border-radius:50%;background:#2765FF;display:inline-block"></i>Phantom linked · dormant · Return cue on landing</p>`,
concierge:()=>{const a=S.seat;return `${top()}
 <div class="inf-ey">Concierge</div>
 <h1 class="inf-h1" style="margin-top:12px">London<br>tomorrow.</h1>
 <p class="inf-p" style="margin-top:14px;color:#F7F4EF;font-size:17px;letter-spacing:-.01em">Your travel preparation is organized.</p>
 <div class="inf-card" style="margin-top:18px;padding:4px 18px">
  <div class="inf-chk">${CHK}<div><div class="t">Travel routine</div><div class="s">TravelGate · flight 9:40 AM · leave 7:05 AM</div></div></div>
  <div class="inf-chk">${CHK}<div><div class="t">Medication checklist</div><div class="s">New prescription goes in your carry-on. Timing stays exactly as your clinician set it.</div></div></div>
  <div class="inf-chk">${CHK}<div><div class="t">Recovery</div><div class="s">Easy knee mobility tonight · aisle seat to stretch on the flight</div></div></div>
  <div class="inf-chk">${CHK}<div><div class="t">Sleep</div><div class="s">Lights out 10:15 PM after a short night</div></div></div>
 </div>
 <div class="inf-card" style="margin-top:10px">
  <div style="display:flex;justify-content:space-between;align-items:center"><span class="inf-ey">Needs your approval</span>${tag('External action')}</div>
  <div class="inf-h3" style="margin-top:9px">Request an aisle seat</div>
  <div class="inf-n" style="margin-top:4px">${a===true?'Approved · request sent to the airline (simulated)':a===false?'Not requested. Nothing changed.':'AFORCE never books, buys or messages without you.'}</div>
  ${a==null?'<div class="inf-row" style="margin-top:14px"><button class="inf-btn s" data-ia="seat-yes">Approve</button><button class="inf-btn s g" data-ia="seat-no">Not now</button></div>':''}
 </div>
 <button class="inf-btn" style="margin-top:14px" data-ig="nexus">See how it connects</button>`},

nexus:()=>`${back('concierge','Concierge')}
 <div class="inf-ey">NEXUS · Universal Cascade</div>
 <h1 class="inf-h2" style="margin-top:10px">One action.<br>Every system updated.</h1>
 <div class="inf-nx">${nexusSVG()}</div>
 <div class="inf-sec" style="margin-top:8px;flex-wrap:wrap">Live from this session<span id="infCasSum"></span></div><div class="inf-card" style="padding:8px 16px"><div class="inf-log" id="infLog"></div></div><p class="inf-n" style="margin-top:12px">Every action you take here lands in this log: One Breath, approvals, check-ins, doses, mood, replays. Gold means Decision Guard held something back.</p>
 <button class="inf-btn" style="margin-top:14px" data-ia="engine">Watch the engine run</button><button class="inf-btn g" style="margin-top:10px" data-ig="body">Open Body Twin</button>`,

body:()=>{const v=S.m==='vera',T=S.tw,R=twRegions(),f=T.focus&&R.find(r=>r.k===T.focus);return `${top(`<div class="inf-seg" role="group" aria-label="Twin"><button class="${!v?'on':''}" data-ia="m-atlas">Atlas</button><button class="${v?'on':''}" data-ia="m-vera">Vera</button></div>`)}
 <div class="inf-ey">Body Twin</div>
 <h1 class="inf-h2" style="margin-top:10px">${T.layer==='rec'?'Where you are recovering.':T.layer==='mov'?'How you are moving.':'What you have told AFORCE.'}</h1>
 <div class="inf-seg tw-layers" role="tablist" aria-label="Layer">${[['rep','Reported'],['rec','Recovery'],['mov','Movement']].map(([k,t])=>`<button role="tab" aria-selected="${T.layer===k}" class="${T.layer===k?'on':''}" data-ia="tw-${k}">${t}</button>`).join('')}</div>
 <div class="inf-tw ${T.anat&&f&&AN[f.k]?'anat':''}" id="infTw">${T.anat&&f&&AN[f.k]?`${anatSVG(f.k)}<div class="an-tag"><b>${AN[f.k].side}</b><span>Illustrative anatomy · not your insides</span></div>`:twSVG()}${twFrames(S.m==='vera'?'vera':'atlas')?`<div class="tw-dial" id="twDial" aria-live="polite">${twDial()}</div>`:''}<button class="tw-play" data-ia="tw-play" aria-label="Play the twin"><svg width="11" height="11" viewBox="0 0 10 10" fill="#fff"><path d="M1 0l9 5-9 5z"/></svg>Play</button><div class="tw-cap" id="twCap"></div></div>
 ${f?`<div class="tw-card inf-in"><div class="hd"><div><div class="inf-ey">${f.src}</div><div class="inf-h3" style="margin-top:6px">${f.n}</div></div>${tag(f.st,f.tone==='red'?'unk':f.tone==='amb'?'sam':'rep')}</div>
   ${AN[f.k]?`<div class="inf-seg tw-view" role="tablist" aria-label="View"><button class="${T.anat?'':'on'}" data-ia="tw-photo">Your twin</button><button class="${T.anat?'on':''}" data-ia="tw-anat">Anatomy</button></div>`:''}
   <div class="tw-days">${f.days.map((d,i)=>`<i class="${d}" title="day ${i+1}"></i>`).join('')}<span>last 7 days</span></div>
   <p class="inf-n" style="margin-top:10px">${f.note}</p>
   ${f.k==='knee'?`<div class="tw-tl" aria-label="Recovery timeline"><div class="done"><i></i><b>Yesterday</b><span>Sore · you reported</span></div><div class="${S.knee?'done now':'wait'}"><i></i><b>Today</b><span>${S.knee?S.knee+' · you reported':'Check in to add today'}</span></div><div class="plan"><i></i><b>Tomorrow</b><span>${S.knee==='Worse'?'Easy mobility · notes ready for a clinician':'Easy mobility · planned'}</span></div></div>${S.knee?'<p class="inf-n tw-once">One check-in. Your twin, the anatomy view and Recovery all show it.</p>':''}`:''}
   <div class="inf-row" style="margin-top:14px">${f.go?`<button class="inf-btn s" data-ig="${f.go}">Check in</button>`:`<button class="inf-btn s" data-ia="tw-checkin">Check in</button>`}<button class="inf-btn s g" data-ig="movement">Compare movement</button></div>
   <button class="inf-link" data-ia="tw-all">All areas</button></div>`
 :`<div class="tw-list">${R.filter(r=>T.layer==='rep'?r.rep:true).map(r=>`<button data-ia="tw-f-${r.k}"><i class="${r.tone}"></i><div><b>${r.n}</b><span>${T.layer==='rec'?r.rec:T.layer==='mov'?r.mov:r.st+' · '+r.when}</span></div>${CHEV}</button>`).join('')}</div>`}
 ${!f&&T.layer==='mov'?`<button class="mk-entry sq" data-ia="sq-open"><div><b>Record 3 squats</b><span>Phone propped side-on · 15 seconds · your movement on your own video</span></div><i>›</i></button>`:''}
 ${f?'':`<button class="mk-entry" data-ia="mk-open"><div><b>${S.mine?'Your twin':'Make your own twin'}</b><span>${S.mine?'On this phone · tap to redo or delete':'One slow turn · about 20 seconds · stays on your phone'}</span></div><i>›</i></button>`+dayRow()}
 <p class="inf-n" style="margin-top:16px;text-align:center">${T.layer==='rep'?'A highlight marks something you reported, never a diagnosis.':T.layer==='rec'?'From your training log and check-ins · sample data.':'Sample motion · no camera measurement is made.'} Sample twin render: your own scan replaces it.</p>`},
knee:()=>region('knee','Right knee','How does your right knee feel today?','knee','32%','54%','center 35%'),
shoulder:()=>region('shoulder','Left shoulder','How does your left shoulder feel today?','atlas_shoulder','78%','46%','center 28%'),

movement:()=>`${back('body','Body Twin')}
 <div class="inf-ey">Movement · replay</div>
 <h1 class="inf-h2" style="margin-top:10px">Deeper than last week.</h1>
 <div class="inf-mv" id="infMv">${mvSVG()}</div><div class="inf-mvRead"><div><span>Knee angle</span><b id="infAng">—</b></div><div><span>Hip vs knee</span><b id="infDep">Top of rep</b></div></div>
 <div class="inf-leg"><span><i></i>Last week</span><span><i class="r"></i>Today</span>${tag('Sample motion','sam')}</div>
 <div class="inf-scrub"><button id="infPlay" data-ia="play-mv" aria-label="Play the replay"><svg width="12" height="12" viewBox="0 0 10 10" fill="#F7F4EF"><path d="M1 0l9 5-9 5z"/></svg></button><div class="inf-trk" id="infTrk" role="slider" aria-label="Replay position" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0"><span id="infTk"></span><b id="infTb"></b></div><em id="infTime">0.0s</em></div>
 <div class="inf-card" style="margin-top:18px;padding:6px 18px"><div class="inf-kv"><span>Squat</span><b>Bodyweight · 1 rep</b></div><div class="inf-kv"><span>Bottom knee angle</span><b>${Math.round(kneeAng(POSE.wk))}° → ${Math.round(kneeAng(POSE.td))}°</b></div><div class="inf-kv"><span>Knee comfort</span><b>${S.knee||'Not checked in'}</b></div></div>
 <p class="inf-n" style="margin-top:12px">Illustrative replay on a sample photo. No camera measurement or injury assessment is made.</p>`,
you:()=>`${top()}
 <div class="inf-ey">You</div><h1 class="inf-h1" style="margin-top:12px">Private<br>by default.</h1>
 <p class="inf-p" style="margin-top:12px">Everything here is optional and stays yours.</p>
 <div class="bnd" id="infBand"><div class="bnd-img"><img src="inf/bands/${S.band.m}_${S.band.c}.jpg" alt="AFORCE ${S.band.m==='pro'?'Phantom Pro':'Phantom'} in ${S.band.c==='black'?'Black':'Champagne'}"></div>
  <div class="bnd-tx"><div class="inf-ey">Your band</div><div class="bnd-h">${S.band.m==='pro'?'Phantom Pro':'Phantom'}<span>${S.band.c==='black'?'Black':'Champagne'}</span></div>
  <p class="inf-n">${S.band.m==='pro'?'Screenless. Titanium and forged carbon. Built for athletes who train every day.':'Screenless. One quiet pulse for LOCK-IN. Made to be worn every day.'}</p>
  <div class="bnd-ctl"><div class="inf-seg">${[['phantom','Phantom'],['pro','Phantom Pro']].map(([k,t])=>`<button class="${S.band.m===k?'on':''}" data-ia="bm-${k}">${t}</button>`).join('')}</div>
  <div class="bnd-sw">${[['black','#1b1b1b'],['champagne','#c9a57c']].map(([k,c])=>`<button class="${S.band.c===k?'on':''}" data-ia="bc-${k}" aria-label="${k}" style="--c:${c}"></button>`).join('')}</div></div>
  <p class="inf-n" style="margin-top:10px">Connected · haptics on · battery 6 days <span style="color:#6f6b65">· sample</span></p></div></div>
 <div class="inf-card" style="margin-top:24px;padding:2px 18px">${[['meds','Medications',S.dose?'Both doses confirmed today':'Next dose 8:00 AM'],['health','Health','Your baseline · documented'],['mind','Mind','Private · how you are'],['age','Performance Age','Sample · estimates off until reviewed'],['nexus','How everything connects','NEXUS and Universal Cascade']].map(([g,b,t])=>`<button class="inf-kv" data-ig="${g}" style="width:100%;text-align:left"><div><div style="font-size:16px;font-weight:500">${b}</div><div class="inf-n" style="margin-top:2px">${t}</div></div>${CHEV}</button>`).join('')}</div>`,

sq:()=>{const k=S.sq||0;
 if(k===0)return `${back('body','Body')}<div class="inf-ey">Movement · record</div><h1 class="inf-h2" style="margin-top:10px">Side-on. Whole body in frame.</h1>
 <div class="mk-vf sqv"><video id="sqCam" autoplay playsinline muted></video><img id="sqDemo" src="${IMG('atlas_squat')}" alt=""><svg class="sq-gd" viewBox="0 0 200 360" aria-hidden="true"><rect x="40" y="16" width="120" height="330" rx="18" fill="none" stroke="rgba(247,244,239,.5)" stroke-width="1.5" stroke-dasharray="5 6"/><line x1="20" y1="300" x2="180" y2="300" stroke="rgba(39,101,255,.7)" stroke-width="1.5"/></svg><span class="sq-src" id="sqSrc">Demo · sample member</span></div>
 <ul class="mk-ck" id="sqCk"><li>Phone propped at hip height, side-on</li><li>Feet on the blue line</li><li>Three slow squats, any depth</li></ul><button class="inf-btn" style="margin-top:16px" data-ia="sq-go">Record 3 squats</button>`;
 if(k===1)return `${back('body','Body')}<div class="inf-ey">Recording</div><div class="sq-rep"><b id="sqN">1</b><span>of 3</span></div><div class="inf-mv" id="infMv">${mvSVG()}</div><div class="inf-mvRead"><div><span>Knee angle</span><b id="infAng">—</b></div><div><span>Hip vs knee</span><b id="infDep">Top of rep</b></div></div><p class="inf-n" style="text-align:center;margin-top:10px">Demo tracking on a sample member. On your phone, tracking runs on your video.</p>`;
 return `${back('body','Body')}<div class="inf-ey" style="color:#A9BEFF">Saved · on this phone</div><h1 class="inf-h1" style="margin-top:12px">Deeper than<br>last week.</h1>
 <div class="inf-card" style="margin-top:20px;padding:6px 18px"><div class="inf-kv"><span>Reps</span><b>3 of 3</b></div><div class="inf-kv"><span>Bottom knee angle</span><b>${Math.round(kneeAng(POSE.wk))}° → ${Math.round(kneeAng(POSE.td))}°</b></div><div class="inf-kv"><span>Depth</span><b>At parallel</b></div><div class="inf-kv"><span>Right knee</span><b>${S.knee||'Not checked in'}</b></div></div>
 <p class="inf-n" style="margin-top:12px">A pose estimate from video, not a measurement. Nothing about injury is inferred.</p>
 <div class="inf-row" style="margin-top:18px"><button class="inf-btn s" data-ig="movement">See the replay</button><button class="inf-btn s g" data-ia="why-last">Why</button></div>`},
make:()=>{const k=S.mk;const vf=(inner,cls)=>`<div class="mk-vf ${cls||''}">${inner}<svg class="mk-guide" viewBox="0 0 200 360" aria-hidden="true"><path d="M78 40a22 22 0 1 0 44 0a22 22 0 1 0 -44 0M70 78h60l14 110-10 4-8-60v200h-20l-6-110-6 110H74V132l-8 60-10-4z" fill="none" stroke="rgba(247,244,239,.55)" stroke-width="1.5" stroke-dasharray="4 5"/></svg></div>`;
 if(k===0)return `${back('body','Body')}<div class="inf-ey">Your Body Twin</div><h1 class="inf-h1" style="margin-top:12px">Your twin.<br>Only yours.</h1>
 <p class="inf-p" style="margin-top:12px">One slow turn in front of your phone. About 20 seconds. AFORCE builds your twin on this phone.</p>
 <ul class="mk-pr"><li><b>Optional</b><span>AFORCE works fully without it.</span></li><li><b>Stays on this phone</b><span>Encrypted. Never uploaded unless you choose to back it up.</span></li><li><b>Never used to guess your health</b><span>It shows what you report. Nothing is diagnosed from your body.</span></li><li><b>Delete anytime</b><span>One tap removes every photo and the twin.</span></li></ul>
 <div class="inf-row" style="margin-top:22px"><button class="inf-btn" data-ia="mk-cam">Use camera</button></div><button class="inf-lnk" style="margin-top:14px" data-ia="mk-pics">Or choose 3 photos from your library</button>`;
 if(k===1){const h=S.mkh;return `${back('body','Body')}<div class="inf-ey">Set up · 1 of 3</div><h1 class="inf-h2" style="margin-top:10px">${h?'Your helper walks around you.':'Prop your phone. Step back.'}</h1>
 <div class="inf-seg" style="margin-top:14px;width:max-content"><button class="${h?'':'on'}" data-ia="mk-solo">On my own</button><button class="${h?'on':''}" data-ia="mk-help">Someone helps</button></div>${vf(`<img src="${TWF.vera[0]}" alt="" style="opacity:.28">`,'fb')}
 <ul class="mk-ck" id="mkCk">${h?'<li>Helper holds the phone at chest height, upright</li><li>You stand still, arms slightly out</li><li>They walk one slow circle, about 2 meters away</li>':'<li>Phone propped upright at waist height, about 2.5 meters away</li><li>Head to feet inside the outline</li><li>You turn slowly in place. The phone stays still</li>'}</ul><button class="inf-btn" style="margin-top:16px" data-ia="mk-go" id="mkGo" disabled>${h?'Start recording':'Start in 5 seconds'}</button>`}
 if(k===2)return `${back('body','Body')}<div class="inf-ey">Capturing · 2 of 3</div><h1 class="inf-h2" style="margin-top:10px" id="mkSay">Turn slowly to your right.</h1>${vf(`<img id="mkImg" src="${TWF.vera[0]}" alt=""><div class="mk-cd" id="mkCd"></div>`,'live fb')}<div class="mk-ring" id="mkRing">${ANG.map((_,i)=>`<i data-i="${i}"></i>`).join('')}</div><p class="inf-n" style="text-align:center;margin-top:8px">Demo uses a sample member. Your phone captures you.</p>`;
 if(k===3)return `${back('body','Body')}<div class="inf-ey">Building · 3 of 3</div><h1 class="inf-h2" style="margin-top:10px">Building your twin on this phone.</h1>${vf(`<img src="${TWF.vera[0]}" alt="" class="mk-scan">`,'scan fb')}<ul class="mk-ck on" id="mkB"><li>Lining up 8 angles</li><li>Placing joints for check-ins</li><li>Encrypting on this phone</li></ul>`;
 if(k==='p')return `${back('body','Body')}<div class="inf-ey">From your library</div><h1 class="inf-h2" style="margin-top:10px">Three photos. Front, side, back.</h1><p class="inf-p" style="margin-top:10px">Full body, standing, fitted clothes. AFORCE fills the angles in between and marks them as estimated.</p>
 <div class="mk-3">${['Front','Side','Back'].map((t,i)=>`<button data-ia="mk-slot-${i}" class="${(S.mkp||[])[i]?'on':''}">${(S.mkp||[])[i]?`<img src="${TWF.vera[[0,3,5][i]]}" alt="">`:'<span>+</span>'}<b>${t}</b></button>`).join('')}</div>
 <button class="inf-btn" style="margin-top:18px" data-ia="mk-build" ${(S.mkp||[]).filter(Boolean).length===3?'':'disabled'}>Build my twin</button>`;
 return `${back('body','Body')}<div class="inf-ey" style="color:#A9BEFF">Ready</div><h1 class="inf-h1" style="margin-top:12px">Your twin<br>is ready.</h1><p class="inf-p" style="margin-top:12px">8 angles. On this phone only. Check-ins now land on your own body.</p>${vf(`<img id="mkSpin" src="${TWF.vera[0]}" alt="Your twin turning">`,'fb')}
 <div class="inf-row" style="margin-top:22px"><button class="inf-btn" data-ia="mk-see">See my twin</button></div><button class="inf-lnk" style="margin-top:14px" data-ia="mk-del">Delete my twin and photos</button>`},
meds:()=>{const d=S.dose;return `${back('you','You')}
 <div class="inf-ey">Medications · private</div>
 <h1 class="inf-h1" style="margin-top:12px">Exactly as<br>prescribed.</h1>
 <p class="inf-p" style="margin-top:12px">Reminders only after you confirm. AFORCE never changes a dose, its timing or a combination.</p>
 <div class="inf-sec">Today</div>
 <div class="inf-dose done"><div class="tm"><b>7:00</b>AM</div><div class="bd"><b>Thyroid tablet</b><span>Empty stomach</span><em class="ok">Taken · you confirmed</em></div></div>
 <div class="inf-dose ${d?'done':'due'}"><div class="tm"><b>8:00</b>AM</div><div class="bd"><b>Blood pressure tablet</b><span>With breakfast · started yesterday</span>${d?'<em class="ok">Taken · you confirmed</em>':'<em class="due">Due now</em>'}</div></div>
 ${d?'':'<div class="inf-row" style="margin-top:14px"><button class="inf-btn s" data-ia="dose-take">Mark as taken</button><button class="inf-btn s g" data-ia="dose-later">Remind me later</button></div>'}
 <div class="inf-sec">Needs a look</div>
 <div class="inf-card" style="padding:4px 18px">
  <div class="inf-kv"><span>Thyroid tablet</span><b style="color:#E7B566">Running low</b></div>
  <div class="inf-kv"><span>AFORCE electrolyte stick</span><b>${tag('Unknown','unk')}</b></div>
  <div class="inf-kv"><span>Doses in London</span><b>Ask your pharmacist</b></div>
 </div>
 <p class="inf-n" style="margin-top:12px">Compatibility unknown, so the stick suggestion is withheld. Unknown stays unknown.</p>
 ${more([['Reminders on your devices','toast:Lock screen · watch · Phantom'],['TravelGate','ig:concierge'],['Caregiver','toast:Consenting adults only'],['Privacy & history','toast:Consent · export · delete']])}`},

health:()=>{const R=LABS.slice().sort((a,b)=>Math.abs(b.d)-Math.abs(a.d)+(b.flag?99:0)-(a.flag?99:0)),show=S.allLabs?R:R.slice(0,3);return `${back('you','You')}
 <div class="inf-ey">Health · connected</div>
 <h1 class="inf-h1" style="margin-top:12px">Your health,<br>connected.</h1>
 <p class="inf-p" style="margin-top:12px">Your body produces signals. Your life produces context. AFORCE brings them together, without diagnosing.</p>
 <button class="inf-btn" style="margin-top:22px" data-ia="appt">Prepare for an appointment</button>
 <div class="inf-sec">Changes from your own results <span>${tag('Synthetic')}</span></div>
 ${show.map(labRow).join('')}
 <button class="inf-link" data-ia="labs">${S.allLabs?'Show fewer':'Show all '+LABS.length+' results'}</button>
 <p class="inf-n" style="margin-top:10px">A change from your own history isn't a diagnosis. It's something to bring to your clinician.</p>
 <div class="inf-legend"><span class="d">Documented</span><span class="r">You reported</span><span class="a">AI summary</span></div>
 ${more([['Body Twin','ig:body'],['Clinical Bridge','ia:appt'],['Signal Convergence','toast:What changed together'],['Health Replay','toast:Your history, in order'],['Medications','ig:meds'],['Mind','ig:mind']])}`},

mind:()=>`${back('you','You')}
 <div class="inf-hero" style="height:360px;margin-top:-6px"><img src="${IMG('vera_portrait')}" alt="" style="object-position:center 30%"></div>
 <div class="inf-over" style="margin-top:-96px">
  <div class="inf-ey">Mind · private</div><h1 class="inf-h2" style="margin-top:10px">How are you, really?</h1>
  <div class="inf-mood" style="margin-top:16px">${['Calm','Okay','Stretched','Drained'].map(m=>`<button class="${S.mood===m?'on':''}" data-ia="mood-${m}">${m}</button>`).join('')}</div>
  ${S.mood?`<p class="inf-n" style="margin-top:12px">Saved to your private journal. ${/Drained|Stretched/.test(S.mood)?'Tonight stays light.':'Nothing else changes.'}</p>`:''}
 </div>
 <button class="inf-card inf-read" data-ia="read" aria-label="AFORCE Read. Focus, timing, and play."><span class="inf-read-m" aria-hidden="true">${NN}</span><span style="flex:1;min-width:0"><span class="inf-ey">AFORCE Read</span><span class="inf-read-t">Focus, timing, and play.</span></span>${CHEV}</button>
 <div class="inf-card mf" style="margin-top:22px">${S.light?`<div class="inf-ey" style="color:#A9BEFF">Mind follows your body</div><div class="mf-h">Today got lighter.</div><p class="inf-n">You chose it. Heavy session moved to tomorrow, two prompts held, haptics softer, wind-down 20 minutes earlier.</p><div class="inf-row" style="margin-top:14px"><button class="inf-btn s" data-ia="why-last">Why</button><button class="inf-btn s g" data-ia="light-off">Undo</button></div>`:`<div class="inf-ey" style="color:#A9BEFF">Mind follows your body</div><div class="mf-h">Short night. Hard session yesterday.</div><p class="inf-n">From your sleep log and training. Want a lighter day? Nothing changes unless you say so.</p><div class="inf-row" style="margin-top:14px"><button class="inf-btn s" data-ia="light-on">Make today lighter</button><button class="inf-btn s g" data-ia="light-no">Not today</button></div>`}</div>
 <div class="inf-sec">Your last 14 days</div>
 <div class="inf-days" aria-label="Last 14 days, from your own check-ins">${DAYS14.map((v,i)=>`<i class="${v?'on':''}" style="animation-delay:${i*40}ms"></i>`).join('')}${S.mood?`<i class="today ${/Drained|Stretched/.test(S.mood)?'on':''}"></i>`:''}</div>
 <p class="inf-p" style="margin-top:12px;font-size:14.5px">You described low energy on <b style="color:#F7F4EF;font-weight:600">8 of the last 14 days</b>, against 2 in the two weeks before. From your own check-ins, nothing inferred.</p>
 <div class="inf-card" style="margin-top:18px;display:flex;align-items:center;gap:14px"><div style="flex:1"><div style="font-size:16px;font-weight:500">Mental Recovery Mode</div><div class="inf-n">Fewer notifications, gentler days</div></div><button class="inf-tog" role="switch" aria-checked="${S.mrm}" aria-label="Mental Recovery Mode" data-ia="mrm"></button></div>
 <div class="inf-sec">Before and after</div>
 <div class="mf-pair"><button data-ia="breath"><b>Reset before</b><span>One quiet minute before a big moment</span></button><button data-ia="breath"><b>Debrief after</b><span>Say how it went. AFORCE keeps it private</span></button></div>
 <div class="inf-card" style="margin-top:14px"><div style="font-size:16px;font-weight:500">Reach out to someone you trust</div><div class="inf-n" style="margin-top:4px">${S.reach?'Drafted for you. You choose who and whether to send.':'AFORCE drafts a short text. You choose who, and you send it.'}</div><div class="inf-row" style="margin-top:12px"><a class="inf-btn s g" data-ia="reach" href="sms:?body=${encodeURIComponent('Hey, rough few days. Up for a call tonight?')}">Draft a text</a></div></div>
 <div class="inf-crisis"><b>Need to talk to someone now?</b><div class="inf-row" style="margin-top:12px"><a class="inf-btn s" href="tel:988">Call or text 988</a><a class="inf-btn s g" href="tel:911">911</a></div><p class="inf-n" style="margin-top:10px">Always free, with or without a subscription. Nobody is contacted until you call.</p></div>
 ${more([['Private journal','toast:Only you can read it'],['Mind & Body','ig:body'],['Medicines & mood','ig:meds'],['Guardian Circle','toast:People you trust']])}`,

age:()=>`${back('you','You')}
 <div class="inf-ey">Performance Age</div>
 <div class="inf-hero" style="height:330px;margin-top:6px"><img src="${IMG('atlas_full')}" alt="" style="object-position:center 22%"></div>
 <div class="inf-over" style="margin-top:-64px">
  <div class="inf-age"><div class="inf-card"><div class="inf-ey">Chronological</div><div class="inf-big">47</div></div><div class="inf-card"><div class="inf-ey">Performance</div><div class="inf-big m">39.4</div><div style="margin-top:8px">${tag('Sample','sam').replace('margin-left:6px','')}</div></div></div>
  <div class="inf-card" style="margin-top:10px;padding:6px 18px">${[['Cardiovascular',78,1],['Movement',64,1],['Recovery',55,1],['Metabolic',0,0]].map(([n,w,ok])=>`<div class="inf-dom"><span class="nm">${n}</span><div class="bar"><i data-w="${w}"></i></div>${ok?tag('Input ready','ok'):tag('Missing','unk')}</div>`).join('')}</div>
  <div class="inf-note" style="margin-top:10px">Sample data. Real estimates stay off until independent scientific, clinical and regulatory review. Insufficient data stays insufficient.</div>
 </div>`};


/* ---------- Body Twin: image-space regions, so every marker lands on the body at any screen size ---------- */
/* 360: frame 0 is the front photo; the rest are the Artlist turntable frames, every 45 degrees.
   TWA[who][i] holds the hand-placed joint positions for frame i; a region with no position there hides (it has turned away). */
const ANG=[0,45,90,135,180,225,270,315];
const TWF={atlas:[0,1,2,3,4,5,6,7].map(i=>i?`inf/tw/atlas_${i}.jpg`:IMG('atlas_full')),vera:[0,1,2,3,4,5,6,7].map(i=>i?`inf/tw/vera_${i}.jpg`:IMG('vera_full'))};
// hand-placed on each frame: kR right knee, sL left shoulder, bk lower back, th right hamstring, cf left calf. A missing key = turned away.
const TWA={atlas:{1:{kR:[300,960],sL:[490,345],th:[300,840],cf:[460,1060]},2:{kR:[300,960],sL:[505,345],th:[295,840],cf:[450,1060]},3:{kR:[340,958],bk:[295,650],th:[300,850]},
  4:{kR:[455,962],sL:[270,345],bk:[380,688],th:[452,840],cf:[305,1060]},5:{kR:[440,965],sL:[265,350],bk:[370,688],th:[440,840],cf:[320,1060]},6:{kR:[450,965],sL:[260,350],bk:[375,688],th:[450,840],cf:[335,1060]},7:{sL:[430,350],bk:[470,650],cf:[440,1060]}},
 vera:{1:{kR:[320,960],sL:[480,370],th:[320,850],cf:[440,1060]},2:{kR:[325,960],sL:[510,370],th:[325,850],cf:[455,1060]},3:{kR:[390,960],bk:[300,650],th:[305,850]},
  4:{kR:[445,960],sL:[265,370],bk:[370,688],th:[445,850],cf:[320,1060]},5:{kR:[450,960],sL:[270,370],bk:[380,688],th:[450,850],cf:[315,1060]},6:{kR:[445,960],sL:[265,370],bk:[375,688],th:[445,850],cf:[320,1060]},7:{sL:[430,380],bk:[470,660],cf:[440,1060]}}};
const TWL={atlas:['Front','Front','Front three-quarter','Right side','Back','Back three-quarter','Back three-quarter','Left side'],vera:['Front','Front','Front three-quarter','Right side','Back three-quarter','Back','Back three-quarter','Left side']};
function twFrames(w){return TWF[w].length===8?TWF[w]:null}
const TWJ={atlas:{hd:[380,205],nk:[380,300],sR:[270,352],sL:[490,352],eR:[222,540],eL:[545,540],wR:[226,742],wL:[530,742],hR:[318,725],hL:[445,725],kR:[300,962],kL:[465,962],aR:[282,1150],aL:[482,1150],bk:[380,645],th:[305,840],cf:[478,1065]},
 vera:{hd:[380,240],nk:[380,335],sR:[275,388],sL:[495,388],eR:[242,560],eL:[520,560],wR:[252,762],wL:[510,762],hR:[328,712],hL:[442,712],kR:[316,962],kL:[452,962],aR:[296,1162],aL:[470,1162],bk:[385,650],th:[322,850],cf:[458,1065]}};
function twJ(w,a){if(a)return TWA[w][a]||{};const c=Object.assign({},TWJ[w]);if(twFrames(w))delete c.bk;return c}
function twBest(k){const r=twRegions().find(x=>x.k===k),w=S.m==='vera'?'vera':'atlas';if(!r)return S.tw.ang||0;if(twJ(w,S.tw.ang||0)[r.j])return S.tw.ang||0;if(!twFrames(w))return 0;const pref=k==='back'?[4,5,6,3,7]:[0,1,2,6,3];return pref.find(a=>twJ(w,a)[r.j])??0}
function twRegions(){const k=S.knee;return[
 {k:'knee',j:'kR',n:'Right knee',st:k?k:'Sore',when:k?'today':'yesterday',tone:k==='Better'?'wht':'red',rep:1,src:'You reported',go:'knee',days:['','','','r','r',k?(k==='Better'?'w':'r'):'r',k?(k==='Better'?'w':'r'):''],note:k==='Worse'?'Getting worse. Tomorrow stays easy mobility, and AFORCE can prepare notes for a clinician.':'Tomorrow keeps easy mobility. Nothing here is a diagnosis.',rec:'Recovering · easy mobility',mov:'Knee range · 132° · sample'},
 {k:'shoulder',j:'sL',n:'Left shoulder',st:S.shoulder||'Better',when:'last week',tone:'wht',rep:1,src:'You reported',go:'shoulder',days:['r','r','w','w','w','w','w'],note:'Improving for five days. AFORCE keeps your upper-body sessions as planned.',rec:'Ready',mov:'Shoulder range · full · sample'},
 {k:'back',j:'bk',n:'Lower back',st:'Tight',when:'3 days ago',tone:'amb',rep:1,src:'You reported',go:null,days:['','','','a','a','w',''],note:'Tight after a long desk day. A 5-minute reset is in tonight’s plan; the flight adds a stretch every 90 minutes.',rec:'Stiff · stretch planned',mov:'Hip hinge · smooth · sample'},
 {k:'ham',j:'th',n:'Right hamstring',st:'Loaded',when:'from training',tone:'red',rep:0,src:'From your training log',go:null,days:['','r','r','','r','r',''],note:'Two hard sessions in three days. Recovery keeps tomorrow light. Training load, not an injury.',rec:'Loaded · 48 h to recover',mov:'Stride · even · sample'},
 {k:'calf',j:'cf',n:'Left calf',st:'Recovered',when:'from training',tone:'blu',rep:0,src:'From your training log',go:null,days:['a','a','w','w','w','w','w'],note:'Back to baseline. Nothing to change.',rec:'Recovered',mov:'Ankle range · full · sample'}]}
const REC={hd:'blu',sR:'blu',sL:'blu',bk:'amb',hR:'amb',hL:'amb',th:'red',kR:'amb',kL:'blu',cf:'blu'};
function twSVG(){const v=S.m==='vera',w=v?'vera':'atlas',T=S.tw,ai=T.ang||0,J=Object.assign({},twJ(w,ai)),R=twRegions(),P=k=>J[k]||[-999,-999],has=k=>!!J[k];const FR=twFrames(w);
 const bones=[['hd','nk'],['nk','sR'],['nk','sL'],['sR','eR'],['eR','wR'],['sL','eL'],['eL','wL'],['nk','bk'],['bk','hR'],['bk','hL'],['hR','kR'],['kR','aR'],['hL','kL'],['kL','aL']];
 let g='';
if(T.layer==='rec')g+=Object.entries(REC).filter(([k])=>has(k)).map(([k,c])=>`<circle class="tw-z ${c}" cx="${P(k)[0]}" cy="${P(k)[1]}" r="${k==='hd'?70:k==='bk'?95:80}"/>`).join('');
 if(T.layer==='mov'){const seg=bones.filter(([a,b])=>has(a)&&has(b));
  g+=seg.map(([a,b])=>`<line class="tw-bg" x1="${P(a)[0]}" y1="${P(a)[1]}" x2="${P(b)[0]}" y2="${P(b)[1]}"/>`).join('')+seg.map(([a,b],i)=>`<line class="tw-b" style="animation-delay:${i*45}ms" x1="${P(a)[0]}" y1="${P(a)[1]}" x2="${P(b)[0]}" y2="${P(b)[1]}"/>`).join('');
  const hot=S.knee!=='Better'?'kR':null;
  g+=['kR','kL','sL'].filter(has).map(k=>`<path class="tw-arc ${k===hot?'hot':''}" d="M${P(k)[0]-30} ${P(k)[1]} A30 30 0 0 1 ${P(k)[0]+30} ${P(k)[1]}"/>`).join('');
  g+=Object.keys(J).filter(k=>!['th','cf','hd'].includes(k)&&has(k)).map(k=>k===hot?`<circle class="tw-jp" cx="${P(k)[0]}" cy="${P(k)[1]}" r="16"/><circle class="tw-j hot" cx="${P(k)[0]}" cy="${P(k)[1]}" r="7.5"/>`:`<circle class="tw-j" cx="${P(k)[0]}" cy="${P(k)[1]}" r="5.5"/>`).join('');
  const RD={kR:['132°','Right knee'],kL:['138°','Left knee'],sL:['168°','Left shoulder']};
  g+=Object.entries(RD).filter(([k])=>has(k)).map(([k,[v,n]])=>{const[x,y]=P(k),wd=112+n.split(' ')[1].length*12,L=x<380,bx=L?x-28-wd:x+34;return `<g class="tw-rd ${k===hot?'hot':''}"><line x1="${L?x-12:x+12}" y1="${y}" x2="${L?bx+wd:bx}" y2="${y}"/><rect x="${bx}" y="${y-30}" width="${wd}" height="60" rx="30"/><text x="${bx+24}" y="${y+10}"><tspan class="v">${v}</tspan><tspan class="n" dx="10">${n.split(' ')[1]}</tspan></text></g>`}).join('')}
 if(T.layer!=='mov')g+=R.filter(r=>T.layer==='rec'?false:r.rep&&has(r.j)).map(r=>{const[x,y]=P(r.j),on=T.focus===r.k;return `<g class="tw-pt ${r.tone} ${on?'on':''}" data-ia="tw-f-${r.k}" style="--d:${(y-90)/1200*1.4}s"><circle class="ring" cx="${x}" cy="${y}" r="34"/><circle class="halo" cx="${x}" cy="${y}" r="20"/><circle class="dot" cx="${x}" cy="${y}" r="11"/>${on?'':`<g class="lbl"><rect x="${x+(x>380?-210:30)}" y="${y-22}" width="180" height="44" rx="22"/><text x="${x+(x>380?-120:120)}" y="${y+8}">${r.n}</text></g>`}</g>`}).join('');
 if(T.layer==='rec')g+=R.filter(r=>has(r.j)).map(r=>{const[x,y]=P(r.j);return `<g class="tw-pt ${r.tone}" data-ia="tw-f-${r.k}" style="--d:${(y-90)/1200*1.4}s"><circle class="dot" cx="${x}" cy="${y}" r="9"/></g>`}).join('');
 return `<svg viewBox="0 80 760 1210" preserveAspectRatio="xMidYMid meet" id="twSvg" role="img" aria-label="Body Twin, ${T.layer} layer"><defs><linearGradient id="twScan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E51E2A" stop-opacity="0"/><stop offset=".85" stop-color="#E51E2A" stop-opacity=".35"/><stop offset="1" stop-color="#FF5A63" stop-opacity="1"/></linearGradient><radialGradient id="twVig" cx=".5" cy=".45" r=".75"><stop offset=".6" stop-color="#090A0A" stop-opacity="0"/><stop offset="1" stop-color="#090A0A" stop-opacity=".85"/></radialGradient></defs>
  <image id="twImg" href="${FR?FR[ai]:IMG(v?'vera_full':'atlas_full')}" x="0" y="0" width="760" height="1351" preserveAspectRatio="xMidYMid slice" class="tw-img ${T.layer!=='rep'?'dim':''}"/><rect x="0" y="80" width="760" height="1210" fill="url(#twVig)"/>${g}<g id="twScanG" opacity="0"><rect x="0" y="-160" width="760" height="160" fill="url(#twScan)"/><rect x="0" y="-2" width="760" height="3" fill="#FF5A63"/></g></svg>`}
const TW={vb:[0,80,760,1210],raf:0};
function twCam(to,ms){const sv=$('#twSvg');if(!sv)return;cancelAnimationFrame(TW.raf);const from=TW.vb.slice(),t0=performance.now(),D=ms||900;
 const f=n=>{const p=Math.min(1,(n-t0)/D),e=p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;TW.vb=from.map((v,i)=>v+(to[i]-v)*e);const s=$('#twSvg');if(!s)return;s.setAttribute('preserveAspectRatio',S.tw.focus?'xMidYMid slice':'xMidYMid meet');s.setAttribute('viewBox',TW.vb.join(' '));if(p<1)TW.raf=requestAnimationFrame(f)};TW.raf=requestAnimationFrame(f)}
function twFocusBox(k){const r=twRegions().find(x=>x.k===k);if(!r)return[0,80,760,1210];const w0=S.m==='vera'?'vera':'atlas',jj=twJ(w0,S.tw.ang||0)[r.j]||TWJ[w0][r.j];const[x,y]=jj,h=520,w=h*760/1210;return[x-w/2,y-h/2,w,h]}
function twMount(scan){const sv=$('#twSvg');if(!sv)return;const T=S.tw;TW.vb=T.focus?twFocusBox(T.focus):[0,80,760,1210];sv.setAttribute('preserveAspectRatio',T.focus?'xMidYMid slice':'xMidYMid meet');sv.setAttribute('viewBox',TW.vb.join(' '));
 if(scan){const g=$('#twScanG');g.setAttribute('opacity',1);const t0=performance.now();const f=n=>{const p=Math.min(1,(n-t0)/1400);const y=80+1260*p;g.setAttribute('transform',`translate(0 ${y})`);if(p<1)requestAnimationFrame(f);else g.setAttribute('opacity',0)};requestAnimationFrame(f);
  $$('.tw-pt',sv).forEach(p=>p.classList.add('pop'));vib(8)}}
function twSpinMount(){const st=$('#infTw'),w=S.m==='vera'?'vera':'atlas',FR=twFrames(w);if(!st||!FR)return;
 st.classList.add('spin');FR.forEach(u=>{const im=new Image();im.src=u});
 let x0=null,a0=0,moved=false,last=0,vel=0,raf=0;
 const set=i=>{i=((i%8)+8)%8;if(i===S.tw.ang)return;S.tw.ang=i;if(S.tw.focus&&!twRegionVisible(S.tw.focus))S.tw.focus=null;const y=V.scrollTop;V.querySelector('#infTw').outerHTML;rerenderTw();vib(4)};
 st.addEventListener('pointerdown',e=>{if(e.target.closest('.tw-play,.tw-pt'))return;x0=e.clientX;a0=S.tw.ang||0;moved=false;last=e.clientX;vel=0;cancelAnimationFrame(raf);st.setPointerCapture(e.pointerId);twStop()});
 st.addEventListener('pointermove',e=>{if(x0==null)return;const dx=e.clientX-x0;vel=e.clientX-last;last=e.clientX;if(Math.abs(dx)>6)moved=true;if(moved)set(a0-Math.round(dx/42))});
 const up=()=>{if(x0==null)return;x0=null;if(moved&&Math.abs(vel)>6){let v=vel,acc=0;const f=()=>{acc+=v;v*=.9;if(Math.abs(acc)>42){set((S.tw.ang||0)-Math.sign(acc));acc=0}if(Math.abs(v)>1.2)raf=requestAnimationFrame(f)};raf=requestAnimationFrame(f)}};
 st.addEventListener('pointerup',up);st.addEventListener('pointercancel',up);
 st.addEventListener('dblclick',()=>set(0))}
function twRegionVisible(k){const r=twRegions().find(x=>x.k===k),w=S.m==='vera'?'vera':'atlas',a=S.tw.ang||0;return !!(r&&twJ(w,a)[r.j])}
function rerenderTw(){const st=$('#infTw');if(!st)return;const tmp=document.createElement('div');tmp.innerHTML=twSVG();st.querySelector('svg').replaceWith(tmp.firstElementChild);const sv=$('#twSvg');if(sv){sv.setAttribute('preserveAspectRatio',S.tw.focus?'xMidYMid slice':'xMidYMid meet');sv.setAttribute('viewBox',TW.vb.join(' '))}const d=$('#twDial');if(d)d.innerHTML=twDial()}
function twDial(){const a=S.tw.ang||0;const lbl=TWL[S.m==='vera'?'vera':'atlas'][a];return `<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(247,244,239,.18)" stroke-width="2"/>${ANG.map((_,i)=>{const t=(i/8)*Math.PI*2-Math.PI/2;return `<circle cx="${17+14*Math.cos(t)}" cy="${17+14*Math.sin(t)}" r="${i===a?3.2:1.6}" fill="${i===a?'#E51E2A':'rgba(247,244,239,.4)'}"/>`}).join('')}</svg><b>${lbl}</b><span>Drag to turn</span>`}
async function twSpin(turns,ms){const n=8*(turns||1),D=ms||2400;for(let k=1;k<=n;k++){await new Promise(r=>setTimeout(r,D/n));if(cur!=='body')return;S.tw.ang=k%8;rerenderTw()}}
function twCap(t){const c=$('#twCap');if(!c)return;if(!t){c.classList.remove('on');return}c.textContent=t;c.classList.remove('on');void c.offsetWidth;c.classList.add('on')}
let TWP=null;
function twPlay(){if(cur!=='body')go('body');if(TWP){twStop();return}const seq=[
 [0,()=>{S.tw={layer:'rep',focus:null,ang:0};rerender();twMount(true);twSpinMount();twCap('Scanning your twin')},1700],
 [0,()=>{if(twFrames(S.m==='vera'?'vera':'atlas')){twCap('Your twin, all the way around');twSpin(1,2600)}else twCap('Three things you told AFORCE')},2900],
 [0,()=>{S.tw.focus='knee';S.tw.ang=twBest('knee');rerender();twCam(twFocusBox('knee'));twCap('Right knee · sore yesterday')},2600],
 [0,()=>{S.tw.focus='shoulder';S.tw.ang=twBest('shoulder');rerender();twCam(twFocusBox('shoulder'));twCap('Left shoulder · better for five days')},2400],
 [0,()=>{S.tw.focus='back';S.tw.ang=twBest('back');rerender();twCam(twFocusBox('back'));twCap('Lower back · tight · stretch planned')},2400],
 [0,()=>{S.tw={layer:'rec',focus:null,ang:0};rerender();twCam([0,80,760,1210],700);twMount(false);twCap('Recovery · from your training log')},2800],
 [0,()=>{S.tw={layer:'mov',focus:null,ang:0};rerender();twMount(false);twCap('Movement · range at every joint')},2800],
 [0,()=>{S.tw={layer:'rep',focus:null,ang:0};rerender();twMount(false);twCap('Reported, recovering, moving. Never diagnosed.')},2600]];
 let t=0;TWP=[];const b=$('.tw-play');if(b)b.classList.add('on');seq.forEach(([_,f,d])=>{TWP.push(setTimeout(()=>{if(cur==='body'){f();const bb=$('.tw-play');if(bb)bb.classList.add('on')}},t));t+=d});TWP.push(setTimeout(()=>{twStop();twCap(null)},t+400))}
function twStop(){(TWP||[]).forEach(clearTimeout);TWP=null;const b=$('.tw-play');if(b)b.classList.remove('on')}

/* ---------- Record 3 squats: live camera when the phone allows it, tracked replay, saved on device ---------- */
let SQS=null;
function sqCam(){const li=$$('#sqCk li',root);li.forEach((l,i)=>later(()=>{l.classList.add('ok');vib(4)},700+i*600));
 const v=$('#sqCam'),src=$('#sqSrc');if(!v||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)return;
 navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false}).then(st=>{if(cur!=='sq'){st.getTracks().forEach(t=>t.stop());return}SQS=st;v.srcObject=st;v.classList.add('on');const d=$('#sqDemo');if(d)d.style.opacity=0;if(src)src.textContent='Live camera · nothing is saved in this demo'}).catch(()=>{})}
function sqStop(){if(SQS){SQS.getTracks().forEach(t=>t.stop());SQS=null}}
function sqRun(){mvSet(0);let r=0;const one=()=>{if(cur!=='sq'||S.sq!==1)return;const n=$('#sqN');if(n){n.textContent=r+1;n.classList.remove('pop');void n.offsetWidth;n.classList.add('pop')}vib(8);const t0=performance.now(),D=2300;
  const f=t=>{if(cur!=='sq'||S.sq!==1)return;const p=(t-t0)/D,q=p<.5?p*2:2-p*2;mvSet(Math.max(0,Math.min(1,q))*.72);if(p<1)requestAnimationFrame(f);else{r++;if(r<3)one();else later(()=>{S.sq=2;go('sq');fire('move',null,true);if(SND&&SND.final)SND.final()},350)}};requestAnimationFrame(f)};
 later(one,500)}

/* ---------- Make your own twin: camera turn or three photos, built and kept on the phone ---------- */
function mkSetup(){const li=$$('#mkCk li',root);li.forEach((l,i)=>later(()=>{l.classList.add('ok');vib(4);if(i===li.length-1){const b=$('#mkGo');if(b)b.disabled=false}},700+i*700))}
function mkCapture(){if(!S.mkh&&!mkCapture.cd){mkCapture.cd=1;let n=5;const s=$('#mkSay'),c=$('#mkCd');if(s)s.textContent='Walk back to your spot.';const T=setInterval(()=>{if(cur!=='make'){clearInterval(T);mkCapture.cd=0;return}if(c){c.textContent=n;c.classList.remove('pop');void c.offsetWidth;c.classList.add('pop')}vib(6);n--;if(n<0){clearInterval(T);if(c)c.remove();mkCapture()}},800);return}mkCapture.cd=0;const say=S.mkh?['Stand still. Helper starts in front.','Helper keeps walking. Slow and steady.','Halfway. Behind you.','Keep circling.','Almost around.','Back to the front. Done.']:['Turn slowly to your right.','Keep going. Arms relaxed.','Halfway. Your back to the phone.','Keep turning.','Almost there.','Face the phone. Done.'];let i=0;const T=setInterval(()=>{if(cur!=='make'||S.mk!==2){clearInterval(T);return}const im=$('#mkImg');if(im)im.src=TWF.vera[i%8];const d=$(`#mkRing i[data-i="${i%8}"]`);if(d)d.classList.add('on');const s=$('#mkSay');if(s)s.textContent=say[i<2?0:i<4?1:i<5?2:i<7?3:i<8?4:5];vib(5);i++;if(i>8){clearInterval(T);later(()=>{S.mk=3;go('make');mkBuild()},500)}},900)}
function mkBuild(){const li=$$('#mkB li',root);li.forEach((l,i)=>later(()=>{l.classList.add('ok');vib(4)},600+i*800));later(()=>{if(cur!=='make')return;S.mine=true;S.mk=4;go('make');let j=0;const SP=setInterval(()=>{const im=$('#mkSpin');if(!im||cur!=='make'){clearInterval(SP);return}im.src=TWF.vera[++j%8]},420);fireRaw('Body Twin created',[['Body Twin','Your twin built from 8 angles · on this phone'],['Replay','Created · delete anytime','kept'],['Health','Not used to infer anything about your health','kept']],true);if(SND&&SND.final)SND.final()},600+li.length*800+400)}

/* ---------- Why: every change explains itself — the source, the check, the undo ---------- */
const SRCOF={Calendar:'Your calendar',Sleep:'Your sleep log',Mind:'Your own check-in',Medication:'Your confirmed medication list',Health:'Your documented results',Hydration:'Your hydration plan',Recovery:'Your training log and check-ins','Body Twin':'What you reported',TravelGate:'Your trip details',Concierge:'Your request',Phantom:'Your band settings',Circle:'Your sharing settings',Replay:'Your history'};
function why(gi,ii){const e=CAS[gi];if(!e)return;const it=e.items[ii]||e.items[0],[nd,t,g]=it;const old=$('.inf-why',root);if(old)old.remove();
 const guard=g==='held'?['Held by Decision Guard','Compatibility is unknown, so nothing is suggested until a pharmacist or your clinician confirms. Unknown stays unknown.']:g==='kept'?['Checked · left unchanged','AFORCE never changes prescribed dose, timing or fluid amounts. This line confirms that.']:['Checked · reversible','A suggestion for you only. Nothing is booked, bought, sent or shared without your approval.'];
 const others=[...new Set(e.items.filter(x=>x!==it).map(x=>x[0]).filter(x=>x!==nd))].slice(0,4);
 const d=document.createElement('div');d.className='inf-why';d.setAttribute('role','dialog');d.setAttribute('aria-label','Why this changed');
 d.innerHTML=`<div class="w-bk" data-ia="why-x"></div><div class="w-sh"><i class="w-grab"></i><div class="inf-ey">Why this changed</div><h3>${nd}</h3><p class="w-t">${t}</p>
 <ol class="w-tr"><li><b>Because</b><span>${e.src} · ${e.clk||e.t.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</span></li><li><b>From</b><span>${SRCOF[nd]||'Your data'} · nothing inferred</span></li><li class="${g==='held'?'w':g==='kept'?'k':'ok'}"><b>${guard[0]}</b><span>${guard[1]}</span></li>${others.length?`<li><b>Also updated</b><span>${others.join(' · ')}</span></li>`:''}</ol>
 <div class="inf-row" style="margin-top:18px"><button class="inf-btn s" data-ia="why-x">Got it</button>${g?'':`<button class="inf-btn s g" data-ia="why-undo">Undo this</button>`}</div></div>`;
 root.appendChild(d);requestAnimationFrame(()=>d.classList.add('on'));vib(6);
 d.dataset.nd=nd;d.dataset.src=e.src}

/* ---------- Live a day as them: one member, one day, every system connected ---------- */
const PEOPLE=[
 {id:'nia',n:'Nia',a:31,r:'Flag football athlete',m:'Women’s pro flag',img:'inf/people/nia.jpg',tw:null,k:'knee',
  day:[['6:10 AM','today','Match day. Nia wakes after 7h 40m.',['Sleep',[['Sleep','7h 40m · from her band'],['Hydration','20 oz before warm-up'],['Calendar','Kickoff 11:00 AM found']]]],
   ['7:30 AM','breath','One Breath: “right knee feels tight after Thursday.”',['One Breath',[['Body Twin','Right knee · tight · she reported'],['Recovery','Dynamic knee prep added to warm-up'],['Concierge','Trainer note drafted · waits for her approval']]]],
   ['7:32 AM','body:knee','Same knee, anatomy view. Reported, never diagnosed.',null],
   ['10:40 AM','today','LOCK-IN before kickoff. Phone quiet, one cue on the band.',['LOCK-IN',[['Phantom','One pulse at 10:58 AM'],['Concierge','Notifications held until 1:00 PM'],['Hydration','Electrolyte stick · her usual, already confirmed']]]],
   ['2:15 PM','mind','After the game she checks in: stretched. The day gets lighter.',['Mind · stretched',[['Mind','Saved privately'],['Recovery','Evening session moved to tomorrow'],['Sleep','Wind-down 20 minutes earlier']]]],
   ['9:30 PM','nexus','One day. Every system connected. Nothing decided without her.',null]]},
 {id:'cole',n:'Cole',a:38,r:'Golfer',m:'Golf · PGA',img:'inf/people/cole.jpg',tw:null,k:'back',
  day:[['5:50 AM','today','Tee time 7:42. Fog on the course.',['Calendar',[['Calendar','Tee time 7:42 AM'],['Hydration','16 oz now · 8 oz at the turn'],['Sleep','6h 50m · a little short']]]],
   ['6:30 AM','breath','One Breath: “lower back stiff on the drive.”',['One Breath',[['Body Twin','Lower back · stiff · he reported'],['Recovery','5-minute rotation prep before the range'],['Concierge','Cart requested · waits for his approval']]]],
   ['6:31 AM','body:back','Turned to the back. Lower back, illustrated.',null],
   ['7:38 AM','today','LOCK-IN on the first tee. One breath, one cue.',['LOCK-IN',[['Phantom','Breath cue on the band'],['Concierge','Everything else held for four hours']]]],
   ['1:20 PM','concierge','Concierge suggests a recovery stretch. He approves.',['You approved',[['Concierge','Stretch class 6:00 PM · booked after his approval'],['Recovery','Back routine tonight'],['Replay','Approval recorded']]]],
   ['9:00 PM','nexus','Different arenas. Same standard.',null]]},
 {id:'sofia',n:'Sofía',a:26,r:'Pro soccer player',m:'Soccer · Latin market',img:'inf/people/sofia.jpg',tw:null,k:'knee',
  day:[['6:00 AM','today','Training at 8. Miami heat by noon.',['Calendar',[['Calendar','Training 8:00 AM · 91°F by noon'],['Hydration','Pre-load 20 oz plus electrolytes before the heat'],['Sleep','8h 05m · from her band']]]],
   ['7:15 AM','breath','One Breath, in Spanish: “la rodilla derecha está cargada.”',['One Breath',[['Body Twin','Right knee · heavy · she reported'],['Recovery','Shorter sprint block today'],['Concierge','Physio note drafted · waits for her approval']]]],
   ['7:16 AM','body:knee','Same knee, anatomy view. Her words, never a diagnosis.',null],
   ['11:30 AM','today','Heat check: AFORCE moves her cooldown indoors.',['Hydration',[['Hydration','16 oz now · heat index rising'],['Recovery','Cooldown moved indoors'],['Phantom','Two pulses · drink cue']]]],
   ['9:15 PM','nexus','Different arenas. Same standard. In her language.',null]]},
 {id:'mateo',n:'Mateo',a:32,r:'Pro baseball pitcher · lefty',m:'Baseball',img:'inf/people/mateo.jpg',tw:null,k:'shoulder',
  day:[['9:00 AM','today','Game day. First pitch 7:10 PM.',['Calendar',[['Calendar','First pitch 7:10 PM'],['Sleep','Nap 2:00 PM · 30 minutes'],['Hydration','Spread across the day · 100 oz']]]],
   ['10:30 AM','breath','One Breath: “left shoulder feels better. Five days of rest worked.”',['One Breath',[['Body Twin','Left shoulder · better · he reported'],['Recovery','Full throwing program cleared by his trainer’s plan'],['Concierge','Trainer note drafted · waits for his approval']]]],
   ['10:31 AM','body:shoulder','His throwing shoulder, illustrated. Better for five days.',null],
   ['6:55 PM','today','LOCK-IN in the on-deck circle. One breath, one cue.',['LOCK-IN',[['Phantom','One pulse at 6:58 PM'],['Concierge','Everything else held until after the game']]]],
   ['11:40 PM','mind','Late game. He chooses a lighter morning.',['Mind · tomorrow made lighter',[['Mind','He chose a lighter morning'],['Sleep','Alarm moved 45 minutes later'],['Recovery','Morning lift moved to afternoon']]]],
   ['11:45 PM','nexus','One input. Every system. Nothing without his say.',null]]},
 {id:'atlas',n:'Atlas',a:50,r:'Former ballplayer · trains at dawn',m:'Performance at any age',img:'inf/atlas_full.jpg',tw:'atlas',k:'knee',
  day:[['5:30 AM','today','Atlas wakes. Seven hours. Training at six.',['Sleep',[['Sleep','7h 05m · from his band'],['Hydration','16 oz before training']]]],
   ['6:45 AM','knee','Knee check-in after the session: better.',['Check-in · knee better',[['Body Twin','Right knee · better · he reported'],['Recovery','Tomorrow keeps easy mobility'],['Replay','Check-in added to his history']]]],
   ['6:46 AM','body:knee','The same knee, on his twin and in anatomy.',null],
   ['8:00 AM','meds','Blood pressure tablet. He confirms it. Nothing else changes.',['You confirmed',[['Medication','Taken · he confirmed'],['Hydration','No change · medication never changes fluid amounts','kept']]]],
   ['9:00 PM','nexus','Fifty. Still training. Every system on his side.',null]]},
 {id:'vera',n:'Vera',a:44,r:'Executive · runs before flights',m:'Travel and cruise',img:'inf/vera_full.jpg',tw:'vera',k:'shoulder',
  day:[['5:15 AM','today','London tonight. A short run first.',['Calendar',[['Calendar','London flight 9:40 PM'],['TravelGate','Leave 6:50 PM · packing list started'],['Sleep','Shift begins tonight · lights out 30 minutes earlier']]]],
   ['7:10 AM','breath','One Breath: “new prescription, and my shoulder’s better.”',['One Breath',[['Body Twin','Left shoulder · better · she reported'],['Medication','New prescription · carry-on reminder, timing unchanged','kept'],['Hydration','Electrolyte suggestion held · compatibility unknown','held']]]],
   ['7:12 AM','why','Why was the electrolyte held? AFORCE shows its work.',null],
   ['4:30 PM','mind','Long day. She chooses a lighter evening.',['Mind · today made lighter',[['Mind','She chose a lighter evening'],['Concierge','Two prompts held until landing'],['Phantom','Haptics softened']]]],
   ['9:40 PM','nexus','One input. Every system. She approved every step.',null]]}];
let DAY=null;
function pimg(p,c){return `<span class="dp ${c||''}">${p.img?`<img src="${p.img}" alt="" onerror="this.remove()">`:''}<i>${p.n[0]}</i></span>`}
function dayRow(){return `<div class="inf-sec">Live a day as</div><div class="day-row">${PEOPLE.map(p=>`<button class="day-c" data-ia="day-${p.id}">${pimg(p)}<b>${p.n}</b><span>${p.r}</span><em>${p.m}</em></button>`).join('')}</div><p class="inf-n" style="margin-top:10px">Sample members. Pick one and watch one day run through every system. Your own twin replaces them.</p>`}
function day(id){const p=PEOPLE.find(x=>x.id===id);if(!p)return;dayStop(true);if(typeof stop==='function')stop();twStop();
 const prev=S.m;if(p.tw)S.m=p.tw;S.knee=null;S.light=false;DAY={p,T:[],prev};
 const bar=document.createElement('div');bar.className='inf-day';bar.innerHTML=`${pimg(p,'sm')}<div class="d-tx"><div class="d-top"><b>${p.n}</b><span id="dClock">${p.day[0][0]}</span></div><p id="dCap"></p><div class="d-pr"><i id="dPr"></i></div></div><button class="d-x" data-ia="day-x" aria-label="Stop">✕</button>`;root.appendChild(bar);requestAnimationFrame(()=>bar.classList.add('on'));SND&&SND.wake&&SND.wake();
 let t=600;const N=p.day.length;p.day.forEach(([clk,scr,cap,ev],i)=>{DAY.T.push(setTimeout(()=>{if(!DAY)return;
   DAY.clk=clk;const c=$('#dClock',root),cp=$('#dCap',root),pr=$('#dPr',root);if(c){c.textContent=clk;c.classList.remove('tick');void c.offsetWidth;c.classList.add('tick')}if(cp)cp.textContent=cap;if(pr)pr.style.width=((i+1)/N*100)+'%';
   if(scr.startsWith('body:')){const r=scr.slice(5);S.tw={layer:'rep',focus:r,ang:0,anat:!p.tw};S.tw.ang=twBest(r);go('body');later(()=>{const st=$('#infTw');if(st)st.scrollIntoView({block:'start',behavior:'smooth'})},80);if(p.tw)later(()=>twCam(twFocusBox(r)),120)}
   else if(scr==='why'){if(CAS.length){const e=CAS[CAS.length-1],ii=e.items.findIndex(x=>x[2]==='held');why(CAS.length-1,ii<0?0:ii);DAY.T.push(setTimeout(()=>{const w=$('.inf-why',root);if(w){w.classList.remove('on');setTimeout(()=>w.remove(),300)}},3400))}}
   else if(scr==='breath'){go('today')}
   else if(scr==='knee'){go('knee');S.knee='Better'}
   else if(scr==='mind'){go('mind');S.light=true;later(rerender,200)}
   else go(scr);
   if(ev){fireRaw(p.n+' · '+ev[0],ev[1],true);CAS[CAS.length-1].clk=clk}
   if(i===N-1)DAY.T.push(setTimeout(()=>{dayStop();toast(p.n+'’s day · '+CAS.slice(-6).reduce((a,e)=>a+e.items.length,0)+' updates · every one explained')},4200));
  },t));t+=scr==='why'?4200:scr.startsWith('body:')?3600:3300})}
function dayStop(quiet){if(!DAY)return;DAY.T.forEach(clearTimeout);if(DAY.prev)S.m=DAY.prev;DAY=null;const b=$('.inf-day',root);if(b){b.classList.remove('on');setTimeout(()=>b.remove(),300)}}

/* ---------- Anatomy: the same area and side, illustrated. Generic, educational, never this person's insides ---------- */
const AN={
 knee:{side:'Right knee · front view',svg:`<defs><radialGradient id="anG" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#E51E2A" stop-opacity=".75"/><stop offset=".55" stop-color="#E51E2A" stop-opacity=".22"/><stop offset="1" stop-color="#E51E2A" stop-opacity="0"/></radialGradient><linearGradient id="anB" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a4641"/><stop offset=".5" stop-color="#d9d3c8"/><stop offset="1" stop-color="#5a554e"/></linearGradient></defs>
  <ellipse class="an-hot" cx="200" cy="292" rx="150" ry="110" fill="url(#anG)"/>
  <path class="an-bone" d="M160 0 L240 0 L246 170 C300 196 318 236 306 272 C298 296 270 300 246 290 L226 280 L174 280 L154 290 C130 300 102 296 94 272 C82 236 100 196 154 170 Z"/>
  <path class="an-bone" d="M92 318 C96 304 128 300 160 306 L240 306 C272 300 304 304 308 318 C312 340 288 356 262 362 L250 600 L150 600 L138 362 C112 356 88 340 92 318 Z"/>
  <path class="an-bone dim" d="M88 360 C76 362 70 378 76 392 L86 600 L108 600 L104 392 C108 376 100 360 88 360 Z"/>
  <path class="an-men" d="M100 300 C130 290 170 292 194 298 M206 298 C230 292 270 290 300 300"/>
  <ellipse class="an-pat" cx="200" cy="232" rx="40" ry="50"/>
  <path class="an-ten" d="M178 0 L178 186 M222 0 L222 186 M186 282 L180 380 M214 282 L220 380"/>
  <path class="an-lig" d="M92 250 L86 360 M308 250 L314 372"/>
  <g class="an-lbl"><path d="M150 232 H40"/><text x="36" y="236" text-anchor="end">Kneecap</text><path d="M304 300 H352"/><text x="356" y="304">Meniscus</text><path d="M86 330 H40"/><text x="36" y="334" text-anchor="end">Outer ligament</text><path d="M314 340 H352"/><text x="356" y="344">Inner ligament</text><path d="M200 430 H290"/><text x="296" y="434">Shinbone</text><path d="M200 90 H290"/><text x="296" y="94">Thighbone</text></g>`},
 shoulder:{side:'Left shoulder · front view',svg:`<defs><radialGradient id="anG" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#E51E2A" stop-opacity=".6"/><stop offset=".6" stop-color="#E51E2A" stop-opacity=".18"/><stop offset="1" stop-color="#E51E2A" stop-opacity="0"/></radialGradient></defs>
  <ellipse class="an-hot wht" cx="250" cy="200" rx="140" ry="120" fill="url(#anG)"/>
  <path class="an-bone" d="M0 120 C80 104 170 108 236 124 C252 128 262 138 256 148 C250 156 230 152 210 146 C150 132 80 134 0 150 Z"/>
  <path class="an-bone dim" d="M120 150 C170 150 210 158 222 176 L232 230 C226 300 190 380 150 420 C130 360 116 260 120 150 Z"/>
  <circle class="an-bone" cx="258" cy="200" r="52"/>
  <path class="an-bone" d="M236 236 C250 246 270 248 288 240 L300 600 L236 600 Z"/>
  <path class="an-ten" d="M228 150 C300 120 350 170 346 250 C342 330 312 390 300 430"/>
  <g class="an-lbl"><path d="M120 128 H40"/><text x="36" y="132" text-anchor="end">Collarbone</text><path d="M310 196 H352"/><text x="356" y="200">Ball of the joint</text><path d="M160 300 H40"/><text x="36" y="304" text-anchor="end">Shoulder blade</text><path d="M344 300 H352"/><text x="356" y="304">Deltoid</text><path d="M268 480 H300"/><text x="306" y="484">Upper arm</text></g>`},
 back:{side:'Lower back · from behind',svg:`<defs><radialGradient id="anG" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#E7B566" stop-opacity=".6"/><stop offset=".6" stop-color="#E7B566" stop-opacity=".18"/><stop offset="1" stop-color="#E7B566" stop-opacity="0"/></radialGradient></defs>
  <ellipse class="an-hot amb" cx="200" cy="380" rx="170" ry="110" fill="url(#anG)"/>
  ${[0,1,2,3,4].map(i=>{const y=60+i*84;return `<path class="an-bone" d="M150 ${y} C150 ${y-8} 250 ${y-8} 250 ${y} L254 ${y+54} C254 ${y+62} 146 ${y+62} 146 ${y+54} Z"/><path class="an-bone dim" d="M146 ${y+20} L86 ${y+26} L86 ${y+38} L146 ${y+40} Z M254 ${y+20} L314 ${y+26} L314 ${y+38} L254 ${y+40} Z"/><rect class="an-disc" x="152" y="${y+60}" width="96" height="16" rx="8"/><text class="an-v" x="200" y="${y+34}" text-anchor="middle">L${i+1}</text>`}).join('')}
  <path class="an-bone" d="M140 486 C200 470 260 470 270 486 L240 600 L160 600 Z"/>
  <g class="an-lbl"><path d="M254 400 H340"/><text x="344" y="404">Where you</text><text x="344" y="422">reported tightness</text><path d="M200 560 H300"/><text x="306" y="564">Sacrum</text><path d="M150 210 H40"/><text x="36" y="214" text-anchor="end">Vertebra</text><path d="M152 290 H40"/><text x="36" y="294" text-anchor="end">Disc</text></g>`}};
function anatSVG(k){const a=AN[k];return `<svg class="an" viewBox="-90 -20 580 640" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${a.side}, illustrative anatomy">${a.svg}</svg>`}

/* ---------- shared: lab rows, 14 days, the quiet "more" row ---------- */
const LABS=[{n:'Vitamin D',u:'ng/mL',a:31,b:22,lo:30,hi:100,flag:'Low'},{n:'Urine albumin/creatinine',u:'mg/g',a:8.5,b:14,lo:0,hi:30},{n:'Ferritin',u:'ng/mL',a:74.5,b:48,lo:30,hi:400},{n:'Vitamin B12',u:'pg/mL',a:390,b:310,lo:200,hi:900},{n:'TSH',u:'mIU/L',a:1.75,b:2.1,lo:.4,hi:4},{n:'Creatinine',u:'mg/dL',a:.96,b:1.12,lo:.7,hi:1.3},{n:'eGFR',u:'mL/min',a:101.5,b:86,lo:60,hi:130}].map(x=>Object.assign(x,{d:Math.round((x.b-x.a)/x.a*100)}));
function labRow(x){const span=x.hi-x.lo,min=x.lo-span*.25,max=x.hi+span*.25,P=v=>Math.max(2,Math.min(98,(v-min)/(max-min)*100));const l1=P(x.lo),l2=P(x.hi),pa=P(x.a),pb=P(x.b);
 return `<div class="inf-lab"><div class="hd"><b>${x.n}</b><span class="${x.flag?'fl':''}">${x.d>0?'+':''}${x.d}%${x.flag?' · lab flag: '+x.flag:''}</span></div>
 <div class="bar"><i class="rng" style="left:${l1}%;width:${l2-l1}%"></i><i class="ln" style="left:${Math.min(pa,pb)}%;width:${Math.abs(pb-pa)}%"></i><i class="pa" style="left:${pa}%"></i><i class="pb ${x.flag?'fl':''}" style="left:${pb}%"></i></div>
 <div class="ft"><span>${x.a} → <b>${x.b}</b> ${x.u} · range ${x.lo===0?'<'+x.hi:x.hi===130?'>'+x.lo:x.lo+'–'+x.hi}</span><span class="doc">Documented</span></div></div>`}
const DAYS14=[0,1,1,1,0,1,1,0,1,1,0,0,1,0];
function more(items){return `<div class="inf-sec">More</div><div class="inf-more">${items.map(([t,a])=>{const[k,v]=a.split(/:(.*)/);return `<button ${k==='ig'?`data-ig="${v}"`:k==='ia'?`data-ia="${v}"`:`data-ia="note" data-note="${v}"`}>${t}</button>`}).join('')}</div>`}
function region(key,name,q,img,x,y,pos){const v=S[key];return `${back('body','Body Twin')}
 <div class="inf-ey r">One Breath check-in</div>
 <h1 class="inf-h2" style="margin-top:10px">${q}</h1>
 <div class="inf-hero" style="margin-top:14px;height:420px"><img src="${IMG(img)}" alt="${name}" style="object-position:${pos}"><span class="inf-ring" style="left:${x};top:${y}"></span></div>
 <div class="inf-over" style="margin-top:-64px">
  <div class="inf-chips">${['Better','Same','Worse'].map(c=>`<button class="inf-chip ${v===c?'on':''}" data-ia="${key}-${c}">${c}</button>`).join('')}</div>
  ${v?`<div class="inf-card" style="margin-top:14px;padding:8px 18px 14px"><div class="inf-kv"><span>Yesterday</span><b>Sore ${tag('Reported','rep')}</b></div><div class="inf-kv"><span>Today</span><b>${v} ${tag('Reported','rep')}</b></div>
   <p class="inf-n" style="margin-top:10px">${v==='Worse'?'Tomorrow keeps to easy mobility. If it keeps getting worse, a clinician visit is worth it, and AFORCE can prepare your notes.':'Tomorrow keeps easy mobility. Nothing else changes.'}</p></div>
   <div class="inf-row" style="margin-top:14px"><button class="inf-btn s" data-ia="see-anat-${key}">See it in your twin</button><button class="inf-btn s g" data-ig="movement">Compare movement</button></div>`:'<p class="inf-n" style="margin-top:12px;text-align:center">Your answer is a reported observation. It never becomes a diagnosis.</p>'}
 </div>`}

/* ---------- NEXUS ---------- */
const NODES=['TravelGate','Medication','Hydration','Recovery','Sleep','Body Twin','Calendar','Phantom','Replay','Mind','Health','Concierge','Circle'];
function nexusSVG(){const cx=190,cy=180,R=140;let l='',n='';NODES.forEach((t,i)=>{const a=-Math.PI/2+i*2*Math.PI/NODES.length,c=Math.cos(a),x=cx+R*c,y=cy+R*Math.sin(a)*.92;
 l+=`<line class="l" id="infL${i}" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
 const lx=x+(c>.3?14:c<-.3?-14:0),anc=c>.3?'start':c<-.3?'end':'middle',ly=y+(Math.abs(c)<=.3?(Math.sin(a)>0?24:-14):4);
 n+=`<g class="nd" id="infN${i}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"/><text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anc}">${t}</text></g>`});
 return `<svg viewBox="-34 0 448 360" role="img" aria-label="NEXUS connects thirteen systems">${l}<circle cx="${cx}" cy="${cy}" r="62" fill="none" stroke="rgba(229,30,42,.3)"/><circle cx="${cx}" cy="${cy}" r="46" fill="none" stroke="rgba(229,30,42,.55)"/><circle cx="${cx}" cy="${cy}" r="32" fill="#E51E2A" style="filter:drop-shadow(0 0 14px rgba(229,30,42,.7))"/><g style="font:300 22px Inter,sans-serif;fill:#F7F4EF"><text x="${cx-9}" y="${cy+8}" text-anchor="middle">N</text><rect x="${cx-2.5}" y="${cy}" width="5" height="1.4"/><text x="${-(cx+9)}" y="${cy+8}" text-anchor="middle" transform="scale(-1,1)">N</text></g>${n}</svg>`}
/* ---------- Universal Cascade: every action you take updates every system it touches ---------- */
const NI=n=>NODES.indexOf(n);
// [node, what changed, guard] · guard: 'held' = Decision Guard withheld it, 'kept' = deliberately left unchanged
const EV={
 breath:()=>['One Breath',[['Calendar','London flight tomorrow 9:40 AM found'],['TravelGate','Leave 7:05 AM · packing list started'],['Sleep','Lights out 10:15 PM after a short night'],['Body Twin','Right knee · reported sore'],['Medication','New prescription · carry-on reminder, timing unchanged','kept'],['Hydration','Electrolyte stick suggestion withheld · compatibility unknown','held'],['Recovery','Easy knee mobility tonight, 7:30 PM'],['Concierge','London plan organized · 1 action needs your approval'],['Phantom','Return cue set for landing'],['Replay','Timeline updated · every source linked']]],
 seat:()=>['You approved',[['Concierge','Aisle seat requested from the airline (simulated)'],['TravelGate','Seat preference saved for this trip'],['Recovery','In-flight stretch every 90 minutes'],['Replay','Your approval recorded']]],
 knee:v=>['Check-in · knee '+v.toLowerCase(),[['Body Twin','Right knee · '+v.toLowerCase()+' · reported'],['Recovery',v==='Worse'?'Tomorrow stays easy mobility':'Tomorrow keeps easy mobility'],...(v==='Worse'?[['Health','Notes prepared for a clinician · no diagnosis','kept']]:[]),['Replay','Check-in added to your history']]],
 shoulder:v=>['Check-in · shoulder '+v.toLowerCase(),[['Body Twin','Left shoulder · '+v.toLowerCase()+' · reported'],['Replay','Check-in added to your history']]],
 move:()=>['Movement replay',[['Body Twin','Squat depth deeper than last week · sample motion'],['Recovery','No change needed today'],['Replay','Replay saved']]],
 dose:()=>['You confirmed',[['Medication','Blood pressure tablet · taken · you confirmed'],['Phantom','8:00 AM reminder cleared'],['Hydration','No change · medication never changes hydration amounts','kept'],['Replay','Dose recorded']]],
 mood:m=>['Mind · '+m.toLowerCase(),[['Mind','Saved to your private journal'],...(/Drained|Stretched/.test(m)?[['Concierge','Tonight kept light · fewer prompts'],['Sleep','Wind-down starts 20 minutes earlier']]:[]),['Concierge','Mind data never used for products or ads','kept']]],
 mrm:on=>['Mental Recovery Mode '+(on?'on':'off'),[['Mind',on?'Gentler days on':'Back to normal'],['Phantom',on?'Haptics softened':'Haptics restored'],['Concierge',on?'Notifications reduced':'Notifications restored']]],
 lighter:on=>[on?'Mind · today made lighter':'Mind · back to your normal day',on?[['Mind','You chose a lighter day · from your sleep and session'],['Recovery','Heavy session moved to tomorrow'],['Concierge','Two non-urgent prompts held until tomorrow'],['Phantom','Haptics softened'],['Sleep','Wind-down 20 minutes earlier'],['Replay','Your choice recorded · undo any time']]:[['Mind','Normal day restored'],['Recovery','Session back on today'],['Phantom','Haptics restored']]],
 reach:()=>['You reached out',[['Mind','Message drafted · you sent it yourself'],['Circle','Nothing shared beyond that one message','kept'],['Replay','Private · not used for anything else','kept']]],
 appt:()=>['Appointment prep',[['Health','Summary from your documented results · no diagnosis'],['Medication','Medication list added'],['Body Twin','Reported areas added'],['Replay','You decide who sees it','kept']]]};
const CAS=[];let casSeen=0;
function fire(k,arg,quiet){const[src,items]=EV[k](arg);fireRaw(src,items,quiet)}
function fireRaw(src,items,quiet,host){CAS.push({src,items,t:new Date()});pipe();
 const held=items.filter(x=>x[2]==='held').length,n=new Set(items.map(x=>x[0])).size;
 const msg=`${n} systems updated${held?' · '+held+' held':''}`;if(host&&!(root&&root.classList.contains('on'))){pill(src,msg);return}
 if(!quiet)later(()=>toast('Cascade · '+msg),1500);
 const b=$('.inf-tab[data-ig="concierge"]',root);if(b)b.classList.add('cas')}
function cascade(){const log=$('#infLog');if(!log)return;log.innerHTML='';pipe();
 if(!CAS.length)fire('breath',null,true);
 const fresh=CAS.slice(casSeen),old=CAS.slice(0,casSeen);casSeen=CAS.length;
 // what already happened: shown lit, instantly
 old.forEach(e=>{e.items.forEach(([nd])=>{const i=NI(nd);$('#infN'+i).classList.add('on');$('#infL'+i).classList.add('on')})});
 [...old,...fresh].reverse().forEach((e,gi)=>{log.insertAdjacentHTML('beforeend',`<div class="g" id="infG${CAS.indexOf(e)}"><b>${e.src}</b><small>${e.clk||e.t.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</small></div>`)});
 let k=0;fresh.forEach(e=>{const gi=CAS.indexOf(e),hd=$('#infG'+gi);let after=hd;e.items.forEach(([nd,t,g])=>{later(()=>{const i=NI(nd),n=$('#infN'+i),l=$('#infL'+i);if(!n)return;n.classList.remove('pulse');void n.offsetWidth;n.classList.add('on','pulse');if(g==='held')n.classList.add('w');l.classList.add('on');vib(6);
   const row=document.createElement('div');row.setAttribute('data-ia','why-'+gi+'-'+e.items.findIndex(x=>x[1]===t));row.innerHTML=`<em class="${g==='held'?'w':g==='kept'?'k':''}"></em><span><b>${nd}</b> · ${t}${g==='held'?' <i class="gd">Decision Guard · held</i>':g==='kept'?' <i class="gk">Guard · unchanged</i>':''}</span>`;after.after(row);after=row},500+k*420);k++})});
 old.forEach(e=>{const hd=$('#infG'+CAS.indexOf(e));let after=hd;e.items.forEach(([nd,t,g],ii)=>{const row=document.createElement('div');row.className='old';row.setAttribute('data-ia','why-'+CAS.indexOf(e)+'-'+ii);row.innerHTML=`<em class="${g==='held'?'w':g==='kept'?'k':''}"></em><span><b>${nd}</b> · ${t}</span>`;after.after(row);after=row})});
 const tot=CAS.reduce((a,e)=>a+e.items.length,0),held=CAS.reduce((a,e)=>a+e.items.filter(x=>x[2]==='held').length,0);
 const sm=$('#infCasSum');if(sm)sm.textContent=`${CAS.length} input${CAS.length>1?'s':''} · ${tot} updates · ${held} held for safety`;
 const b=$('.inf-tab[data-ig="concierge"]',root);if(b)b.classList.remove('cas')}

/* ---------- One Breath ---------- */
const UTTER='I slept badly, my right knee is sore, I started a new prescription yesterday, and I fly to London tomorrow.';
function breath(){closeOB();const o=document.createElement('div');o.className='inf-ob';o.id='infOB';
 o.innerHTML=`<button class="inf-back" data-ia="close-ob" style="position:absolute;top:50px;left:22px">Close</button><div class="inf-ey" style="color:#E3A5A9;margin-bottom:26px">One Breath</div><div class="inf-borb">${NN}</div><div class="inf-wave">${'<i></i>'.repeat(17)}</div><div class="inf-said" id="infSaid"><span class="inf-cur"></span></div><div id="infHeard" style="width:100%"></div>`;
 root.appendChild(o);vib([20,60,30]);$$('.inf-wave i',o).forEach((e,i)=>e.style.animationDelay=(i*.065)+'s');markStep('breath');
 let k=0;const said=$('#infSaid');const type=()=>{if(!said.isConnected)return;k+=1;said.innerHTML=UTTER.slice(0,k)+'<span class="inf-cur"></span>';if(k<UTTER.length)later(type,24);else later(heard,650)};later(type,900);
 function heard(){$('.inf-wave',o).style.opacity=.15;pipe();$('.inf-borb',o).classList.add('sm');said.style.fontSize='15px';said.style.minHeight='0';said.style.color='#AEAAA3';
  $('#infHeard').innerHTML=`<div class="inf-card inf-in" style="margin-top:18px;background:rgba(18,19,19,.86)"><div class="inf-ey">What I heard</div>
  <div class="inf-kv" style="margin-top:4px"><span>Sleep</span><b>Short night ${tag('Reported','rep')}</b></div><div class="inf-kv"><span>Right knee</span><b>Sore ${tag('Reported','rep')}</b></div><div class="inf-kv"><span>New prescription</span><b>Since yesterday ${tag('Reported','rep')}</b></div><div class="inf-kv"><span>London</span><b>Tomorrow 9:40 AM ${tag('Calendar','cal')}</b></div>
  <div class="inf-row" style="margin-top:14px"><button class="inf-btn s" data-ia="heard-ok">That's right</button><button class="inf-btn s g" data-ia="heard-edit">Edit</button></div></div>`;vib(12)}}
function closeOB(){const o=$('#infOB');if(o)o.remove()}

/* ---------- router ---------- */
const INF_CORE=['mind','meds','health'];
const infFeat=s=>/^(body|knee|shoulder|movement|sq|make)$/.test(s)?'bodytwin':/^(concierge|breath)$/.test(s)?'concierge':s==='nexus'?'nexus':'infinity';
const infOk=s=>INF_CORE.includes(s)||!window.AFTier||AFTier.has('infinity');
const infLite=()=>!!(window.AFTier&&!AFTier.has('infinity'));
function go(s){if(!infOk(s)){const wasCore=root&&root.classList.contains('on')&&INF_CORE.includes(cur);if(!wasCore)close();AFTier.invite(infFeat(s),{line:s==='body'?'Body Twin maps what you have told AFORCE onto a 3D twin of you: recovery, movement and the joints a Moment will load.':undefined,onDone:m=>{open(s);if(m)AFTier.toast(m)}});return}
 if(root)root.classList.toggle('lite',infLite());
 if(s!=='sq'&&typeof sqStop==='function')sqStop();if(s==='breath'){breath();return}closeOB();if(!SCR[s])s='today';cur=s;V.innerHTML=`<div class="inf-in">${SCR[s]()}</div>`;V.scrollTop=0;
 $$('.inf-tab[data-ig]',root).forEach(t=>t.dataset.ig===TABOF[s]?t.setAttribute('aria-current','page'):t.removeAttribute('aria-current'));
 if(s==='nexus')cascade();if(s==='movement')mvMount();if(s==='body'){twMount(true);twSpinMount()}else twStop();if(s==='today')coreMount();else cancelAnimationFrame(CORE.raf);if(s==='body')later(()=>{if(TOUR&&cur==='body')twPlay()},300);if(s==='age')later(()=>$$('.inf-dom .bar i',root).forEach(i=>i.style.width=i.dataset.w+'%'),220);markStep(s)}
function rerender(){const st=V.scrollTop;V.innerHTML=`<div>${SCR[cur]()}</div>`;V.scrollTop=st;if(cur==='body'){const sv=$('#twSvg');if(sv){sv.setAttribute('preserveAspectRatio',S.tw.focus?'xMidYMid slice':'xMidYMid meet');sv.setAttribute('viewBox',TW.vb.join(' '))}}if(cur==='today')coreMount();if(cur==='movement')mvMount();$$('.inf-dc',V).forEach(p=>{p.style.animation='none';p.style.strokeDashoffset='0'})}
function onClick(e){G.gest=true;const g=e.target.closest('[data-ig]');if(g&&infLite()&&g.classList.contains('inf-back')&&!INF_CORE.includes(g.dataset.ig)){close();return}if(g){vib(6);if(TOUR&&e.isTrusted)stop();go(g.dataset.ig);return}
 const a=e.target.closest('[data-ia]');if(!a)return;const k=a.dataset.ia;vib(8);if(TOUR&&e.isTrusted)stop();
 if(k==='exit'){close();return}
 if(k==='read'){if(window.afOpenPart)afOpenPart('hydro/lab/index.html#embed&read');return}
 if(k==='breath'){if(a.classList.contains('inf-core'))corePress(breath);else breath();return}
 if(k==='close-ob'){closeOB();markStep(cur);return}
 if(k==='heard-ok'){S.heard=true;fire('breath',null,true);closeOB();toast('Concierge is organizing London');go('concierge');return}
 if(k==='heard-edit'){toast('Tap any line to correct it');return}
 if(k==='seat-yes'){S.seat=true;rerender();toast('Approved · aisle seat requested');fire('seat');return}
 if(k==='seat-no'){S.seat=false;rerender();return}
 if(k==='m-atlas'||k==='m-vera'){S.m=k.slice(2);rerender();twCam(S.tw.focus?twFocusBox(S.tw.focus):[0,80,760,1210],500);twMount(true);return}
 if(/^(knee|shoulder)-/.test(k)){const[r,v]=k.split('-');S[r]=v;rerender();toast(`${r==='knee'?'Right knee':'Left shoulder'} · ${v} · saved`);fire(r,v);return}
 if(k.startsWith('mood-')){S.mood=k.slice(5);rerender();fire('mood',S.mood);return}
 if(k==='mrm'){S.mrm=!S.mrm;rerender();toast(S.mrm?'Mental Recovery Mode on':'Mental Recovery Mode off');fire('mrm',S.mrm);return}
 if(k==='play-mv'){playMv();return}
 if(k==='dose-take'){S.dose=true;rerender();vib([12,40,12]);toast('Blood pressure tablet · taken · you confirmed');fire('dose');return}
 if(k==='dose-later'){toast('Reminder in 30 minutes · on your lock screen');return}
 if(k==='labs'){S.allLabs=!S.allLabs;rerender();return}
 if(k==='appt'){toast('Appointment summary ready · you decide who sees it');fire('appt');return}
 if(k==='note'){toast(a.dataset.note);return}
 if(k==='engine'){engineOpen();return}
 if(k==='tw-play'){twPlay();return}
 if(/^tw-(rep|rec|mov)$/.test(k)){if(e.isTrusted)twStop();S.tw={layer:k.slice(3),focus:null,ang:S.tw.ang||0,anat:false};rerender();twCam([0,80,760,1210],500);twMount(true);return}
 if(k.startsWith('tw-f-')){if(e.isTrusted)twStop();const r=k.slice(5);S.tw.ang=twBest(r);S.tw.focus=r;S.tw.layer='rep';rerender();twCam(twFocusBox(r));vib(8);return}
 if(k==='tw-anat'||k==='tw-photo'){S.tw.anat=k==='tw-anat';rerender();if(!S.tw.anat){const sv=$('#twSvg');if(sv){sv.setAttribute('preserveAspectRatio','xMidYMid slice');TW.vb=twFocusBox(S.tw.focus);sv.setAttribute('viewBox',TW.vb.join(' '))}twSpinMount()}vib(6);return}
 if(k==='tw-all'){S.tw.focus=null;S.tw.anat=false;rerender();twCam([0,80,760,1210],700);return}
 if(k==='sq-open'){S.sq=0;go('sq');sqCam();return}
 if(k==='sq-go'){sqStop();S.sq=1;go('sq');sqRun();return}
 if(k==='mk-open'){S.mk=0;go('make');return}
 if(k==='mk-solo'||k==='mk-help'){S.mkh=k==='mk-help';go('make');mkSetup();return}
 if(k==='mk-cam'){S.mk=1;go('make');mkSetup();return}
 if(k==='mk-pics'){S.mk='p';S.mkp=[];go('make');return}
 if(k.startsWith('mk-slot-')){S.mkp[+k.slice(8)]=1;rerender();vib(6);return}
 if(k==='mk-go'){S.mk=2;go('make');mkCapture();return}
 if(k==='mk-build'){S.mk=3;go('make');mkBuild();return}
 if(k==='mk-see'){S.tw={layer:'rep',focus:null,ang:0};go('body');later(()=>twSpin&&twSpin(1,2600),500);return}
 if(k==='mk-del'){S.mine=false;S.mk=0;toast('Your twin and photos are deleted from this phone');go('body');return}
 if(k.startsWith('bm-')||k.startsWith('bc-')){if(k[1]==='m')S.band.m=k.slice(3);else S.band.c=k.slice(3);rerender();vib(6);return}
 if(k==='light-on'||k==='light-off'){S.light=k==='light-on';fire('lighter',S.light);rerender();vib(10);return}
 if(k==='light-no'){toast('Nothing changed. Your day stays as planned.');return}
 if(k==='reach'){S.reach=true;fire('reach',null,true);later(rerender,400);return}
 if(k==='why-last'){why(CAS.length-1,0);return}
 if(k==='why-x'||k==='why-undo'){const w=$('.inf-why',root);if(k==='why-undo'&&w){const src=w.dataset.src||'';if(/lighter/.test(src)){S.light=false}if(/knee/i.test(src)){S.knee=null}toast('Undone · '+(w.dataset.nd||'change')+' is back to how it was');fireRaw('You undid a change',[[w.dataset.nd||'Replay','Restored to before · your choice'],['Replay','Undo recorded','kept']],true);if(cur!=='nexus')later(rerender,300)}if(w){w.classList.remove('on');setTimeout(()=>w.remove(),300)}return}
 if(k.startsWith('why-')){const[,g,i]=k.split('-');why(+g,+i);return}
 if(k.startsWith('day-')){day(k.slice(4));return}
 if(k==='day-x'){dayStop();return}
 if(k.startsWith('see-anat-')){const r=k.slice(9);S.tw={layer:'rep',focus:r,ang:0,anat:true};S.tw.ang=twBest(r);go('body');return}
 if(k==='tw-checkin'){const r=twRegions().find(x=>x.k===S.tw.focus);toast((r?r.n:'Check-in')+' · saved');fireRaw('Check-in · '+(r?r.n.toLowerCase():''),[['Body Twin',(r?r.n:'Area')+' · reported'],['Recovery','Plan checked'],['Replay','Check-in added to your history']]);return}}
/* ---------- movement replay: two skeletons, one rep, matched to the photo at the bottom ---------- */
const AK={x:262,y:1078},LS=306,LT=291,LU=326,LH=125,LA=442;
const POSE={st:{a1:10,a2:35,a3:12,a4:40},wk:{a1:18,a2:60,a3:21,a4:14},td:{a1:26,a2:86,a3:27,a4:5}};
const rad=d=>d*Math.PI/180;
function joints(q){const K={x:AK.x+LS*Math.sin(rad(q.a1)),y:AK.y-LS*Math.cos(rad(q.a1))},H={x:K.x-LT*Math.sin(rad(q.a2)),y:K.y-LT*Math.cos(rad(q.a2))},
 Sh={x:H.x+LU*Math.sin(rad(q.a3)),y:H.y-LU*Math.cos(rad(q.a3))},Hd={x:Sh.x+LH*Math.sin(rad(q.a3+2)),y:Sh.y-LH*Math.cos(rad(q.a3+2))},W={x:Sh.x+LA*Math.cos(rad(q.a4)),y:Sh.y+LA*Math.sin(rad(q.a4))},T={x:AK.x+92,y:AK.y+64};return{A:AK,K,H,Sh,Hd,W,T}}
function kneeAng(q){const j=joints(q),u={x:j.A.x-j.K.x,y:j.A.y-j.K.y},v={x:j.H.x-j.K.x,y:j.H.y-j.K.y};return Math.acos((u.x*v.x+u.y*v.y)/(Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y)))*180/Math.PI}
const mix=(a,b,k)=>({a1:a.a1+(b.a1-a.a1)*k,a2:a.a2+(b.a2-a.a2)*k,a3:a.a3+(b.a3-a.a3)*k,a4:a.a4+(b.a4-a.a4)*k});
const ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
function skel(id,cls){return `<g class="inf-sk ${cls}" id="${id}"><polyline class="b"/><line class="arm"/><circle class="hd" r="34"/>${'<circle class="j" r="9"/>'.repeat(5)}</g>`}
function mvSVG(){return `<svg viewBox="0 60 760 1170" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Squat replay: last week and today"><image id="infMvImg" href="${IMG('atlas_squat')}" x="0" y="0" width="760" height="1351"/><rect x="0" y="60" width="760" height="1170" fill="url(#infFade)"/><defs><linearGradient id="infFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#090A0A" stop-opacity="0"/><stop offset=".82" stop-color="#090A0A" stop-opacity="0"/><stop offset="1" stop-color="#090A0A" stop-opacity=".95"/></linearGradient><filter id="infGlow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><line x1="60" y1="1150" x2="720" y2="1150" class="inf-floor"/><line id="infPar" x1="40" x2="720" class="inf-par"/>${skel('infSkW','wk')}${skel('infSkT','td')}</svg>`}
function drawSk(g,q){if(!g)return;const j=joints(q),P=a=>a.map(o=>o.x.toFixed(1)+','+o.y.toFixed(1)).join(' ');
 g.querySelector('.b').setAttribute('points',P([j.T,j.A,j.K,j.H,j.Sh]));const ar=g.querySelector('.arm');ar.setAttribute('x1',j.Sh.x);ar.setAttribute('y1',j.Sh.y);ar.setAttribute('x2',j.W.x);ar.setAttribute('y2',j.W.y);
 const hd=g.querySelector('.hd');hd.setAttribute('cx',j.Hd.x);hd.setAttribute('cy',j.Hd.y);[j.A,j.K,j.H,j.Sh,j.W].forEach((o,i)=>{const c=g.querySelectorAll('.j')[i];c.setAttribute('cx',o.x);c.setAttribute('cy',o.y)})}
const MV={p:0,raf:0,playing:false,t0:0,p0:0,D:3200};
function mvSet(p){MV.p=Math.max(0,Math.min(1,p));const d=ease(Math.min(1,MV.p/.72));const qt=mix(POSE.st,POSE.td,d),qw=mix(POSE.st,POSE.wk,d);
 drawSk($('#infSkT'),qt);drawSk($('#infSkW'),qw);
 const tk=$('#infTk'),tb=$('#infTb'),tr=$('#infTrk');if(tk){tk.style.width=MV.p*100+'%';tb.style.left=MV.p*100+'%';tr.setAttribute('aria-valuenow',Math.round(MV.p*100))}
 const a=$('#infAng');if(a)a.textContent=Math.round(kneeAng(qt))+'°';
 const jt=joints(qt),dep=(jt.K.y-jt.H.y)/LT,de=$('#infDep');if(de)de.textContent=MV.p<.04?'Top of rep':dep<.12?'At parallel':Math.round(dep*100)+'% above';
 const par=$('#infPar');if(par){const y=joints(POSE.td).K.y;par.setAttribute('y1',y);par.setAttribute('y2',y);par.style.opacity=d>.6?(d-.6)*2.5:0}
 const im=$('#infMvImg');if(im)im.style.opacity=(.14+.78*Math.pow(Math.max(0,(MV.p-.6)/.4),1.4)).toFixed(2);
 const tm=$('#infTime');if(tm)tm.textContent=(MV.p*MV.D/1000).toFixed(1)+'s';
 const sw=$('#infSkT');if(sw)sw.classList.toggle('lock',MV.p>=.99)}
function mvIcon(){const b=$('#infPlay');if(b)b.innerHTML=MV.playing?'<svg width="12" height="12" viewBox="0 0 10 10" fill="#F7F4EF"><rect width="3.4" height="10"/><rect x="6.6" width="3.4" height="10"/></svg>':'<svg width="12" height="12" viewBox="0 0 10 10" fill="#F7F4EF"><path d="M1 0l9 5-9 5z"/></svg>'}
function mvPause(){MV.playing=false;cancelAnimationFrame(MV.raf);mvIcon()}
function playMv(){if(!$('#infMv'))return;if(MV.playing){mvPause();return}if(MV.p>=.999)mvSet(0);MV.playing=true;MV.t0=performance.now();MV.p0=MV.p;mvIcon();vib(10);
 const f=n=>{if(!$('#infMv')){MV.playing=false;return}const p=MV.p0+(n-MV.t0)/MV.D;mvSet(p);if(p<1)MV.raf=requestAnimationFrame(f);else{MV.playing=false;mvIcon();vib([12,40,12]);toast('Today · at parallel, deeper than last week');fire('move',null,true)}};MV.raf=requestAnimationFrame(f)}
function mvMount(){MV.playing=false;cancelAnimationFrame(MV.raf);mvSet(0);mvIcon();const tr=$('#infTrk');if(!tr)return;
 const at=e=>{const r=tr.getBoundingClientRect();return (e.clientX-r.left)/r.width};let drag=false;
 tr.addEventListener('pointerdown',e=>{G.gest=true;drag=true;mvPause();tr.setPointerCapture(e.pointerId);mvSet(at(e))});
 tr.addEventListener('pointermove',e=>{if(drag)mvSet(at(e))});tr.addEventListener('pointerup',()=>drag=false);tr.addEventListener('pointercancel',()=>drag=false);
 tr.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){mvPause();mvSet(MV.p+.05)}if(e.key==='ArrowLeft'){mvPause();mvSet(MV.p-.05)}})}

/* ---------- the core: Today's living N–И ---------- */
const CORE={raf:0,press:0,state:'idle'};
function coreMount(){cancelAnimationFrame(CORE.raf);const cv=$('#infCore');if(!cv)return;const dpr=Math.min(2,window.devicePixelRatio||1);
 const rm=matchMedia('(prefers-reduced-motion: reduce)').matches;const P=[...Array(26)].map((_,i)=>({a:Math.random()*6.283,r:.6+Math.random()*.22,w:(.08+Math.random()*.22)*(i%2?1:-1),s:.6+Math.random()*1.2}));
 const t0=performance.now();
 const f=n=>{if(!cv.isConnected)return;const W=cv.clientWidth;if(!W){CORE.raf=requestAnimationFrame(f);return}if(cv.width!==Math.round(W*dpr)){cv.width=cv.height=Math.round(W*dpr)}
  const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,W);const t=rm?1.2:(n-t0)/1000,cx=W/2,R=W/2,br=.5+.5*Math.sin(t*1.25),pr=CORE.press;
  // aura
  let g=c.createRadialGradient(cx,cx,R*.2,cx,cx,R*.98);g.addColorStop(0,`rgba(229,30,42,${.28+.12*br})`);g.addColorStop(.55,'rgba(120,8,14,.14)');g.addColorStop(1,'rgba(9,10,10,0)');c.fillStyle=g;c.fillRect(0,0,W,W);
  // bezel ticks with sweeping head
  const N=120,sw=(t*.42)%(Math.PI*2);for(let i=0;i<N;i++){const a=i/N*Math.PI*2-Math.PI/2;let d=((sw-(a+Math.PI/2))%(Math.PI*2)+Math.PI*2)%(Math.PI*2);const al=.13+.8*Math.exp(-d*2.4)+(i%10===0?.12:0);
   const r1=R*(i%10===0?.885:.905),r2=R*.95;c.strokeStyle=`rgba(${d<.05?'247,244,239':'229,30,42'},${Math.min(1,al)})`;c.lineWidth=i%10===0?1.6:1.1;c.beginPath();c.moveTo(cx+r1*Math.cos(a),cx+r1*Math.sin(a));c.lineTo(cx+r2*Math.cos(a),cx+r2*Math.sin(a));c.stroke()}
  // rings
  [[.8,.32],[.7,.22],[.61,.16]].forEach(([r,a],k)=>{c.strokeStyle=`rgba(229,30,42,${a+.12*Math.sin(t*1.25-k*.7)})`;c.lineWidth=1;c.beginPath();c.arc(cx,cx,R*r*(1+.008*Math.sin(t*1.25-k*.7)),0,Math.PI*2);c.stroke()});
  // orbiting signal arc
  c.strokeStyle='rgba(247,244,239,.55)';c.lineWidth=1.4;c.beginPath();c.arc(cx,cx,R*.8,-t*.6,-t*.6+.5);c.stroke();
  // particles
  P.forEach(q=>{const a=q.a+t*q.w;c.fillStyle=`rgba(247,${q.s>1.3?244:150},${q.s>1.3?239:150},${.35+.4*Math.sin(t*q.s+q.a)**2})`;c.beginPath();c.arc(cx+R*q.r*Math.cos(a),cx+R*q.r*Math.sin(a),q.s*.9,0,Math.PI*2);c.fill()});
  // sphere
  const sr=R*.43*(1+.018*br)*(1-.04*pr),sx=cx-sr*.32,sy=cx-sr*.44;g=c.createRadialGradient(sx,sy,sr*.05,cx,cx,sr);
  if(pr>.5){g.addColorStop(0,'#FFFFFF');g.addColorStop(.6,'#F7F4EF');g.addColorStop(1,'#CFC9BF')}else{g.addColorStop(0,'#FFC9C4');g.addColorStop(.3,'#F0525A');g.addColorStop(.62,'#E51E2A');g.addColorStop(1,'#5C0A0E')}
  c.shadowColor=pr>.5?'rgba(247,244,239,.45)':`rgba(229,30,42,${.55+.25*br})`;c.shadowBlur=R*.28;c.fillStyle=g;c.beginPath();c.arc(cx,cx,sr,0,Math.PI*2);c.fill();c.shadowBlur=0;
  c.strokeStyle='rgba(255,255,255,.16)';c.lineWidth=1;c.beginPath();c.arc(cx,cx,sr-.5,0,Math.PI*2);c.stroke();
  // specular
  g=c.createRadialGradient(sx,sy-sr*.05,0,sx,sy,sr*.55);g.addColorStop(0,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.beginPath();c.arc(cx,cx,sr,0,Math.PI*2);c.fill();
  if(!rm)CORE.raf=requestAnimationFrame(f)};CORE.raf=requestAnimationFrame(f)}
function corePress(cb){const b=$('.inf-core');CORE.press=1;if(b)b.classList.add('pressed');const st=$('#infCoreSt');if(st)st.textContent='Listening';vib([16,40,16]);setTimeout(()=>{CORE.press=0;if(b)b.classList.remove('pressed');cb()},380)}

/* ---------- score: synthesized on the phone, no files ---------- */
const SND=(()=>{let ac=null,out=null,verb=null,live=[];
 function ctx(){try{if(navigator.audioSession&&navigator.audioSession.type!=='playback')navigator.audioSession.type='playback'}catch(e){}
  if(!ac){const X=window.AudioContext||window.webkitAudioContext;if(!X)return null;ac=new X();const comp=ac.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;out=ac.createGain();out.gain.value=1.25;out.connect(comp);comp.connect(ac.destination);
   verb=ac.createConvolver();const len=ac.sampleRate*2.6,ir=ac.createBuffer(2,len,ac.sampleRate);for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6)}verb.buffer=ir;const vg=ac.createGain();vg.gain.value=.55;verb.connect(vg);vg.connect(out)}
  if(ac.state==='suspended')ac.resume();return ac}
 const env=(g,t,a,peak,d)=>{g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+a);g.gain.exponentialRampToValueAtTime(0.0001,t+a+d)};
 function osc(type,f,t,a,peak,d,f2,wet){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+a+d*.6);env(g,t,a,peak,d);o.connect(g);g.connect(out);if(wet)g.connect(verb);o.start(t);o.stop(t+a+d+.1);live.push(o)}
 function noise(t,a,peak,d,f1,f2,q){const n=ac.createBufferSource(),buf=ac.createBuffer(1,ac.sampleRate*(a+d+.2),ac.sampleRate),x=buf.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=Math.random()*2-1;n.buffer=buf;const bp=ac.createBiquadFilter();bp.type='bandpass';bp.Q.value=q||1.2;bp.frequency.setValueAtTime(f1,t);bp.frequency.exponentialRampToValueAtTime(f2,t+a+d);const g=ac.createGain();env(g,t,a,peak,d);n.connect(bp);bp.connect(g);g.connect(out);g.connect(verb);n.start(t);live.push(n)}
 return{
  score(){if(!ctx())return;const t=ac.currentTime+.02;
   noise(t,1.0,.32,.25,180,3800,1.4);                       // the seam: rising air
   osc('sine',46,t,.7,.55,.6,null,0);                        // sub swell
   osc('sine',118,t+1.15,.005,1.0,1.9,38,1);                 // impact as the orb blooms
   noise(t+1.15,.005,.5,.5,2400,300,.7);
   osc('triangle',587.33,t+1.65,.004,.32,.9,null,1);         // N
   osc('triangle',880,t+1.75,.004,.26,.9,null,1);            // dash
   osc('triangle',1174.66,t+1.85,.004,.3,1.3,null,1);        // И
   [146.83,220,349.23,440].forEach((f,i)=>{osc('sawtooth',f,t+2.4,.5,.07,2.8,null,1);osc('sine',f/2,t+2.4,.4,.14,2.8,null,0)}); // D minor bed
  },
  tick(d){if(!ac)return;const t=ac.currentTime;osc('sine',1400+d*110,t,.003,.12,.12,null,1)},
  final(){if(!ac)return;const t=ac.currentTime;osc('sine',98,t,.005,.85,1.6,36,1);noise(t,.005,.35,.6,3000,500,.8);[587.33,880,1174.66,1760].forEach((f,i)=>osc('triangle',f,t+i*.04,.01,.16,1.8,null,1))},
  seal(){if(!ctx())return;const t=ac.currentTime;for(let i=0;i<12;i++)osc('sine',900+i*90,t+i*.04,.003,.08,.06,null,1);osc('sine',1318.5,t+.55,.005,.26,1.1,null,1);osc('sine',1760,t+.6,.005,.18,1.2,null,1);osc('sine',90,t+.5,.005,.5,.7,40,0)},
  wake(){ctx()},
  stop(){live.forEach(n=>{try{n.stop()}catch(e){}});live=[]}}})();
/* ---------- opening: the seam, the core, N–И ---------- */
function intro(){const b=document.createElement('div');b.className='inf-intro';b.setAttribute('role','presentation');
 b.innerHTML=`<div class="seam"></div><div class="orb"><span class="m"><i class="n1">N</i><i class="d"></i><i class="n2">N</i></span></div><div class="ln1">Performance is</div><div class="ln2" aria-label="Non-negotiable">${[...'NON–ИEGOTIABLE'].map((c,i)=>`<span class="${c==='И'?'r':''}" data-i="${i}">${c}</span>`).join('')}</div><div class="skip">Tap to skip</div>`;
 root.appendChild(b);const E=(sel,k,o)=>b.querySelector(sel).animate(k,Object.assign({fill:'both',easing:'cubic-bezier(.77,0,.18,1)'},o));
 E('.seam',[{transform:'scaleY(0)',opacity:1},{transform:'scaleY(1)',opacity:1}],{duration:620});
 E('.seam',[{transform:'scaleY(1)',opacity:1},{transform:'scaleY(.004)',opacity:1},{transform:'scaleY(0)',opacity:0}],{duration:520,delay:760,fill:'forwards'});
 E('.orb',[{transform:'scale(0)',opacity:0},{transform:'scale(1.08)',opacity:1,offset:.7},{transform:'scale(1)',opacity:1}],{duration:820,delay:1150,easing:'cubic-bezier(.2,.8,.2,1)'});
 E('.n1',[{transform:'translateX(-26px)',opacity:0},{transform:'none',opacity:1}],{duration:560,delay:1650});
 E('.d',[{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:420,delay:1750});
 E('.n2',[{transform:'scaleX(-1) translateX(-26px)',opacity:0},{transform:'scaleX(-1)',opacity:1}],{duration:560,delay:1850});
 E('.ln1',[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:600,delay:2300});
 E('.ln2',[{opacity:0,letterSpacing:'.5em'},{opacity:1,letterSpacing:'.16em'}],{duration:900,delay:2450,easing:'cubic-bezier(.2,.8,.2,1)'});
 setTimeout(()=>vib(14),1250);setTimeout(()=>vib([10,30,18]),2450);
 const L=[...b.querySelectorAll('.ln2 span')],c0=4;L.forEach((e,i)=>{if(i===c0)return;const d=Math.abs(i-c0);setTimeout(()=>{e.classList.add('r');SND.tick(d)},3250+d*85)});
 setTimeout(()=>{b.querySelector('.ln2').classList.add('lit');SND.final()},3250+10*85);
 SND.score();
 const end=()=>{if(!b.isConnected)return;b.animate([{opacity:1},{opacity:0}],{duration:600,fill:'forwards'});setTimeout(()=>b.remove(),620)};
 const t=setTimeout(end,5300);b.onclick=()=>{clearTimeout(t);SND.stop();end()}}
/* ---------- open / close ---------- */
function open(s){mount();if(!root)return false;document.body.classList.add('infOn');root.classList.add('on');go(s||'today');
 if(!root.dataset.booted&&(!s||s==='today')){root.dataset.booted=1;intro();return true}
 return false}
function close(){stop();closeOB();clearT();if(root)root.classList.remove('on');document.body.classList.remove('infOn');markStep(null)}

/* ---------- guided demo ---------- */
const STEPS=[['today','The core · your day on one surface',4600],['breath','One Breath · say it once',12500],['concierge','Concierge organizes · you approve',6800],['nexus','Universal Cascade · one input, every system',7600],['body','Body Twin · reported, recovering, moving',19500],['knee','Check-in · one tap',5200],['movement','Movement · replay against last week',6200],['meds','Medications · confirmed by you, never changed',6800],['health','Health · your baseline, documented',6400],['mind','Mind · private by default',5200],['age','Performance Age · sample until reviewed',6400],['nexus','Cascade recap · everything you did, connected',9000]];
let TOUR=null,ti=0;
function cap(t,p){const c=$('#infCap');if(!c)return;if(!t){c.classList.remove('on');return}c.classList.add('on');c.querySelector('span').textContent=t;c.querySelector('i').style.width=(p*100)+'%'}
function runStep(i){const[s]=STEPS[i];if(s==='breath'){if(cur!=='today')go('today');later(()=>corePress(breath),300)}else go(s)}
function stepTour(){const[s,label,d]=STEPS[ti];runStep(ti);cap(`${String(ti+1).padStart(2,'0')} / ${STEPS.length} · ${label}`,(ti+1)/STEPS.length);
 if(s==='breath')later(()=>{if(TOUR&&$('#infOB')){S.heard=true;fire('breath',null,true);closeOB();toast('Concierge is organizing London')}},d-500);
 if(s==='concierge')later(()=>{if(TOUR&&cur==='concierge'){S.seat=true;rerender();toast('Approved · aisle seat requested');fire('seat',null,true)}},3600);
 if(s==='knee')later(()=>{if(TOUR&&cur==='knee'){S.knee='Same';rerender();fire('knee','Same',true)}},2300);
 if(s==='movement')later(()=>{if(TOUR&&cur==='movement'&&!MV.playing)playMv()},900);
 if(s==='mind')later(()=>{if(TOUR&&cur==='mind'){S.mood='Okay';rerender();fire('mood','Okay',true)}},2300);if(s==='meds')later(()=>{if(TOUR&&cur==='meds'){S.dose=true;rerender();toast('Blood pressure tablet · taken · you confirmed');fire('dose',null,true)}},3000);if(s==='health')later(()=>{if(TOUR)V.scrollTo({top:300,behavior:'smooth'})},2600);
 if(s==='age')later(()=>{if(TOUR)V.scrollTo({top:240,behavior:'smooth'})},3000);
 TOUR=later(()=>{ti++;if(ti<STEPS.length)stepTour();else{stop();toast('That’s AFORCE OS · Infinity');}},d)}
function play(){if(TOUR){stop();return}S=S0();CAS.length=0;casSeen=0;ti=0;const fresh=open('today');setPlay(true);TOUR=later(stepTour,fresh?4500:350)}
function stop(){if(TOUR)clearTimeout(TOUR);TOUR=null;clearT();cap(null);setPlay(false)}
function setPlay(on){$$('[data-inf-play]').forEach(b=>{const t=b.querySelector('em');if(t)t.textContent=on?'Pause the demo':(b.dataset.infPlay||'Watch Infinity work')})}

/* ---------- side panel: entry, steps, how AFORCE decides ---------- */
const PIPE=['Authenticate signal','Authorize purpose','Validate source, quality and freshness','Normalize','Retrieve permitted context','Compare to your baseline','Find timing and contradictions','Evaluate uncertainty','Decision Guard','Deliver one action','Record evidence and outcome'];
function pipe(){const els=$$('.infPs');els.forEach(e=>e.classList.remove('on'));els.forEach((e,i)=>later(()=>e.classList.add('on'),150+i*180))}
function markStep(s){$$('.infStep').forEach((b,i)=>b.classList.toggle('on',STEPS[i][0]===s))}
function side(){const sd=$('.side');if(sd&&!$('#infSide')){const c=document.createElement('div');c.className='card';c.id='infSide';
 c.innerHTML=`<style>
 #infSide{border-color:rgba(229,30,42,.45);background:linear-gradient(160deg,rgba(229,30,42,.12),var(--panel) 46%)}
 #infSide h3{font:600 22px/1.15 Inter,system-ui,sans-serif;letter-spacing:-.02em;margin:8px 0 6px}
 #infSide p{font:400 13.5px/1.5 Inter,system-ui,sans-serif;color:#C9C5BC}
 .infPlay{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:0 18px 0 8px;border-radius:999px;background:#E51E2A;color:#fff;font:600 14px Inter,system-ui,sans-serif;margin:14px 0 6px}
 .infPlay i{width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.18);position:relative}.infPlay i::after{content:"";position:absolute;left:12px;top:9px;border-left:9px solid #fff;border-top:6px solid transparent;border-bottom:6px solid transparent}
 .infSteps{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:12px}
 .infStep{display:flex;gap:10px;align-items:baseline;text-align:left;padding:9px 11px;border-radius:12px;border:1px solid var(--line);font:500 12.5px/1.3 Inter,system-ui,sans-serif;color:#D6D2CA;transition:all .25s}
 .infStep b{font-weight:600;color:#8A867F;font-variant-numeric:tabular-nums}.infStep.on{border-color:#E51E2A;background:rgba(229,30,42,.12);color:#F7F4EF}.infStep.on b{color:#E51E2A}
 .infPs{display:flex;align-items:center;gap:10px;font:500 12.5px/1.2 Inter,system-ui,sans-serif;color:#6f6b65;padding:5px 0;transition:color .35s}
 .infPs i{width:7px;height:7px;border-radius:50%;background:#2e2c29;transition:all .35s;flex:none}.infPs.on{color:#E8E3DA}.infPs.on i{background:#F7F4EF}
 .infPs.g.on{color:#FF8A90}.infPs.g.on i{background:#E51E2A;box-shadow:0 0 10px #E51E2A}
 body.infOn #demoBtn,body.infOn #demoCap{display:none!important}
 @media (max-width:760px){.infSteps{grid-template-columns:1fr}}
 </style>
 <div class="mono" style="color:#FF8A90">New · Infinity · preview</div>
 <h3>Body Twin, Concierge and Cascade, inside AFORCE OS.</h3>
 <p>Say it once. AFORCE organizes the next 24 hours, shows how each system changed, and keeps every health inference honest: reported stays reported, unknown stays unknown, nothing acts without you.</p>
 <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="infPlay" data-inf-play="Watch Infinity work"><i></i><em>Watch Infinity work</em></button><button class="infPlay eng" data-inf-engine><i></i><em>Watch the engine</em></button></div>
 <div class="infSteps">${STEPS.map(([s,t],i)=>`<button class="infStep" data-inf-step="${i}"><b>${String(i+1).padStart(2,'0')}</b>${t.split(' · ')[0]}</button>`).join('')}</div>
 <div class="mono" style="color:var(--muted);margin-top:18px">How AFORCE decides</div>
 <div style="margin-top:8px">${PIPE.map((p,i)=>`<div class="infPs ${i===8?'g':''}"><i></i>${p}</div>`).join('')}</div>`;
 const first=sd.firstElementChild;first?first.after(c):sd.prepend(c)}
 const hb=$('.ax-headBtn.ci');if(hb&&!$('.inf-hb')){const b=document.createElement('button');b.className='ax-headBtn inf-hb';b.dataset.infPlay='Watch Infinity work';b.innerHTML='<i></i><em style="font-style:normal">Watch Infinity work</em>';hb.before(b);const e2=document.createElement('button');e2.className='ax-headBtn inf-hb eng';e2.dataset.infEngine='1';e2.innerHTML='<i></i><em style="font-style:normal">Watch the engine</em>';b.before(e2)}}
document.addEventListener('click',e=>{G.gest=true;const p=e.target.closest('[data-inf-play]');if(p){e.preventDefault();play();return}
 const en=e.target.closest('[data-inf-engine]');if(en){e.preventDefault();e.stopPropagation();engineOpen();return}
 const st=e.target.closest('[data-inf-step]');if(st){stop();open();runStep(+st.dataset.infStep);return}
 const o=e.target.closest('[data-inf-open]');if(o){e.preventDefault();e.stopPropagation();open(o.dataset.infOpen||'today')}},true);

/* ---------- the rest of AFORCE OS feeds the same Cascade ----------
   Hydration, Moments, Circle and Apex announce what they did; the Cascade turns it into system updates. */
const HOST=[
 [/^Logged\s*·\s*([\d.]+)\s*oz/i,m=>['Hydration · logged '+m[1]+' oz',[['Hydration','HydroState updated · +'+m[1]+' oz'],['Recovery','Recovery water target recalculated'],['Phantom','Next water cue moved later'],['Medication','No change · hydration never changes medication timing','kept'],['Replay','Drink added to today']]]],
 [/^Logged|logged from what you said/i,()=>['Hydration · logged',[['Hydration','HydroState updated'],['Phantom','Next water cue moved later'],['Replay','Drink added to today']]]],
 [/^(Removed|.*undone)/i,()=>['Undo',[['Replay','Undone · nothing kept'],['Hydration','HydroState restored']]]],
 [/Re-sealed/i,()=>['Moments · re-sealed',[['Calendar','Same Moment, new time'],['Concierge','Plan re-timed · saved once'],['Phantom','LOCK-IN cue moved'],['Replay','Change recorded']]]],
 [/Sealed/i,()=>['Moments · sealed',[['Calendar','Moment on your calendar'],['Concierge','Plan sealed · saved once'],['Hydration','Water timed to the start'],['Phantom','LOCK-IN cue armed'],['Replay','Plan recorded']]]],
 [/Invite sent|Sent to|^Sent$|Made it back|Cue sent|Reminder sent/i,m=>['Circle · '+m[0].toLowerCase(),[['Circle','Shared only what you chose'],['Phantom','Check-in cue set'],['Mind','Never shared with your Circle','kept'],['Health','Never shared with your Circle','kept'],['Replay','Recorded']]]],
 [/Invite canceled/i,()=>['Circle · invite canceled',[['Circle','Invite withdrawn · nothing sent'],['Replay','Recorded']]]]];
let lastHost='',lastHostT=0;
function hostSaw(txt){txt=(txt||'').trim();if(!txt)return;const now=Date.now();if(txt===lastHost&&now-lastHostT<1500)return;lastHost=txt;lastHostT=now;
 for(const[re,f]of HOST){const m=txt.match(re);if(m){const[src,items]=f(m);fireRaw(src,items,false,true);return}}}
function watchHost(){['#toast','#axToast'].forEach(sel=>{const el=$(sel);if(!el||el._cw)return;el._cw=1;new MutationObserver(()=>hostSaw(el.firstChild&&el.firstChild.nodeType===3?el.firstChild.textContent:el.textContent)).observe(el,{childList:true,characterData:true,subtree:true})})}
/* the pill: how the Cascade shows itself while you're in the rest of the app */
let pillT;function pill(src,msg){const scr=$('#phone .scr')||$('.scr');if(!scr)return;let p=$('#infPill');
 if(!p){p=document.createElement('button');p.id='infPill';p.className='infPill';p.setAttribute('aria-live','polite');p.addEventListener('click',e=>{e.stopPropagation();p.classList.remove('on');open('nexus')});scr.appendChild(p)}
 p.innerHTML=`<i class="d"></i><span><b>Cascade</b>${msg}</span><svg width="7" height="12" viewBox="0 0 8 14" fill="none" aria-hidden="true"><path d="M1 1l6 6-6 6" stroke="#AEAAA3" stroke-width="1.6"/></svg>`;
 p.setAttribute('aria-label',`Cascade, ${src}: ${msg}. Open`);clearTimeout(pillT);setTimeout(()=>{p.classList.add('on');vib(6)},1300);pillT=setTimeout(()=>p.classList.remove('on'),6500)}

/* ---------- 18+ dial (onboarding step 01): touch it ---------- */
let sealing=false;
function seal(h){if(sealing)return;sealing=true;G.gest=true;SND.seal();vib([8,20,8,20,8,60,30]);h.classList.add('sealing');
 const L=[...h.querySelectorAll('line')],t0=performance.now();
 const f=n=>{const q=Math.min(1,(n-t0)/620),c=Math.round(q*L.length);L.forEach((l,i)=>{l.classList.toggle('sw',i<c&&i>c-9);l.classList.toggle('sd',i<=c-9)});if(q<1)requestAnimationFrame(f);else setTimeout(()=>L.forEach(l=>l.classList.remove('sw','sd')),900)};requestAnimationFrame(f);
 const w=document.createElement('i');w.className='obWave';h.appendChild(w);setTimeout(()=>w.remove(),1300);
 const b=h.querySelector('.obHc b'),sm=h.querySelector('.obHc small');const G0='0123456789+#/<>=',orig='18+';let k=0;
 const sc=setInterval(()=>{k++;b.textContent=[...orig].map((ch,i)=>k>6+i*3?ch:G0[Math.floor(Math.random()*G0.length)]).join('');if(k>14){clearInterval(sc);b.textContent=orig}},40);
 if(sm){const o=sm.textContent;sm.innerHTML='<span class="obLock"></span>VERIFIED · ON DEVICE';setTimeout(()=>{sm.textContent=o;h.classList.remove('sealing');sealing=false},2600)}else setTimeout(()=>{h.classList.remove('sealing');sealing=false},2600)}
document.addEventListener('pointerdown',e=>{const h=e.target.closest('.obDial.done .obHold');if(h)seal(h)},true);

/* ---------- entry inside the app: Today and You ---------- */
function promo(){const v=$('#view');if(!v||(root&&root.classList.contains('on')))return;if(infLite()){$$('.infPromo',v).forEach(e=>e.remove());return}
 const tb=$('.tb',v);const isHome=tb&&$('[data-tab="you"]',tb)&&/Julius/.test(tb.textContent);
 if(isHome&&!$('.infPromo',v)){const b=document.createElement('button');b.className='infPromo';b.dataset.infOpen='today';
  b.innerHTML='<span class="pl" aria-hidden="true"></span><span style="flex:1"><b>New · AFORCE Infinity</b><small>Body Twin, Concierge and Cascade. Say it once.</small></span>';tb.after(b)}}
function init(){mount();side();promo();watchHost();setInterval(watchHost,3000);const v=$('#view');if(v)new MutationObserver(()=>promo()).observe(v,{childList:true});
 if(/#infinity\b/.test(location.hash))setTimeout(()=>{if(infLite())AFTier.invite('infinity',{onDone:()=>play()});else play()},2600);if(/#engine\b/.test(location.hash))setTimeout(()=>{if(infLite())AFTier.invite('nexus',{onDone:()=>engineOpen()});else engineOpen()},2600)
 addEventListener('aftier',()=>{if(root&&root.classList.contains('on')&&!infOk(cur)){close()}else if(root&&root.classList.contains('on')){root.classList.toggle('lite',infLite());rerender()}promo()})}
/* ---------- THE ENGINE: AFORCE OS on top, the machine underneath ----------
   A cinematic, real-data demo. Each scene is a real action; the packet travels the actual
   11-step decision pipeline, through Decision Guard, into NEXUS, and out to the systems it changes.
   Every update is written into the live Cascade log, so after the film the app holds the proof. */
const ENG_SC=[
 {k:'breath',tab:'One Breath',ic:'orb',t:'"I slept badly, my knee is sore, new prescription, London tomorrow."',btn:null,ev:()=>EV.breath()},
 {k:'drink',tab:'Hydration',ic:'drop',t:'Water · 12 oz',s:'Logged from the Hydration tab',btn:'Log',ev:()=>HOST[0][1](['','12'])},
 {k:'seal',tab:'Moments',ic:'cal',t:'Investor meeting · Thu 10:00 AM',s:'Your plan, ready to seal',btn:'Seal',ev:()=>HOST[4][1]()},
 {k:'dose',tab:'Medications',ic:'pill',t:'Blood pressure tablet · 8:00 AM',s:'You confirm. AFORCE never changes it.',btn:'Mark as taken',ev:()=>EV.dose()},
 {k:'circle',tab:'Circle',ic:'circ',t:'Invite Annette · Saturday pickleball',s:'Only what you choose is shared',btn:'Send',ev:()=>HOST[5][1](['Invite sent'])}];
const ICO={orb:`<span class="eo">${NN}</span>`,drop:'<svg viewBox="0 0 18 18"><path d="M9 2.5c2.6 3.3 4.5 5.6 4.5 8.1a4.5 4.5 0 0 1-9 0C4.5 8.1 6.4 5.8 9 2.5z"/></svg>',cal:'<svg viewBox="0 0 18 18"><rect x="2.5" y="3.5" width="13" height="12" rx="2"/><path d="M2.5 7.5h13M6 2v3M12 2v3"/></svg>',pill:'<svg viewBox="0 0 24 24"><rect x="3.2" y="8.4" width="17.6" height="7.2" rx="3.6" transform="rotate(-35 12 12)"/><path d="M9.6 8.6l4.6 6.6"/></svg>',circ:'<svg viewBox="0 0 18 18"><circle cx="6.5" cy="9" r="4"/><circle cx="11.5" cy="9" r="4"/></svg>'};
const EN={raf:0,on:false,T:[],pk:[],glow:{},core:0,gate:0,tot:{inp:0,up:0,held:0},ring:0};
const eT=(f,ms)=>{const t=setTimeout(f,ms);EN.T.push(t);return t};
function engineOpen(){open('nexus');closeOB();stop();EN.T.forEach(clearTimeout);EN.T=[];EN.pk=[];EN.glow={};EN.tot={inp:0,up:0,held:0};
 let o=$('#infEng');if(o)o.remove();o=document.createElement('section');o.id='infEng';o.className='inf-eng';o.setAttribute('aria-label','The AFORCE engine');
 o.innerHTML=`<div class="eh"><button class="inf-back" data-eng="close" aria-label="Close the engine view">Close</button><span class="inf-ey r">The engine</span><button class="inf-back" data-eng="mute" id="engMute" aria-label="Sound">Sound on</button></div>
 <div class="elab"><span>On top</span><b id="engTab">AFORCE OS</b></div>
 <div class="esurf" id="engSurf"><div class="ei"><span class="eo">${NN}</span></div><div class="et"><b>Five things you do</b><span>Watch what happens underneath each one</span></div></div>
 <div class="elab"><span>Underneath</span><b id="engStep">Decision pipeline</b></div>
 <div class="erail" id="engRail">${PIPE.map((p,i)=>`<i class="${i===8?'g':''}" title="${p}"></i>`).join('')}<em id="engPk"></em></div>
 <div class="ecv"><canvas id="engCv"></canvas><div class="ecore" id="engCore">${NN}</div><div class="eres" id="engRes"></div></div>
 <div class="estat"><div><b id="engInp">0</b><span>inputs</span></div><div><b id="engUp">0</b><span>system updates</span></div><div><b id="engHeld">0</b><span>held by Guard</span></div></div>
 <div class="ecap" id="engCap"></div>`;
 root.appendChild(o);EN.on=true;try{SND.wake()}catch(e){}o.addEventListener('click',e=>{const b=e.target.closest('[data-eng]');if(!b)return;const k=b.dataset.eng;if(k==='close')engineClose();if(k==='mute'){EN.mute=!EN.mute;b.textContent=EN.mute?'Sound off':'Sound on'}if(k==='replay')engineOpen();if(k==='live'){engineClose();go('nexus')}});
 engDraw();ecap('AFORCE OS runs on top. Underneath, one engine decides what changes.');
 let t=1600;ENG_SC.forEach((sc,i)=>{eT(()=>engScene(sc,i),t);t+=sc.k==='breath'?7600:6200});eT(engFinale,t)}
function engineClose(){EN.on=false;EN.T.forEach(clearTimeout);cancelAnimationFrame(EN.raf);const o=$('#infEng');if(o){o.classList.add('out');setTimeout(()=>o.remove(),400)}}
function ecap(t){const c=$('#engCap');if(!c)return;c.classList.remove('on');void c.offsetWidth;c.textContent=t;c.classList.add('on')}
function engChime(kind){if(EN.mute)return;try{SND.tick&&SND.tick(kind)}catch(e){}}
function engScene(sc,i){if(!EN.on)return;const[src,items]=sc.ev();$('#engTab').textContent=sc.tab;
 const sf=$('#engSurf');sf.classList.remove('in');void sf.offsetWidth;
 sf.innerHTML=`<div class="ei">${ICO[sc.ic]}</div><div class="et"><b>${sc.t}</b>${sc.s?`<span>${sc.s}</span>`:'<span class="wave">'+'<i></i>'.repeat(14)+'</span>'}</div>${sc.btn?`<button tabindex="-1" class="ebtn" id="engBtn">${sc.btn}</button>`:''}`;sf.classList.add('in');
 ecap(i===0?'You say it once. One Breath hears four things.':`Tap ${sc.btn} in ${sc.tab}. That's all you do.`);
 const press=sc.btn?1300:2600;
 eT(()=>{const b=$('#engBtn');if(b){b.classList.add('press');vib(10)}engChime(2);
  // into the pipeline
  const pk=$('#engPk'),rail=$('#engRail'),dots=[...rail.querySelectorAll('i')];dots.forEach(d=>d.classList.remove('on','now'));pk.classList.add('on');
  dots.forEach((d,k)=>eT(()=>{dots.forEach(x=>x.classList.remove('now'));d.classList.add('on','now');pk.style.left=d.offsetLeft+d.offsetWidth/2+'px';$('#engStep').textContent=`${String(k+1).padStart(2,'0')} · ${PIPE[k]}`;engChime(k);if(k===8){rail.classList.add('guard');vib([6,30,6]);ecap(items.some(x=>x[2])?'Decision Guard checks every change. Some are held, some are kept unchanged.':'Decision Guard checks every change before anything moves.')}else rail.classList.remove('guard')},180+k*(k===8?150:150)+(k>8?420:0)));
  eT(()=>{pk.classList.remove('on');rail.classList.remove('guard');EN.core=1;engChime(6);vib(14);
   EN.tot.inp++;$('#engInp').textContent=EN.tot.inp;ecap(`NEXUS routes it to ${new Set(items.map(x=>x[0])).size} systems at once.`);
   items.forEach((it,j)=>eT(()=>{const ni=NODES.indexOf(it[0]);EN.pk.push({to:ni,t:0,g:it[2]||''});engChime(j+3)},j*170));
   eT(()=>{const held=items.filter(x=>x[2]==='held').length;EN.tot.up+=items.length;EN.tot.held+=held;tick('#engUp',EN.tot.up);tick('#engHeld',EN.tot.held);
    const r=$('#engRes');r.innerHTML=`<b>${new Set(items.map(x=>x[0])).size} systems updated</b>${held?` · <i>${held} held</i>`:''}${items.some(x=>x[2]==='kept')?' · <u>guarded</u>':''}`;r.classList.remove('on');void r.offsetWidth;r.classList.add('on');
    fireRaw(src,items,true)},items.length*170+700)},180+11*150+420+260)},press)}
function tick(sel,v){const e=$(sel);if(!e)return;e.textContent=v;e.classList.remove('bump');void e.offsetWidth;e.classList.add('bump')}
function engFinale(){if(!EN.on)return;$('#engTab').textContent='AFORCE OS';$('#engStep').textContent='Every system, connected';NODES.forEach((_,i)=>EN.glow[i]=1.4);EN.core=1.6;EN.ring=1;vib([12,40,12,40,30]);try{if(!EN.mute)SND.final()}catch(e){}
 const sf=$('#engSurf');sf.innerHTML=`<div class="efin"><b>One engine.<br>Every system.</b><span>${EN.tot.inp} things you did · ${EN.tot.up} updates · ${EN.tot.held} held for safety · nothing diagnosed, nothing changed without you</span></div>`;
 ecap('Everything above was real in this prototype. It is now in your live Cascade.');
 const r=$('#engRes');r.innerHTML=`<button data-eng="live" class="ego">Open the live Cascade</button><button data-eng="replay" class="ego g">Replay</button>`;r.classList.add('on','fin')}
function engDraw(){const cv=$('#engCv');if(!cv)return;const dpr=Math.min(2,devicePixelRatio||1);const t0=performance.now();
 const f=n=>{if(!EN.on||!cv.isConnected)return;const W=cv.clientWidth,H=cv.clientHeight;if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
  const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);const t=(n-t0)/1000,cx=W/2,cy=H/2,rx=Math.min(W*.32,170),ry=Math.min(H*.38,170),N=NODES.length;
  const P=NODES.map((_,i)=>{const a=-Math.PI/2+i/N*Math.PI*2+t*.02;return[cx+rx*Math.cos(a),cy+ry*Math.sin(a)]});
  // aura and rings
  let g=c.createRadialGradient(cx,cy,10,cx,cy,Math.max(rx,ry)*1.1);g.addColorStop(0,`rgba(229,30,42,${.18+.18*EN.core})`);g.addColorStop(1,'rgba(9,10,10,0)');c.fillStyle=g;c.fillRect(0,0,W,H);
  c.strokeStyle='rgba(229,30,42,.18)';c.lineWidth=1;[.42,.62].forEach(k=>{c.beginPath();c.ellipse(cx,cy,rx*k,ry*k,0,0,Math.PI*2);c.stroke()});
  c.setLineDash([2,6]);c.strokeStyle='rgba(247,244,239,.12)';c.beginPath();c.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);c.stroke();c.setLineDash([]);
  if(EN.ring>0){c.strokeStyle=`rgba(229,30,42,${EN.ring})`;c.lineWidth=2;c.beginPath();c.ellipse(cx,cy,rx*(1.05+(1-EN.ring)*.3),ry*(1.05+(1-EN.ring)*.3),0,0,Math.PI*2);c.stroke();EN.ring=Math.max(0,EN.ring-.008)}
  // spokes
  P.forEach(([x,y],i)=>{const gl=EN.glow[i]||0;c.strokeStyle=`rgba(229,30,42,${.08+.5*Math.min(1,gl)})`;c.lineWidth=1+gl;c.beginPath();c.moveTo(cx,cy);c.lineTo(x,y);c.stroke()});
  // packets
  EN.pk=EN.pk.filter(p=>{p.t+=.022;const[x2,y2]=P[p.to],stop=p.g==='held'?.55:1,k=Math.min(p.t,stop),e=1-Math.pow(1-k,2),x=cx+(x2-cx)*e,y=cy+(y2-cy)*e,col=p.g==='held'?'231,181,102':p.g==='kept'?'169,190,255':'255,90,99';
   for(let s=0;s<6;s++){const kk=Math.max(0,e-s*.035);c.fillStyle=`rgba(${col},${.5-s*.08})`;c.beginPath();c.arc(cx+(x2-cx)*kk,cy+(y2-cy)*kk,3.4-s*.4,0,Math.PI*2);c.fill()}
   c.shadowColor=`rgb(${col})`;c.shadowBlur=14;c.fillStyle=`rgb(${col})`;c.beginPath();c.arc(x,y,4.2,0,Math.PI*2);c.fill();c.shadowBlur=0;
   if(p.g==='held'&&p.t>=stop){c.strokeStyle='rgba(231,181,102,.9)';c.lineWidth=1.5;c.beginPath();c.arc(x,y,9+4*Math.sin(t*8),0,Math.PI*2);c.stroke();c.fillStyle='#E7B566';c.font='600 9px Inter,sans-serif';c.textAlign='center';c.fillText('HELD',x,y-16)}
   if(p.t>=1&&p.g!=='held'&&!p.done){p.done=1;EN.glow[p.to]=1.3}
   return p.t<(p.g==='held'?1.9:1.05)});
  // nodes
  P.forEach(([x,y],i)=>{const gl=EN.glow[i]||0;EN.glow[i]=Math.max(.0,gl-.004);const on=gl>.05;
   if(on){c.shadowColor='#E51E2A';c.shadowBlur=18*Math.min(1,gl)}c.fillStyle=on?`rgba(229,30,42,${.35+.5*Math.min(1,gl)})`:'#1b1b1b';c.strokeStyle=on?'#FF5A63':'#3a3a3a';c.lineWidth=1.4;c.beginPath();c.arc(x,y,on?8+2*Math.min(1,gl):6.5,0,Math.PI*2);c.fill();c.stroke();c.shadowBlur=0;
   c.fillStyle=on?'#F7F4EF':'#8A867F';c.font=`${on?600:500} 10.5px Inter,sans-serif`;c.textAlign=x<cx-10?'right':x>cx+10?'left':'center';const lx=x+(x<cx-10?-14:x>cx+10?14:0),ly=y+(Math.abs(x-cx)<=10?(y>cy?22:-14):4);c.fillText(NODES[i],lx,ly)});
  EN.core=Math.max(0,EN.core-.02);const ce=$('#engCore');if(ce)ce.style.transform=`translate(-50%,-50%) scale(${1+.12*Math.min(1,EN.core)})`;
  EN.raf=requestAnimationFrame(f)};EN.raf=requestAnimationFrame(f)}

window.AFInfinity={day:id=>{open('body');setTimeout(()=>day(id),400)},why,engine:engineOpen,emit:(src,items)=>fireRaw(src,items,false,true),saw:hostSaw,open,close,play,stop,go:s=>{open(s)},state:()=>({S,cur,tour:!!TOUR})};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
