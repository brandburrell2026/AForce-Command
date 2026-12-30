import { useState,useEffect } from "react";
import "./intelligence.css";

const tabs=["Overview","Presale","Sales","Market","Competitors","Creators","Listening","Briefings","Ask Grok","Approvals","Settings","Founding 34"];
const money=(x:number)=>x.toLocaleString("en-US",{style:"currency",currency:"USD"});
const date=(x:string)=>new Date(x).toLocaleString("en-US",{timeZone:"America/New_York"});
const stub="order,date,sku,qty,returned,gross,discount,refund,referral\n";
const signals=["Purchase intent 30","Brand fit 20","Audience 15","Commercial 15","Recent 10","Contactable 10"];
const prompts=["Where can we sell 100 boxes this week?","Find running clubs seeking sponsors.","Identify corporate wellness buyers.","Find hydration objections this week.","Which fitness creators should we contact?"];
const next:Record<string,string[]>={Draft:["Pending Review"],"Pending Review":["Approved","Changes Requested","Rejected"],"Changes Requested":["Draft"],Approved:["Draft","Sent"]};
function exportData(rows:any[]){
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:"application/json"}));
  link.download="aforce-research.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function Card({r,save,stages,draft}:any){
  const [v,set]=useState({stage:"Discovered",signals:signals.map(()=>false),qty:0,notes:"",owner:"",follow:"",...r});
  return <article>
    <small>{r.channel} / {r.category} · {r.location} · {r.confidence} confidence · {r.verified?"Reviewed":"Unverified"}</small>
    <h3>{r.title} {r.risk==="high"&&<strong> Review risk</strong>}</h3>
    <p>{r.evidence}</p><p><b>Interpretation</b> {r.implication}</p><p><b>Next</b> {r.action}</p>
    <a href={r.url} target="_blank" rel="noreferrer">Source ↗ {r.published||"Date unknown"}</a> · Found {date(r.discovered)}
    {r.stage&&<p>{r.points}/100 · {r.label} · {r.owner||"Unassigned"} · {r.qty} boxes estimated</p>}
    <details><summary>{r.stage||"Add to pipeline"}</summary>
      <select aria-label="Stage" value={v.stage} onChange={e=>set({...v,stage:e.target.value})}>{stages.map((s:string)=><option key={s}>{s}</option>)}</select>
      {["owner","follow","qty","notes"].map(k=><label key={k}>{k==="qty"?"Estimated boxes":k==="follow"?"Follow up":k}
        <input type={k==="qty"?"number":k==="follow"?"date":"text"} value={v[k]} onChange={e=>set({...v,[k]:k==="qty"?+e.target.value:e.target.value})}/></label>)}
      {signals.map((s,i)=><label key={s}><input type="checkbox" checked={v.signals[i]} onChange={()=>set({...v,signals:v.signals.map((x:boolean,j:number)=>i===j?!x:x)})}/>{s}</label>)}
      <label><input type="checkbox" checked={!!v.verified} onChange={e=>set({...v,verified:e.target.checked})}/>Source checked</label>
      <button onClick={()=>save({op:"lead",id:r.id,stage:v.stage,qty:v.qty,notes:v.notes,owner:v.owner,signals:v.signals,verified:v.verified,follow:v.follow})}>Save prospect</button>
      <button onClick={()=>draft(r.title)}>Prepare outreach</button>
    </details>
  </article>
}
type ReservationReport={
  counts:{Berry:number;Watermelon:number;Soursop:number};
  requests:number;boxes:number;inventory:number;goal:number;remaining:number;
  valueUSD:number;checkedAt:string;testCount:number;excluded:number;invalid:number;
};
function ReservationPanel(){
  const [report,setReport]=useState<ReservationReport>();
  const [failure,setFailure]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let stopped=false,loading=false;
    const controller=new AbortController();
    async function refresh(){
      if(document.hidden || loading || stopped)return;
      loading=true;
      try{
        const res=await fetch("/api/admin/command-center/intelligence/reservations",{
          credentials:"include",cache:"no-store",headers:{"X-Command-Intent":"founder"},
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(25000)])
        });
        if(!res.ok)throw Error();
        const data=await res.json();
        if(!data?.counts || !Number.isInteger(data.boxes) || !data.goal)throw Error();
        if(!stopped){setReport(data);setFailure(false)}
      }catch{if(!stopped){setFailure(true);setReport(undefined)}}
      finally{loading=false}
    }
    void refresh();
    const timer=window.setInterval(refresh,30000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{stopped=true;controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh)};
  },[retry]);
  const r=report;
  return <article aria-label="First Release reservations">
    <h3>First Release · Unpaid reservations</h3>
    <p>Shopify Forms · Checks every 30 seconds while open. <button type="button" onClick={()=>setRetry(n=>n+1)}>Refresh reservations</button></p>
    {!r ? <p role="status">{failure?"Reservation data unavailable. Check Shopify access.":"Checking reservations…"}</p> : <>
      <div className="tiles">{Object.entries({
        "Berry Blast":r.counts.Berry,"Watermelon Surge":r.counts.Watermelon,"Soursop Edge":r.counts.Soursop,
        "Boxes reserved":r.boxes,"Unpaid value":money(r.valueUSD)
      }).map(([label,value])=><article key={label}><small>{label}</small><h3>{value}</h3></article>)}</div>
      <p><strong>{r.boxes.toLocaleString()} / {r.goal.toLocaleString()} boxes</strong> · {(100*r.boxes/r.goal).toFixed(2)}% of goal · {r.remaining.toLocaleString()} to go</p>
      <progress aria-label="Unpaid reservations toward 90% goal" max={r.goal} value={Math.min(r.goal,r.boxes)}/>
      <p>{(100*r.boxes/r.inventory).toFixed(2)}% of {r.inventory.toLocaleString()} planned boxes · 90% target · $70 per box</p>
      <small>{r.requests} requests · {r.testCount} tests excluded · {r.excluded} other exclusions · Checked {date(r.checkedAt)} ET</small>
      {r.invalid>0&&<p role="alert">{r.invalid} unrecognized submissions omitted. Review the source before reporting totals.</p>}
      {r.boxes>r.inventory&&<p role="alert">Requests exceed planned inventory.</p>}
    </>}
    <p><a href="https://admin.shopify.com/store/paqmdv-5u/content/metaobjects/read-only/entries/app--6171699--shopify-forms1336100" target="_blank" rel="noreferrer">Review Shopify submissions</a></p>
  </article>
}

export default function Intelligence(){
  const [data,setData]=useState<any>(),[tab,go]=useState("Overview"),[busy,wait]=useState(false),[error,fail]=useState("");
  const [cfg,edit]=useState<any>(),[csv,input]=useState(stub),[q,ask]=useState(""),[filter,find]=useState("");
  const [valueMin,setMin]=useState(0),[table,showTable]=useState(false);
  const [body,compose]=useState(""),[board,toggle]=useState(false),[min,limit]=useState(0);
  const [n,num]=useState(34),[own,buy]=useState(3),[refer,sell]=useState(3);
  async function run(payload?:any){
    wait(true);fail("");
    try{
      const res=await fetch("/api/admin/command-center/intelligence",{method:payload?"POST":"GET",credentials:"include",cache:"no-store",
        headers:{"Content-Type":"application/json","X-Command-Intent":"founder"},body:JSON.stringify(payload)});
      const x=await res.json();
      if(!res.ok)throw Error(x.error||"Founder access required");
      setData(x);edit(x.c);
      if(payload?.op==="csv")input(stub);
      if(payload?.op==="draft")compose("");
    }catch(e){fail(e instanceof Error?e.message:"Unable to refresh")}
    finally{wait(false)}
  }
  useEffect(()=>{void run()},[]);
  if(!data)return <section className="afi">{error||"Loading founder intelligence…"}{error&&<button onClick={()=>run()}>Retry</button>}</section>;
  const {c,sales:s,usage:u,findings,leads,scans,investors}=data;
  const goal=Math.ceil(c.inventory*c.target/100);
  const active=leads.filter((l:any)=>!["Lost","Archived","Converted"].includes(l.stage));
  const matches=(l:any)=>[l.title,l.category,l.location,l.owner,l.stage,l.published,l.updated].join(" ").toLowerCase().includes(filter.toLowerCase());
  const cards=(rows:any[])=>rows.length?rows.map(r=><Card key={r.id+r.updated} r={r} stages={data.stages} save={run} draft={draft}/>):<p>No matching records.</p>;
  function draft(name:string){
    compose("Hi "+name+",\n\nJulius and I are introducing The First Collection from AForce Hydration. Would you like to explore it together?\n\nBerry Blast + Dulse, Watermelon Surge + Chlorella and Soursop Edge + Sea Moss. Each box includes 20 sticks at "+money(c.price)+". The three-flavor collection is "+money(c.price*3)+".\n\nPresale opens "+c.launch+". Planned shipping "+c.ship+".\n\nBrandon Burrell\nPerformance Is Non-Negotiable™");
    go("Approvals");
  }
  const rows=leads.filter((l:any)=>matches(l)&&l.points>=min&&l.qty*c.price>=valueMin).sort((a:any,b:any)=>b.points-a.points);
  const scan=data.channels.includes(tab)?tab:"Sales";
  const kpis=(items:any)=> <div className="tiles">{Object.entries(items).map(([k,v])=><article key={k}><small>{k}</small><h3>{String(v??"—")}</h3></article>)}</div>;
  const days=(d:string)=>Math.round((Date.parse(d)-Date.parse(data.day))/86400000);
  const pct=Math.max(u.spent/u.daily,u.month/u.monthly);
  return <section className="afi">
    <small>FOUNDER COMMAND / {data.day} · ET</small>
    <h1>AFORCE INTELLIGENCE™</h1>
    <p>Grok · {data.status} {data.health&&" · Last attempt "+date(data.health.at)} <button disabled={busy} onClick={()=>run()}>Refresh</button></p>
    {pct>=.75&&<strong>Budget warning · {pct>=.9?"90% or more":"75% or more"} used</strong>}
    <nav>{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{go(t);find("")}}>{t}</button>)}</nav>
    {error&&<p role="alert">{error}</p>}
    {busy&&<p role="status">Working…</p>}
    <fieldset disabled={busy}>
    <h2>{tab==="Presale"?"The First Collection":tab}</h2>
    {!c.verified&&<p>Planning assumptions · Verify dates, price, inventory and SKUs in Settings.</p>}
    {["Overview","Presale"].includes(tab)&&<>
      <ReservationPanel/>
      {kpis({"Net sales":s?money(s.net/100):null,"Boxes sold":s?.boxes,"Sell-through":s?s.percent.toFixed(1)+"%":null,"Inventory left":s?.remaining})}
      <article><b>{c.target}% goal · {goal.toLocaleString()} boxes · {money(goal*c.price)} gross at list price</b>
      <progress aria-label="Inventory sold" max={c.inventory} value={s?.boxes??0}/>
      {s?<p>{data.source} · Last sync {date(data.sync)} ET</p>:<p>Sales data unavailable. Connect Shopify or import orders.</p>}
      {[10,25,50,75,90,100].map(m=><span key={m}>{m}% · {Math.ceil(m*c.inventory/100)}　</span>)}</article>
    </>}
    {tab==="Overview"&&<>
      {kpis({"Qualified open":active.filter((x:any)=>x.points>=60).length,"Est. pipeline":money(active.reduce((t:number,l:any)=>t+l.qty*c.price,0)),"Pending review":data.drafts.filter((x:any)=>x.stage==="Pending Review").length,
      "Brand mentions":findings.filter((x:any)=>x.channel==="Listening").length,"Creator leads":findings.filter((x:any)=>x.channel==="Creators").length,"Competitor alerts":findings.filter((x:any)=>x.channel==="Competitors").length})}
      <button onClick={()=>run({op:"scan",channel:"Sales"})}>Run sales intelligence scan</button>
      <h3>Latest executive briefing</h3><pre>{data.briefs[0]?.body||"No briefing generated."}</pre>
      <h3>Risk alerts</h3>{cards(findings.filter((f:any)=>f.risk==="high").slice(0,3))}
      <h3>Priority actions</h3>{cards(rows.filter((x:any)=>active.includes(x)).slice(0,5))}
      <h3>Recent intelligence</h3>{cards(findings.slice(0,4))}
    </>}
    {tab==="Presale"&&<>
      <p>Gross target {money(goal*c.price)} · Sellout {money(c.inventory*c.price)} · {s?Math.max(0,goal-s.boxes)+" boxes to target":"Awaiting sales data"}</p>
      <p>Presale {c.launch} · {days(c.launch)>0?days(c.launch)+" days to launch":"Launch date reached"} / Planned shipping {c.ship} · {days(c.ship)} days</p>
      {s&&kpis({"Orders":s.orders,Gross:money(s.gross/100),Discounts:money(s.discount/100),Refunds:money(s.refund/100),"Net per active order":s.orders?money(s.net/100/s.orders):null,"Boxes per order":s.orders?(s.boxes/s.orders).toFixed(2):null,"Boxes/day":s.velocity.toFixed(1),"Needed/day":s.needed,Berry:s.units[0],Watermelon:s.units[1],Soursop:s.units[2],Collections:s.units[3]})}
      <article><h3>Reconcile orders</h3>
      <button disabled={!data.shop||!c.verified} onClick={()=>run({op:"sync"})}>{data.shop?"Sync Shopify":"Shopify connection required"}</button>
      <p>USD · one row per order and SKU. Use total line dollars, cumulative returns and refunds. Matching rows replace previous values. Use collection SKU alone for bundled units.</p>
      <input aria-label="CSV" type="file" accept=".csv" onChange={async e=>{const f=e.target.files?.[0];if(f)input(await f.text())}}/>
      <textarea aria-label="Manual orders" value={csv} onChange={e=>input(e.target.value)}/>
      <button disabled={!c.verified||csv===stub||new Blob([JSON.stringify({csv})]).size>63000} onClick={()=>run({op:"csv",csv})}>Import rows</button> · 63 KB per batch</article>
    </>}
    {data.channels.includes(tab)&&<>
      {tab==="Ask Grok"&&<><p>Public business questions only. Do not include customer, investor or personal data.</p>
      {prompts.map(p=><button key={p} onClick={()=>ask(p)}>{p}</button>)}
      <textarea aria-label="Public question" value={q} maxLength={600} onChange={e=>ask(e.target.value)}/></>}
      <button disabled={tab==="Ask Grok"&&!q.trim()} onClick={()=>run({op:"scan",channel:scan,question:tab==="Ask Grok"?q:""})}>Run {scan} scan</button>
      <button onClick={()=>exportData(scans.filter((x:any)=>x.channel===scan))}>Export history</button>
      <p>Web and X · partial coverage. Findings require source review.</p>
      <input placeholder="Search name, category, date, city or owner" value={filter} onChange={e=>find(e.target.value)}/>
      {tab==="Sales"&&<><h3>Pipeline</h3><label>Minimum score<input type="number" value={min} onChange={e=>limit(+e.target.value)}/></label>
      <label>Minimum estimated value<input type="number" min={0} value={valueMin} onChange={e=>setMin(+e.target.value)}/></label>
      <button onClick={()=>showTable(!table)}>Toggle table</button>
      {table&&<div style={{overflowX:"auto"}}><table><thead><tr>{["Name","Stage","Score","Estimate","Owner","Follow up"].map(x=><th key={x}>{x}</th>)}</tr></thead>
      <tbody>{rows.map((l:any)=><tr key={l.id}><td>{l.title}</td><td>{l.stage}</td><td>{l.points}</td><td>{money(l.qty*c.price)}</td><td>{l.owner}</td><td>{l.follow}</td></tr>)}</tbody></table></div>}
      <button onClick={()=>toggle(!board)}>{board?"List":"Kanban"}</button>
      {board?<div className="board">{data.stages.map((stage:string)=><div key={stage}><h3>{stage}</h3>{cards(rows.filter((l:any)=>l.stage===stage))}</div>)}</div>:cards(rows)}
      <h3>Discovered prospects</h3></>}
      {cards(findings.filter((x:any)=>x.channel===tab&&matches(x)))}
      <h3>Scan history</h3>{scans.filter((x:any)=>x.channel===scan).map((x:any)=><details key={x.id}><summary>{date(x.updated)} {x.question} · {x.results.length} results</summary>
        {x.results.map((r:any,i:number)=><p key={i}><a href={r.url} rel="noreferrer" target="_blank">{r.title}</a> {r.evidence} {r.action}</p>)}</details>)}
    </>}
    {tab==="Briefings"&&<><button onClick={()=>run({op:"brief"})}>Prepare briefing</button>
      {data.briefs.map((b:any)=><article key={b.id}><h3>{b.title} · {date(b.updated)}</h3><pre>{b.body}</pre></article>)}</>}
    {tab==="Founding 34"&&<>
      <p>Scenario only · {n} investors × {own+refer} boxes · {money(n*(own+refer)*c.price)} gross</p>
      <label>Investors<input type="number" min={0} max={34} value={n} onChange={e=>num(+e.target.value)}/></label>
      <label>Personal boxes<input type="number" min={0} value={own} onChange={e=>buy(+e.target.value)}/></label>
      <label>Referred boxes<input type="number" min={0} value={refer} onChange={e=>sell(+e.target.value)}/></label>
      {[0,3,10].map(i=><button key={i} onClick={()=>{num(34);buy(3);sell(i)}}>3 + {i} · {money(34*(3+i)*c.price)}</button>)}
      <p>Use F01–F34 for referrals and F01-SELF through F34-SELF for personal purchases. No identities enter research.</p>
      {kpis(Object.fromEntries(["Invited","Contacted","Participating"].map(k=>[k,investors.filter((x:any)=>x.stage===k).length])))}
      <button onClick={()=>{draft("[investor name]");compose(x=>x+"\n\nIf you enjoy the collection, would you introduce us to two people who might also want to try it?")}}>Prepare invitation</button>
      {Array.from({length:34},(_,i)=>{
        const id="F"+String(i+1).padStart(2,"0"),r=investors.find((x:any)=>x.id===id);
        return <form key={id+(r?.updated??"")} onSubmit={e=>{e.preventDefault();run({op:"investor",id,...Object.fromEntries(new FormData(e.currentTarget))})}}>
          <b>{id}</b> · Personal {s?s.referrals[id+"-SELF"]??0:"—"} · Referred {s?s.referrals[id]??0:"—"}
          {s&&money(((s.referralRevenue[id]??0)+(s.referralRevenue[id+"-SELF"]??0))/100)}
          {c.landing&&<a target="_blank" rel="noreferrer" href={c.landing+(c.landing.includes("?")?"&":"?")+"utm_source=founding34&utm_content="+id}>Referral link ↗</a>}
          <select name="stage" aria-label={id+" status"} defaultValue={r?.stage||""} required><option value="">Unassigned</option><option>Invited</option><option>Contacted</option><option>Participating</option></select>
          <input aria-label="Follow up" type="date" name="follow" defaultValue={r?.follow}/><button>Save</button>
        </form>
      })}
    </>}
    {tab==="Approvals"&&<>
      <p>Internal drafts only. No email or social delivery.</p>
      {["Customer","Corporate buyer","Gym owner","Running club","Creator","Athlete","Retail buyer","Partner"].map((t,i)=><button key={t} onClick={()=>{draft("[name]");compose(x=>x.replace("Would you like to explore it together?",["May I share the reservation link?","Could we put together a collection for your team?","Could we discuss a sampling day at your gym?","Could we join one of your upcoming runs?","Would you be interested in tasting all three flavors?","Would you like to try the collection at your next training session?","Could we schedule a brief assortment review?","Would you be open to a joint tasting?"][i]!))}}>{t}</button>)}
      <textarea aria-label="New outreach" value={body} onChange={e=>compose(e.target.value)}/>
      <button disabled={!body.trim()||!c.verified} onClick={()=>run({op:"draft",body,stage:"Draft"})}>Save draft</button>
      {data.drafts.map((r:any)=><article key={r.id+r.updated}><h3>{r.stage}</h3>
      <form onSubmit={e=>{e.preventDefault();const stage=((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement).value;
        run({op:"draft",id:r.id,stage,...Object.fromEntries(new FormData(e.currentTarget))})}}>
        <textarea aria-label="Draft text" name="body" readOnly={r.stage!=="Draft"} defaultValue={r.body}/>
        {r.stage==="Approved"&&<input name="receipt" placeholder="Manual delivery record"/>}
        {r.receipt}{next[r.stage]?.map(t=><button value={t} key={t}>{t==="Sent"?"Record external delivery":t}</button>)}
      </form></article>)}</>}
    {tab==="Settings"&&<>
      {kpis({"Daily":money(u.spent)+" / "+money(u.daily),"Monthly":money(u.month)+" / "+money(u.monthly),"Remaining":money(u.monthly-u.month),"Projected":money(u.projected),"Requests today":u.today,"This month":u.count,"Input tokens":u.input,"Output tokens":u.output,"Search calls":u.searches})}
      {u.byFeature.map((x:any)=><span key={x.channel}>{x.channel} {money(x.cost)}　</span>)}
      <h3>Campaign settings</h3>
      <label>Presale landing URL (optional)<input type="url" value={cfg.landing} onChange={e=>edit({...cfg,landing:e.target.value,verified:false})}/></label>
      {["price","inventory","target","launch","ship","deadline"].map(k=>{
        const isNum=typeof cfg[k]==="number";
        return <label key={k}>{k}<input type={isNum?"number":"date"} value={cfg[k]} onChange={e=>edit({...cfg,[k]:isNum?+e.target.value:e.target.value,verified:false})}/></label>
      })}
      {["Berry","Watermelon","Soursop","Collection"].map((k,i)=><label key={k}>{k} SKU<input value={cfg.skus[i]} onChange={e=>edit({...cfg,skus:cfg.skus.map((s:string,j:number)=>i===j?e.target.value:s),verified:false})}/></label>)}
      {["competitors","mentions"].map(k=><label key={k}>{k} · public terms only<textarea value={cfg[k]} maxLength={500} onChange={e=>edit({...cfg,[k]:e.target.value})}/></label>)}
      <label><input type="checkbox" checked={cfg.verified} onChange={e=>edit({...cfg,verified:e.target.checked})}/>I verified dates, inventory, price and all four SKUs</label>
      <button onClick={()=>run({op:"settings",c:cfg})}>Save configuration</button>
      <details><summary>Remove stored research or drafts</summary>
      {Object.entries({lead:leads,finding:findings,scan:scans,draft:data.drafts,brief:data.briefs,investor:investors}).map(([kind,list])=><details key={kind}><summary>{kind}</summary>
      {list.map((r:any)=><p key={r.id}>{r.title||r.question||r.body?.slice(0,60)||r.id} · {date(r.updated)}
      <button onClick={()=>{if(window.confirm("Permanently remove this "+kind+" record? Separate copies remain until removed."))run({op:"remove",kind,id:r.id,confirm:true})}}>Remove</button></p>)}</details>)}</details>
      <h3>Recent actions</h3>{data.audit.map((r:any)=><p key={r.id}>{date(r.updated)} · {r.actor} · {r.action} {r.stage}</p>)}
    </>}
    </fieldset>
  </section>
}
