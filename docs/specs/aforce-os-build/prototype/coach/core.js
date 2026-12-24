/* AFORCE Intelligence · services (prototype)
   Everything here is local and simulated: no network, no live AI, no real payments, no camera or microphone.
   The UI only talks to these modules, never to a vendor. To go live, register a real provider that has the same
   methods as the mock one:  AFIntel.use('ai' | 'video' | 'voice' | 'billing' | 'rewards', provider)
   Coaching logic, memory, consent and minutes stay in AFORCE code whichever video provider is chosen. */
(function(){
if(window.AFIntel)return;
const KEY='aforce.coach.v1';
const app=()=>window.AFAPP||{};
const S=()=>{try{return app().st?app().st():{}}catch(e){return {}}};
const clone=o=>JSON.parse(JSON.stringify(o));
const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* ---------- coaches ---------- */
const COACHES={
 rock:{id:'rock',name:'Coach Rock',founder:'Julius Burrell',role:'AFORCE Co-Founder',spec:'Physical performance',specs:'Physical performance, accountability, consistency and preparation',
  desc:'Powerful, energetic and disciplined. Holds you to what you said you would do.',img:'coach/rock.jpg',pos:'46% 12%',gender:'m',rate:1.04,pitch:.82,
  preview:'I\u2019m Coach Rock. Tell me what you\u2019re training for, and we\u2019ll get you ready for it.'},
 b:{id:'b',name:'Coach B',founder:'Brandon Burrell',role:'AFORCE Co-Founder',spec:'Executive performance',specs:'Executive performance, mindset, entrepreneurship and important moments',
  desc:'Strategic, sophisticated and forward-thinking. Gets you ready for the room.',img:'coach/b.jpg',pos:'44% 10%',gender:'m',rate:.98,pitch:.95,
  preview:'I\u2019m Coach B. Let\u2019s look at what matters most today, and prepare for that first.'},
 ava:{id:'ava',name:'Coach Ava',spec:'Hydration + daily habits',specs:'Hydration, everyday wellness, consistency and habits',
  desc:'Warm, elegant and encouraging. Makes the small things easy to keep.',img:'coach/ava.jpg',pos:'52% 14%',gender:'f',rate:1,pitch:1.06,
  preview:'I\u2019m Coach Ava. One small step at a time, and we\u2019ll make it stick.'},
 zen:{id:'zen',name:'Coach Zen',spec:'Mindfulness + recovery',specs:'Mindfulness, breathing, reflection and recovery habits',
  desc:'Calm, grounded and reassuring. Helps you slow down before you start again.',img:'coach/zen.jpg',pos:'46% 16%',gender:'f',rate:.88,pitch:.94,
  preview:'I\u2019m Coach Zen. Take a breath. There\u2019s no rush here.'}};
const ORDER=['rock','b','ava','zen'];

/* ---------- store ---------- */
const FRESH=()=>({v:1,primary:'ava',collapsed:false,seenIntro:false,
 consent:{ok:false,adult:false,ai:false,mic:'ask',cam:'ask',at:null},
 sources:{hydration:true,calendar:true,activity:true,skin:false,circle:false},
 memOn:true,memory:[
  {id:'m1',t:'Working toward steadier hydration on busy days',k:'Goal',by:'sample'},
  {id:'m2',t:'Prefers to prepare the night before a big meeting',k:'Preference',by:'sample'}],
 prefs:{name:'Brandon',style:'Supportive',tone:'Balanced',freq:'Daily',morning:'07:00',evening:'21:00',goals:['Hydration','Focus'],medium:'Video',notif:{briefing:true,moment:true,evening:true,rewards:false},captions:true,guide:true,haptics:true},
 team:{morning:'b',workout:'rock',hydration:'ava',evening:'zen'},
 billing:{cycle:'monthly',comp:null},
 minutes:{used:0,bonus:0,trialUsed:0,renews:null},text:{n:0},
 obTeam:{meeting:'b',workout:'rock',compete:'rock',focus:'b',reset:'zen',evening:'zen'},rituals:[],invites:false,
 sessions:[],threads:{},redeemed:[],plan:[],reminders:[],reflections:[],sim:{fail:false,region:true}});
let d=FRESH();
try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x&&x.v===1)d=Object.assign(FRESH(),x,{prefs:Object.assign(FRESH().prefs,x.prefs),consent:Object.assign(FRESH().consent,x.consent),minutes:Object.assign(FRESH().minutes,x.minutes),sim:Object.assign(FRESH().sim,x.sim)})}catch(e){}
const Store={get d(){return d},save(){try{localStorage.setItem(KEY,JSON.stringify(d))}catch(e){}dispatchEvent(new CustomEvent('afcoach'))},
 reset(o){d=Object.assign(FRESH(),o||{});Store.save()},fresh:FRESH};

/* ---------- MembershipManager (billing provider is mocked) ---------- */
const PLANS={core:{n:'AFORCE OS',m:0,y:0,min:0,text:10},perf:{n:'Performance+',m:0,y:0,min:45,text:200,disc:10},ult:{n:'Elite',m:0,y:0,min:100,text:Infinity,disc:15}};
let billing={name:'Mock billing',subscribe:()=>new Promise(r=>setTimeout(()=>r({ok:true,charged:0}),900))};
const Membership={PLANS,get tier(){return window.AFTier?AFTier.get():'core'},get plan(){return PLANS[Membership.tier]},
 price(k,c){const p=PLANS[k];return !p.m?'Free':c==='annual'?`$${p.y}`:`$${p.m}`},
 async subscribe(k,cycle){const r=await billing.subscribe(k,cycle);if(r.ok){d.billing.cycle=cycle||'monthly';d.billing.comp=null;d.tier=k;AFTier.set(k,'purchase');d.minutes.renews=null;Store.save()}return r},
 canUse(c){const t=Membership.tier;return t==='ult'||t==='core'||c===d.primary},
 set(k){d.tier=k;AFTier.set(k,'demo');Store.save()}};

/* ---------- CoachingMinutesManager (seconds) ---------- */
const TRIAL=300;
const Minutes={TRIAL,get allowance(){return Membership.plan.min*60},
 get left(){if(Membership.tier==='core')return Math.max(0,TRIAL-d.minutes.trialUsed)+d.minutes.bonus;return Math.max(0,Minutes.allowance-d.minutes.used)+d.minutes.bonus},
 get trial(){return Membership.tier==='core'},
 spend(s){const m=d.minutes,cap=Minutes.trial?TRIAL:Minutes.allowance,k=Minutes.trial?'trialUsed':'used';for(let i=0;i<s;i++){if(m[k]<cap)m[k]++;else if(m.bonus>0)m.bonus--}},
 addBonus(min){d.minutes.bonus+=min*60},
 renews(){if(!d.minutes.renews){const x=new Date();x.setMonth(x.getMonth()+1);d.minutes.renews=x.toISOString()}return new Date(d.minutes.renews).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'})},
 fmt(s){s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')},
 txt(s){const m=Math.floor(s/60);return s>0&&m<1?'Under 1 min':m+' min'},
 get textLeft(){return Math.max(0,Membership.plan.text-d.text.n)}};

/* ---------- ProductRewardsManager ---------- */
const REW={stick:{n:'20-stick box',code:'AF-STICK-20-7K2M',min:10,sub:'Berry Blast, Watermelon Surge or Soursop Edge'},rtd:{n:'12-pack RTD',code:'AF-RTD-12-4Q9X',min:10,sub:'12 fl oz ready-to-drink cans'},sub:{n:'Monthly hydration subscription',code:'AF-AUTO-M-8T3C',min:15,sub:'Applied once a month while active'},phantom:{n:'Phantom Band',code:'AF-PHANTOM-1V6R',months:3,sub:'3 complimentary months of Performance+ · future product'}};
let rewards={name:'Mock redemption',verify:code=>Object.entries(REW).find(([k,r])=>r.code===code.trim().toUpperCase())};
const Rewards={list:REW,redeem(code){const hit=rewards.verify(code);if(!hit)return{ok:false,why:'unknown'};const[k,r]=hit;
  if(d.redeemed.find(x=>x.code===r.code))return{ok:false,why:'dup',r,on:d.redeemed.find(x=>x.code===r.code).at};
  if(r.min)Minutes.addBonus(r.min);
  if(r.months){const x=new Date();x.setMonth(x.getMonth()+r.months);d.billing.comp=x.toISOString();if(Membership.tier==='core'){d.tier='perf';AFTier.set('perf','reward')}}
  d.redeemed.unshift({k,code:r.code,n:r.n,gain:r.min?`+${r.min} coaching minutes`:'3 months of Performance+',at:new Date().toISOString()});Store.save();return{ok:true,r}}};

/* ---------- ConsentManager ---------- */
const Consent={get ok(){return d.consent.ok},grant(){d.consent={...d.consent,ok:true,adult:true,ai:true,at:new Date().toISOString()};Store.save()},
 revoke(){d.consent=FRESH().consent;Store.save()},set(k,v){d.consent[k]=v;Store.save()},
 source(k,v){if(v===undefined)return !!d.sources[k];d.sources[k]=v;Store.save()}};
const SOURCES={hydration:['Hydration','Today\u2019s ounces, target and HydroState'],calendar:['Moments','What\u2019s next and what you\u2019ve planned'],activity:['Activity and recovery','Sleep, heart and steps already shown in the app'],skin:['SkinIA','Your latest appearance check'],circle:['Circle','Shared Moments you\u2019ve accepted']};

/* ---------- CoachMemoryManager: one shared memory for all four coaches ---------- */
const Memory={get on(){return d.memOn},list:()=>d.memOn?d.memory:[],
 add(t,by){if(!d.memOn)return false;t=t.trim().slice(0,140);if(!t)return false;d.memory.unshift({id:id(),t,k:'You said',by:by||'you'});Store.save();return true},
 edit(i,t){const m=d.memory.find(x=>x.id===i);if(m&&t.trim()){m.t=t.trim().slice(0,140);m.by='you';Store.save()}},
 del(i){d.memory=d.memory.filter(x=>x.id!==i);Store.save()},toggle(v){d.memOn=v;Store.save()},
 clearHistory(){d.sessions=[];d.threads={};Store.save()}};

/* ---------- PerformanceContextEngine: reads only what the member allowed, straight from the app ---------- */
const Context={read(){const s=S(),h=new Date().getHours();const c={name:d.prefs.name,part:h<12?'morning':h<18?'afternoon':'evening'};
  if(d.sources.hydration){c.in=s.intake!=null?s.intake:null;c.target=s.target||96;if(c.in!=null){c.pct=Math.round(c.in/c.target*100);c.left=Math.max(0,c.target-c.in)}}
  if(d.sources.calendar)c.next={t:'Investor meeting',w:'Thursday at 10:00 AM'};
  if(d.sources.activity)c.body={sleep:'5h 42m',hr:'76 bpm',steps:'10.2k'};
  if(d.sources.skin)c.skin=true;if(d.sources.circle)c.circle=true;
  c.goal=(d.prefs.goals||[])[0]||'';c.mem=Memory.list()[0];return c}};

/* ---------- One Breath coaching: words only. The breathing itself is the app's original One Breath ---------- */
const OB={
 M:{meeting:['Big meeting',[['Now','One breath'],['Then','Your first sentence'],['After','One question, then done']]],workout:['Workout',[['Now','One breath'],['Then','Warm up, one focus'],['After','Water and a real meal']]],compete:['Competition',[['Now','One breath'],['Then','One cue. Play free'],['After','Water and food']]],focus:['Focus',[['Now','One breath'],['Then','One task, phone down'],['After','A short walk']]],reset:['Reset',[['Now','One breath'],['Then','One thing at a time'],['After','See how you feel']]],evening:['Evening',null]},
 basic:{rock:['Put it down for a second. One breath, then we go.','That\u2019s done. Go to work.'],b:['Take a moment before the next one. One breath is enough.','Good. You\u2019re ready for what\u2019s next.'],ava:['Let\u2019s take this moment together. A few sips if you\u2019d like, then one breath.','Lovely. Carry that with you.'],zen:['Let everything be still for a moment. One breath is all we need.','Stay with that quiet as you go.']},
 intro:{
  rock:{meeting:'You did the work already. This is just walking in like it.',workout:'This is where the session starts, before you touch a weight. Pick your one focus.',compete:'They don\u2019t get your nerves. They get your best. One cue, and play free.',focus:'One task. Everything else can wait its turn.',reset:'Shake it off. The last thing is over, so we start clean.',evening:'You showed up today. Now recover like it matters, because it does.'},
  b:{meeting:'Know your first sentence, and the one thing you want them to remember. The rest is conversation.',workout:'Think of this as the meeting you don\u2019t move. Decide what it\u2019s for.',compete:'You\u2019ve prepared for this. Make the first decision a simple one.',focus:'Choose the one thing that makes the rest of today easier.',reset:'Step out of the last conversation before you step into the next one.',evening:'Close today properly, and tomorrow starts ahead.'},
  ava:{meeting:'You\u2019ve got this, and you don\u2019t have to rush in. A few sips of water, then one breath.',workout:'I love that you showed up. Start gently and let your body catch up.',compete:'You belong here. A little water, one breath, and enjoy it.',focus:'Let\u2019s clear some space. Water nearby, phone away, one small start.',reset:'It\u2019s okay to pause. Let\u2019s take care of you for a minute.',evening:'Look at everything you kept going today. Let\u2019s wind down kindly.'},
  zen:{meeting:'There\u2019s nothing to win in this minute. Feel your feet on the floor.',workout:'Notice how your body feels before you ask something of it.',compete:'The noise can stay outside. Come back to one breath.',focus:'Let the other thoughts pass by. You only need this one.',reset:'Let your shoulders fall. You can set it down here.',evening:'The day is finished. Let it get quieter.'}},
 close:{
  rock:{meeting:'Go lead that room.',workout:'Go get it. Come back and tell me you finished.',compete:'One cue. Go compete.',focus:'Clock\u2019s yours. Finish it.',reset:'Clean slate. Next one.',evening:'Work\u2019s done. Sleep.'},
  b:{meeting:'You know your first sentence. Walk in and say it.',workout:'You kept the appointment. That\u2019s the habit.',compete:'Trust the preparation, and make the simple play first.',focus:'Protect the next twenty minutes. They\u2019re worth it.',reset:'New conversation, fresh start.',evening:'Tomorrow is ready for you.'},
  ava:{meeting:'You\u2019re ready. Let them see it.',workout:'Have fun with it, and keep your water close.',compete:'Enjoy every minute of it.',focus:'One small start. I\u2019m with you.',reset:'Be gentle with the next hour.',evening:'Rest well. You earned it.'},
  zen:{meeting:'Take this quiet in with you.',workout:'Move well.',compete:'Stay here, one moment at a time.',focus:'Return to this breath whenever you drift.',reset:'Go gently.',evening:'Goodnight.'}},
 feel:{Tense:'You said you\u2019re tense, so we\u2019ll keep this simple.',Scattered:'You said you\u2019re scattered, so just one thing.',Tired:'You said you\u2019re tired, so nothing extra.',Calm:'You\u2019re already calm. Let\u2019s keep it.',Focused:'You\u2019re focused already. Let\u2019s protect it.'},
 offer:{rock:'I\u2019m here. Let\u2019s get your head right first. Ready?',b:'Good time to prepare. Let\u2019s take one breath first, then you walk in ready.',ava:'I\u2019ve got you. Shall we take One Breath together?',zen:'Of course. Let\u2019s take One Breath, whenever you\u2019re ready.'},
 trigger(t){t=t.toLowerCase().trim();if(/\d|\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|tomorrow/.test(t))return null;
  if(/\b(big|important) (meeting|presentation|pitch)\b|about to (present|pitch)/.test(t))return 'meeting';if(/about to (compete|play)|game time/.test(t))return 'compete';if(/about to (train|work ?out|lift)/.test(t))return 'workout';if(/help me focus|need to focus|let.?s lock in/.test(t))return 'focus';if(/i need a moment|need to reset|help me reset|i need a (breath|break)|help me breathe|feel stressed/.test(t))return 'reset';if(/start (a |the )?one breath/.test(t))return new Date().getHours()>=20?'evening':'focus';return null},
 lines(coach,m,part,feel){const free=Membership.tier==='core';if(free)return OB.basic[coach][part==='intro'?0:1];if(part==='close')return `${d.prefs.name}, `+OB.close[coach][m].replace(/^(?!I\b)./,c=>c.toLowerCase());
  const c=Context.read();let t='';if(feel)t+=OB.feel[feel]+' ';t+=OB.intro[coach][m];if(coach==='ava'&&c.in!=null)t+=` You\u2019re at ${c.in} of ${c.target} ounces so far.`;
  if(Membership.tier==='ult'){const l=d.rituals.find(r=>r.m===m&&r.after);if(l)t+=` Last time, you told me you felt ${l.after.toLowerCase()} afterward.`}return t},
 week(){const t=new Date();t.setHours(0,0,0,0);const from=t.getTime()-6*864e5;return d.rituals.filter(r=>new Date(r.at).getTime()>=from)}};

/* ---------- mock language model: rules per coach, wellness only ---------- */
const V={
 greet:{rock:c=>`${c.name}, good to see you. What are we getting ready for?`,b:c=>`Good ${c.part}, ${c.name}. What matters most today?`,ava:c=>`Hi ${c.name}, I\u2019m glad you\u2019re here. How is your ${c.part} going?`,zen:c=>`Hello, ${c.name}. Settle in for a second. What\u2019s on your mind?`},
 morning:{rock:c=>`Good morning, ${c.name}. Big day starts small. Water first, then we review the plan. Ready to see today\u2019s protocol?`,b:c=>`Good morning, ${c.name}. You\u2019ve got a full day ahead. Let\u2019s take a moment to prepare before your first meeting. Would you like to review today\u2019s protocol?`,ava:c=>`Good morning, ${c.name}. Let\u2019s make today an easy one to keep. Shall we look at your protocol together?`,zen:c=>`Good morning, ${c.name}. Before the day begins, take one slow breath. Then we can look at today\u2019s protocol.`},
 pre:{rock:c=>`Your next moment is approaching. Thirty seconds. Shoulders down, eyes up. Let\u2019s lock in.`,b:c=>`Your next moment is approaching. Let\u2019s take thirty seconds to reset and focus. Know your first sentence, and the one thing you want them to remember.`,ava:c=>`Your next moment is approaching. A few sips of water, one slow breath, and you\u2019re set.`,zen:c=>`Your next moment is approaching. Let\u2019s take thirty seconds to reset and focus. In through the nose, slowly out.`},
 hydrate:{rock:c=>c.in!=null?`You\u2019re at ${c.in} of ${c.target} ounces. That\u2019s progress. Let\u2019s put the next one on the board.`:null,b:c=>c.in!=null?`You\u2019re at ${c.in} of ${c.target} ounces. Tie the next bottle to your next meeting and it takes care of itself.`:null,ava:c=>c.in!=null?`You\u2019re making progress toward today\u2019s hydration goal: ${c.in} of ${c.target} ounces. Would you like to log a drink or review your history?`:null,zen:c=>c.in!=null?`You\u2019re at ${c.in} of ${c.target} ounces. No rush. A few slow sips now is enough.`:null},
 evening:{rock:c=>`Let\u2019s close out the day, ${c.name}. What did you finish that you said you would? And what are we fixing tomorrow?`,b:c=>`Let\u2019s close out your day. What went well, and what would you like to improve tomorrow?`,ava:c=>`Let\u2019s close out your day, ${c.name}. What\u2019s one thing you\u2019re proud of? Then we\u2019ll pick one small thing for tomorrow.`,zen:c=>`Let\u2019s close out your day. What went well, and what can you set down until tomorrow?`},
 day:{rock:c=>`Here\u2019s the plan.${c.next?` ${c.next.t}, ${c.next.w}.`:''}${c.left!=null?` ${c.left} ounces to go today.`:''} Pick one thing and get it done first.`,b:c=>`${c.next?`Your key moment is the ${c.next.t.toLowerCase()}, ${c.next.w}. It isn\u2019t prepared yet. `:''}I\u2019d protect twenty minutes for it today. Decide the outcome you want, then plan backwards.`,ava:c=>`${c.left!=null?`You have ${c.left} ounces to go, so let\u2019s spread them out. `:''}${c.next?`Your ${c.next.t.toLowerCase()} is ${c.next.w}. `:''}One small step now makes the rest easier.`,zen:c=>`${c.next?`${c.next.t} is ${c.next.w}. `:''}Leave a little space on either side of it. The quiet parts of the day count too.`},
 workout:{rock:c=>`Good. Tell me the session and the time. Water before you start, warm up properly, one focus for the whole workout. Then come back and tell me you did it.`,b:c=>`Treat it like a meeting with yourself. Put it on the calendar, decide the one thing it\u2019s for, and keep it short enough to never skip. Coach Rock can build the session with you.`,ava:c=>`Love that. Start with a few sips and an easy warm-up. Showing up is the habit we\u2019re building.`,zen:c=>`Move at a pace where you can still breathe through your nose for the first few minutes. Let the effort come to you.`},
 breathe:{rock:c=>`One Breath. That\u2019s how you get control back. Let\u2019s go.`,b:c=>`One minute of breathing before a big room is the best preparation there is. Coach Zen can lead it.`,ava:c=>`Let\u2019s do it together. Follow the orb, and I\u2019ll say each cue.`,zen:c=>`Let\u2019s breathe together. Follow the orb, and I\u2019ll guide each cue.`},
 recovery:{rock:c=>`${c.body?`The app shows ${c.body.sleep} of sleep. `:''}Recovery is part of the work. Go lighter if you need to, and get to bed on time tonight.`,b:c=>`${c.body?`The app shows ${c.body.sleep} of sleep. `:''}Move the hardest thinking to when you feel sharpest, and keep the afternoon simple.`,ava:c=>`${c.body?`The app shows ${c.body.sleep} of sleep, so be kind to yourself today. `:''}Water, a real meal and a set bedtime will do a lot.`,zen:c=>`${c.body?`The app shows ${c.body.sleep} of sleep. `:''}Tonight, dim the lights a little earlier and let the day end slowly.`},
 goal:{rock:c=>`Say it plainly: what, by when, and how many days a week. Then we keep score on showing up.`,b:c=>`Good. Define what winning looks like in one sentence. Then choose the one habit that makes it likely.`,ava:c=>`Let\u2019s make it small enough to do on your busiest day. What would that look like?`,zen:c=>`Notice why it matters to you. That reason will carry you further than the number.`},
 thanks:{rock:c=>`That\u2019s what I like to hear. Go get it.`,b:c=>`Any time. You\u2019re more prepared than you think.`,ava:c=>`Always. I\u2019m proud of how you\u2019re showing up.`,zen:c=>`You\u2019re welcome. Go gently.`},
 other:{rock:c=>`I hear you. In this prototype I can help with your day, your training prep, hydration or your next moment. Which one?`,b:c=>`Good question. In this prototype I work from your day, your next moment and your goals. Want to start with what\u2019s next?`,ava:c=>`I want to get this right. In this prototype I can help with hydration, habits, your day or how you wind down. Where should we start?`,zen:c=>`Thank you for telling me. In this prototype I can guide a breath, help you reflect, or look at your day with you.`}};
const A={review:['Review today\u2019s protocol','day'],breath:['Start One Breath','ob:focus'],log:['Log hydration','log'],cont:['Continue conversation','cont'],lock:['Begin LOCK-IN ritual','ob:meeting'],breathe:['Start breathing','ob:reset'],moment:['Review upcoming moment','moments'],water:['Log water','log'],scan:['Scan beverage','scan'],hydro:['View HydroState','hydration'],reflect:['Reflect on today','reflect'],progress:['Review progress','report'],tomorrow:['Prepare tomorrow','breath'],seal:['Seal it','ob:evening'],plan:['Plan it in One Breath','breath'],rec:['Skin check','skin'],circle:['Open Circle','circle'],mind:['Open Mind','mind'],train:['Start One Breath','ob:workout']};
const ACTS={morning:['review','breath','log','cont'],pre:['lock','breathe','moment'],hydrate:['water','scan','hydro'],evening:['reflect','progress','tomorrow','seal'],day:['plan','moment','log'],workout:['train','log'],breathe:['breathe'],recovery:['hydro','breathe'],goal:['plan'],skin:['rec'],circle:['circle'],crisis:['mind']};
const HAND={b:{pre:['zen','Coach Zen has a quick breathing exercise if you\u2019d like to reset before you walk in.'],workout:['rock','Coach Rock can take you through workout preparation.'],breathe:['zen','Coach Zen can guide this one with you.']},rock:{hydrate:['ava','Coach Ava can help you spread the rest of your water across the day.'],recovery:['zen','Coach Zen has a wind-down for tonight.'],day:['b','Coach B can help you prepare for that meeting.']},ava:{evening:['zen','Coach Zen can lead your evening reset.'],workout:['rock','Coach Rock can take you through workout preparation.'],pre:['b','Coach B can help you get ready for the room.']},zen:{morning:['b','When you\u2019re ready, Coach B can walk you through the day.'],hydrate:['ava','Coach Ava can help with a simple water routine.'],goal:['rock','Coach Rock can hold you to it.']}};
const RX=[['crisis',/suicid|kill myself|end my life|self.?harm|hurt myself|want to die/i],['medical',/diagnos|prescri|medicat|\bdose|chest pain|dizz|faint|injur|symptom|disease|blood pressure|diabet|pregnan|treat(ment)?\b|\bcure/i],['remember',/^(please )?remember (that )?(.+)/i],['pre',/meeting|present|pitch|interview|nervous|big moment|lock.?in|about to|walk in/i],['breathe',/breath|calm|stress|anxious|overwhelm|reset|meditat/i],['evening',/evening|tonight|reflect|close out|wind.?down|went well/i],['workout',/work.?out|train|gym|run\b|lift|game|practice|exercise/i],['product',/product|flavou?r|berry|watermelon|soursop|stick|can\b|cans\b|sea moss|dulse|chlorella|ingredient/i],['recovery',/sleep|tired|recover|sore|rest\b/i],['skin',/skin/i],['circle',/circle|friend|team\b/i],['phantom',/phantom|band|wearable/i],['hydrate',/water|hydrat|drink|ounce|thirst|hydrostate/i],['goal',/goal|habit|consisten|improve|better at/i],['morning',/morning|briefing/i],['day',/today|day\b|plan|protocol|schedule|next|prepare/i],['thanks',/thank|great|perfect|got it|awesome/i],['greet',/^(hi|hey|hello|yo)\b/i]];
const SHARED={
 crisis:()=>'I\u2019m really glad you told me. I\u2019m an AI, and you deserve a person right now. If you might be in danger, call your local emergency number. In the US you can call or text 988 any time. Is there someone near you that you can be with?',
 medical:()=>'That\u2019s one for a clinician, not for me. I\u2019m an AI performance coach, so I can\u2019t diagnose, treat or advise on medication. If it feels urgent, please get medical help now. I can help you write down what you want to ask.',
 product:()=>'AFORCE comes as 20-count hydration stick boxes and 12 fl oz ready-to-drink cans. The flavors are Berry Blast + Dulse, Watermelon Surge + Chlorella, and Soursop Edge + Sea Moss. Full nutrition numbers are still being verified in the app, so I won\u2019t quote them yet.',
 skin:c=>c.skin?'Your SkinIA check is about appearance only, and it\u2019s a sample here. You can open it and compare against your own last check.':'I don\u2019t have access to SkinIA. You can turn it on in Coach Preferences if you\u2019d like me to use it.',
 circle:c=>c.circle?'I can see that you have shared Moments, and nothing private from anyone else. Want to open Circle?':'I don\u2019t have access to your Circle, and that\u2019s fine. You can turn it on in Coach Preferences.',
 phantom:()=>'Phantom Band is a future AFORCE product, so there are no readings from it here. When it\u2019s ready, you\u2019ll choose whether coaches can use it.'};
const NOACCESS={hydrate:'I don\u2019t have access to your hydration right now. You can turn it on in Coach Preferences, or just tell me how it\u2019s going.'};
function styled(t){const s=t.split(/(?<=[.?!])\s+/);if(d.prefs.style==='Direct')return s.slice(0,2).join(' ');if(d.prefs.style==='Executive')return s.slice(0,3).join(' ');if(d.prefs.style==='Motivational')return t+' You\u2019ve got this.';if(d.prefs.style==='Calm')return 'Take your time. '+t;return t}
let ai={name:'Mock coach (on this device)',live:false,
 reply(coach,text,scene){const c=Context.read();let k=scene;let m;
  const ob=!k&&!RX[0][1].test(text)&&!RX[1][1].test(text)&&OB.trigger(text);
  if(ob){const tp=ob==='meeting'?'pre':'breathe',h=HAND[coach]&&HAND[coach][tp];return new Promise(r=>setTimeout(()=>r({text:OB.offer[coach],topic:tp,actions:[{id:'ob',label:'Start One Breath',do:'ob:'+ob},{id:'solo',label:'Go solo',do:'solo:'+ob}],handoff:h?{to:h[0],line:h[1]}:null}),900))}
  if(!k){k='other';for(const[n,rx]of RX){m=text.match(rx);if(m){k=n;break}}}
  let t,act=ACTS[k]||[];
  if(k==='remember'){const ok=Memory.add(m[3]);t=ok?'Got it. I\u2019ll remember that, and so will the rest of your team. You can edit or delete it any time in Coach Preferences.':'Memory is turned off, so I won\u2019t save that. You can turn it on in Coach Preferences.';act=[]}
  else if(SHARED[k])t=SHARED[k](c);
  else{t=(V[k]||V.other)[coach](c);if(t==null)t=NOACCESS[k]||V.other[coach](c);if(!['greet','thanks'].includes(k))t=styled(t)}
  const h=!['crisis','medical'].includes(k)&&HAND[coach]&&HAND[coach][k];
  const delay=700+Math.min(1500,t.length*7);
  return new Promise(r=>setTimeout(()=>r({text:t,topic:k,actions:act.map(a=>({id:a,label:A[a][0],do:A[a][1]})),handoff:h?{to:h[0],line:h[1]}:null}),delay))}};

/* ---------- video and voice providers ---------- */
let video={name:'Portrait simulation',live:false,connect:()=>new Promise((r,j)=>setTimeout(()=>d.sim.fail?j(new Error('offline')):r({ok:true}),1700)),end(){}};
let voices=[];const syn=window.speechSynthesis;const loadV=()=>{try{voices=syn.getVoices().filter(v=>/^en/i.test(v.lang))}catch(e){}};if(syn){loadV();try{syn.addEventListener('voiceschanged',loadV)}catch(e){}}
const M=/daniel|alex|aaron|arthur|fred|david|mark|guy|male\b|reed|eddy|rishi|gordon/i,F=/samantha|karen|moira|tessa|ava|allison|susan|zira|aria|jenny|female|serena|kate|nicky|joelle|google us english/i;
let voice={name:'Device voice (not a founder\u2019s voice)',get ok(){return !!syn},
 speak(cid,text,cb,rate){let done=false;const fin=()=>{if(!done){done=true;cb&&cb()}};const est=Math.max(1800,text.length*62);if(!syn){setTimeout(fin,est);return}
  try{syn.cancel();if(!voices.length)loadV();const c=COACHES[cid],u=new SpeechSynthesisUtterance(text);const f=voices.filter(v=>(c.gender==='m'?M:F).test(v.name)&&!(c.gender==='m'&&/female/i.test(v.name)));const pick=f.length?f[(cid==='b'||cid==='zen')&&f.length>1?1:0]:voices[0];if(pick)u.voice=pick;u.lang='en-US';u.rate=(rate||c.rate)*({Gentle:.94,'High energy':1.06}[d.prefs.tone]||1);u.pitch=c.pitch;u.onend=fin;u.onerror=()=>setTimeout(fin,est);syn.speak(u);setTimeout(fin,est*2+2500)}catch(e){setTimeout(fin,est)}},
 stop(){try{syn&&syn.cancel()}catch(e){}}};

/* ---------- CoachSessionManager ---------- */
const COMMIT={morning:'Complete your morning protocol',day:'Protect twenty minutes for your key moment',pre:'Take a breathing break before your meeting',breathe:'Take one slow minute before the next thing',hydrate:'Review your hydration progress this afternoon',evening:'Choose one thing to improve tomorrow',workout:'Put your next session on the calendar',recovery:'Set a bedtime for tonight',goal:'Write your goal in one sentence'};
const Session={cur:null,
 start(coach,mode,scene){Session.cur={id:id(),coach,mode,scene,state:'connecting',sec:0,log:[],topics:[],hold:false,at:new Date().toISOString()};return Session.cur},
 say(who,t,c){const s=Session.cur;if(!s)return;s.log.push({who,t,c:c||s.coach})},
 topic(k){const s=Session.cur;if(s&&COMMIT[k]&&!s.topics.includes(k))s.topics.push(k)},
 commits:s=>{const o=s.topics.map(k=>COMMIT[k]);return (o.length?o:[COMMIT.hydrate]).slice(0,3)},
 end(){const s=Session.cur;Session.cur=null;voice.stop();video.end();if(s&&s.sec>0){d.sessions.unshift({id:s.id,coach:s.coach,mode:s.mode,sec:s.sec,at:s.at,log:s.log.slice(-40)});d.sessions=d.sessions.slice(0,20)}Store.save();return s}};

window.AFIntel={COACHES,ORDER,Store,Membership,Minutes,Rewards,Consent,SOURCES,Memory,Context,Session,OB,
 get ai(){return ai},get video(){return video},get voice(){return voice},
 use(kind,p){if(kind==='ai')ai=p;else if(kind==='video')video=p;else if(kind==='voice')voice=p;else if(kind==='billing')billing=p;else if(kind==='rewards')rewards=p},
 clone,id};
})();
