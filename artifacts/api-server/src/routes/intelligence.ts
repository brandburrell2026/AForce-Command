import { loadFirstRelease } from "../lib/firstRelease";
import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { pool } from "@workspace/db";
import { createHash, randomUUID } from "node:crypto";
import { requireFounder } from "../middlewares/requireFounder";
import { defaults, reconcile, check, clock, allowed, settings, score, stages, transition, metrics, parseSales, validDate, type Line } from "../lib/presale";
import { decode, promptFor, research, shopify, shopReady, channels } from "../lib/intelligenceProviders";

const env=process.env;
const router:IRouter=Router();
let pending: ReturnType<typeof loadFirstRelease> | undefined;
router.get("/admin/command-center/first-release",requireFounder,async (_req,res)=>{
  res.set("Cache-Control","private, no-store");
  if(!shopReady()){ res.status(503).json({error:"Shopify configuration required"}); return; }
  try{
    pending ??= loadFirstRelease().finally(()=>{pending=undefined});
    res.json(await pending);
  }catch{res.status(503).json({error:"Shopify data incomplete. Check access, pagination and refunds."});}
});
const path="/admin/command-center/intelligence";
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
const zone=()=>env.INTELLIGENCE_TIMEZONE||"America/New_York";
const now=()=>clock(new Date(),zone());
const configured=()=>env.XAI_ENABLED==="true"&&!!env.XAI_API_KEY&&!!env.XAI_MODEL;
const daily=Number(env.XAI_DAILY_BUDGET_USD??5);
const monthly=Number(env.XAI_MONTHLY_BUDGET_USD??100);
const reserve=Number(env.XAI_REQUEST_RESERVE_USD??1);
type Tx={query:(sql:string,values?:any[])=>Promise<{rows:any[]}>};
async function transaction<T>(fn:(db:Tx)=>Promise<T>){
  const db=await pool.connect();
  try{
    await db.query("BEGIN");
    await db.query("SELECT pg_advisory_xact_lock(75281228)");
    const result=await fn(db);
    await db.query("COMMIT");
    return result;
  }catch(e){await db.query("ROLLBACK");throw e}
  finally{db.release()}
}
async function put(db:Tx,kind:string,id:string,body:unknown){
  await db.query("INSERT INTO founder_intelligence(kind,id,body) VALUES($1,$2,$3::jsonb) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body,updated_at=now()",[kind,id,JSON.stringify(body)]);
}
async function get(db:Tx,kind:string,id="current"){
  return (await db.query("SELECT body FROM founder_intelligence WHERE kind=$1 AND id=$2",[kind,id])).rows[0]?.body;
}
async function list(db:Tx,kind:string,limit=500){
  return (await db.query("SELECT body,id,updated_at FROM founder_intelligence WHERE kind=$1 ORDER BY updated_at DESC LIMIT $2",[kind,limit])).rows.map(r=>({...r.body,id:r.id,updated:r.updated_at}));
}
async function budget(db:Tx){
  const {day}=now();
  const usage=(await db.query("SELECT body FROM founder_intelligence WHERE kind='usage' AND body->>'day' LIKE $1",[day.slice(0,7)+"%"])).rows.map(r=>r.body);
  const today=usage.filter(u=>u.day===day);
  const sum=(rows:any[],k="cost")=>rows.reduce((s,u)=>s+Number(u[k]??0),0);
  const month=sum(usage),spent=sum(today);
  const available=allowed(spent,month,reserve,daily,monthly);
  const byFeature=channels.map(channel=>({channel,cost:sum(usage.filter(u=>u.channel===channel))}));
  return {daily,monthly,reserve,available,spent,month,count:usage.length,today:today.length,
    input:sum(usage,"input"),output:sum(usage,"output"),searches:sum(usage,"searches"),byFeature,
    projected:month*new Date(Date.UTC(+day.slice(0,4),+day.slice(5,7),0)).getUTCDate()/Number(day.slice(-2))};
}
async function scan(channel:string,question:string,actor:string){
  check(configured(),"Configure xAI first");
  check(channels.includes(channel)&&typeof question==="string"&&question.length<=600&&!/@|\d{7,}|sk-|xai-/i.test(question),"Public research only");
  const id=randomUUID();
  const request=await transaction(async db=>{
    const c=(await get(db,"config"))??defaults;
    const prompt=promptFor(channel,c,question);
    const key=digest(prompt);
    const recent=await db.query("SELECT body FROM founder_intelligence WHERE kind='usage' AND updated_at>now()-interval '15 minutes'");
    check(!recent.rows.some(r=>r.body.key===key),"Recent or pending scan. See history.");
    check(recent.rows.length<10 && !recent.rows.some(r=>r.body.state==="pending"),"Scan busy or rate limited");
    check((await budget(db)).available,"Budget paused");
    const usage={key,channel,actor,day:now().day,cost:reserve,state:"pending"};
    await put(db,"usage",id,usage);
    return {usage,prompt};
  });
  let payload:any;
  try{
    payload=await research(request.prompt);
    const rows=decode(payload);
    await transaction(async db=>{
      for(const item of rows){
        const key=digest(channel+item.url+item.title.toLowerCase());
        const prior=await get(db,"finding",key);
        await put(db,"finding",key,{...item,channel,discovered:prior?.discovered??new Date().toISOString(),verified:false,scan:id});
      }
      await put(db,"scan",id,{channel,question,results:rows,coverage:"Web and X requested. Partial coverage, verify all sources."});
      await put(db,"health","current",{ok:true,at:new Date().toISOString()});
    });
  }catch{
    await transaction(db=>put(db,"health","current",{ok:false,at:new Date().toISOString()}));
    throw Error("Scan failed");
  }finally{
    const u=payload?.usage;
    const cost=Number(u?.cost_in_usd_ticks)/1e10;
    await transaction(db=>put(db,"usage",id,{...request.usage,state:payload?"returned":"unknown",
      cost:cost>0&&Number.isFinite(cost)?cost:reserve,input:u?.input_tokens,output:u?.output_tokens,
      searches:payload?.output?.filter?.((o:any)=>/search_call/.test(o.type)).length}));
  }
}
async function snapshot(db:Tx){
  const c:typeof defaults=(await get(db,"config"))??defaults;
  const sales=await get(db,"sales");
  const usage=await budget(db),health=await get(db,"health");
  const status=!configured()?"Configuration required":!usage.available?"Budget paused":!health?"Unverified":health.ok?"Connected":"Temporarily unavailable";
  return {c,usage,health,status,shop:shopReady(),sync:sales?.sync,source:sales?.source,day:now().day,
    sales:sales?metrics(sales.lines,c,now().day):null,findings:await list(db,"finding"),
    leads:await list(db,"lead",3000),drafts:await list(db,"draft"),scans:await list(db,"scan",30),
    briefs:await list(db,"brief",60),investors:await list(db,"investor"),audit:await list(db,"audit",50),channels,stages};
}
const slots:Record<string,string>={"7":"Morning intelligence","12":"Midday sales","17":"Presale review","21":"Executive summary"};
async function brief(db:Tx,id:string,title:string){
  if(await get(db,"brief",id))return;
  const s=await snapshot(db);
  const ranked=s.leads.filter(l=>!["Lost","Converted","Archived"].includes(l.stage)).sort((a,b)=>b.points-a.points).slice(0,10);
  const sections=["Market","Competitors","Creators","Listening"].map(k=>k+"\n"+(s.findings.filter(f=>f.channel===k).slice(0,3).map(f=>f.title+" — "+f.evidence+" "+f.url).join("\n")||"No findings"));
  await put(db,"brief",id,{title,body:["Brandon & Julius • "+s.day,
    s.sales?s.sales.boxes+" boxes of "+s.sales.goal+" target • net $"+(s.sales.net/100).toFixed(2)+" • "+s.sales.remaining+" remaining":"Sales feed unavailable",
    "Top prospects (estimated)",...ranked.map(l=>l.title+" • "+l.points+"/100 • $"+l.qty*s.c.price+" • "+l.url),
    ...sections,"Risks for review",...s.findings.filter(f=>f.risk==="high").slice(0,5).map(f=>f.title+" "+f.url),
    "Priority actions",...ranked.slice(0,5).map(l=>[l.owner||"Unassigned",l.follow||"No deadline",l.action,l.evidence].join(" • "))].join("\n\n")});
}
function str(x:unknown,max=300){
  check(typeof x==="string"&&x.length<=max);
  return x.trim();
}
async function change(db:Tx,b:any,actor:string,sync?:{cfg:typeof defaults,lines:Line[],previous?:string}){
  const c:typeof defaults=await get(db,"config")??defaults;
  const id=str(b.id??"",100);
  const sales=await get(db,"sales");
  switch(b.op){
    case "settings":{
      const cfg=settings(b.c);
      check(!sales||JSON.stringify([cfg.launch,cfg.skus])===JSON.stringify([c.launch,c.skus]),"Cannot remap imported orders");
      await put(db,"config","current",cfg);break;
    }
    case "sync":case "csv":{
      if(sync)check(JSON.stringify(sync.cfg)===JSON.stringify(c)&&sync.previous===sales?.sync,"Refresh and retry");
      const incoming=sync?sync.lines:parseSales(b.csv,c);
      if(sync){
        const ids=new Set(incoming.map(l=>l.id));
        check((sales?.shopIds??[]).every((id:string)=>ids.has(id)),"Shopify history incomplete. Review prior orders before syncing.");
      }
      const lines=reconcile(sales?.lines??[],incoming,Boolean(sync));
      metrics(lines,c,now().day);
      await put(db,"sales","current",{lines,shopIds:sync?incoming.map(l=>l.id):(sales?.shopIds??[]),source:sync?"Shopify":"CSV / manual",sync:new Date().toISOString()});
      break;
    }
    case "lead":{
      const existing=await get(db,"lead",id);
      const f=existing??await get(db,"finding",id);
      check(f&&id&&stages.includes(b.stage)&&Number.isInteger(b.qty)&&b.qty>=0&&b.qty<=1000000);
      const follow=str(b.follow);
      check(!follow||validDate(follow));
      const key=digest(f.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu,""));
      if(!existing){
        const match=await db.query("SELECT id FROM founder_intelligence WHERE kind='lead' AND (id=$1 OR body->>'url'=$2) LIMIT 1",[key,f.url]);
        check(!match.rows.length,"Already in pipeline");
      }
      const owner=str(b.owner,80),notes=str(b.notes,2000);
      await put(db,"lead",key,{...f,qty:b.qty,owner,notes,follow,stage:b.stage,verified:b.verified===true,
        signals:b.signals,...score(b.signals)});
      break;
    }
    case "investor":{
      check((!b.follow||validDate(b.follow))&&/^F(0[1-9]|[12]\d|3[0-4])$/.test(id)&&["Invited","Contacted","Participating"].includes(b.stage));
      await put(db,"investor",id,{stage:b.stage,follow:str(b.follow,10)});break;
    }
    case "draft":{
      const old=await get(db,"draft",id);
      const body=str(b.body,4000),receipt=str(b.receipt??"",200);
      check(body&&c.verified,"Verify campaign settings first");
      if(old){
        transition(old.stage,b.stage,receipt);
        check(old.stage==="Draft"||old.body===body);
      }else check(!id&&b.stage==="Draft");
      await put(db,"draft",id||randomUUID(),{body,stage:b.stage,receipt,actor});
      break;
    }
    case "remove":{
      check(["lead","scan","finding","draft","investor","brief"].includes(b.kind)&&id&&b.confirm===true);
      await db.query("DELETE FROM founder_intelligence WHERE kind=$1 AND id=$2",[b.kind,id]);break;
    }
    case "brief":await brief(db,randomUUID(),"Founder briefing");break;
    default:throw new RangeError("Unknown action");
  }
  await put(db,"audit",randomUUID(),{actor,action:b.op,id,stage:b.stage?str(b.stage,60):undefined});
}

router.all(path,requireFounder,async(req,res)=>{
  res.set("Cache-Control","private, no-store");
  try{
    const actor=process.env.CLERK_SECRET_KEY?getAuth(req).userId:null;
    if(!actor){res.sendStatus(403);return}
    if(req.method==="POST"){
      if(!req.is("application/json")||req.get("X-Command-Intent")!=="founder"||
        req.get("sec-fetch-site")==="cross-site"){res.sendStatus(403);return}
      const b=req.body;
      check(b&&typeof b.op==="string");
      if(b.op==="scan")await scan(b.channel,b.question??"",actor);
      else if(b.op==="sync"){
        const cfg=await get(pool,"config");
        check(cfg,"Verify settings");
        const previous=(await get(pool,"sales"))?.sync;
        const lines=await shopify(cfg);
        await transaction(db=>change(db,b,actor,{cfg,lines,previous}));
      }else await transaction(db=>change(db,b,actor));
    }else if(req.method!=="GET"){res.sendStatus(405);return}
    res.json(await transaction(snapshot));
  }catch(e){
    if(e instanceof RangeError){res.status(422).json({error:e.message});return}
    res.status(503).json({error:"Intelligence unavailable. Check migration, provider status and configuration."});
  }
});
async function monitor(){
  const {day,hour}=now();
  const title=slots[hour];
  if(title)await transaction(db=>brief(db,day+"-"+hour,title));
  if(env.INTELLIGENCE_MONITOR_ENABLED!=="true"||!configured())return;
  const channel=({6:"Sales",9:"Market",11:"Competitors",14:"Creators",16:"Listening"} as Record<number,string>)[hour];
  if(!channel)return;
  const key=day+"-"+hour;
  const run=await transaction(async db=>{
    if(await get(db,"job",key)||!(await budget(db)).available)return false;
    await put(db,"job",key,{channel});
    return true;
  });
  if(run)await scan(channel,"","scheduler");
}
if(env.INTELLIGENCE_SCHEDULES_ENABLED==="true"){
  setInterval(()=>void monitor().catch(()=>console.warn("Intelligence job unavailable")),60000).unref();
}
export default router;
