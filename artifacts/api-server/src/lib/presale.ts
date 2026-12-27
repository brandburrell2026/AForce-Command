export const flavors = ["Berry", "Watermelon", "Soursop", "Collection"];
export const defaults = {
  inventory:2075, price:70, target:90, launch:"2026-12-28", ship:"2027-02-28",
  deadline:"", landing:"", skus:["","","",""], verified:false,
  competitors:"Liquid I.V., LMNT, AG1, PRIME, Gatorade, BODYARMOR, Bloom Nutrition, Waterboy, Cure Hydration, Nuun, DripDrop, Skratch Labs, Pedialyte, Ultima Replenisher",
  mentions:"AFORCE, AForce Hydration, AForce OS, Alkaline Force, Berry Blast + Dulse, Watermelon Surge + Chlorella, Soursop Edge + Sea Moss"
};
export function check(value:unknown, message="Invalid input"): asserts value {
  if(!value) throw new RangeError(message);
}
export function validDate(s:string){
  return typeof s==="string" && /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
}
export function settings(x:typeof defaults){
  check(x && (x.landing===""||publicSource(x.landing)) && Number.isSafeInteger(x.inventory) && x.inventory>0 && x.inventory<=10000000 &&
    Number.isInteger(x.target)&& x.target>0 && x.target<=100 &&
    Number.isSafeInteger(x.price)&&x.price>0&&x.price<10000 &&
    validDate(x.launch)&&validDate(x.ship)&&x.launch<=x.ship &&
    (x.deadline===""||validDate(x.deadline)&&x.deadline>=x.launch&&x.deadline<=x.ship) &&
    Array.isArray(x.skus)&&x.skus.length===4&&new Set(x.skus).size===4&&
    x.skus.every(s=>/^[A-Za-z0-9._-]{1,60}$/.test(s))&&typeof x.verified==="boolean" &&
    [x.competitors,x.mentions].every(s=>typeof s==="string"&&s.length<=500));
  return Object.fromEntries(Object.keys(defaults).map(k=>[k,x[k as keyof typeof defaults]])) as typeof defaults;
}
export const header="order,date,sku,qty,returned,gross,discount,refund,referral";
export type Line={id:string,order:string,date:string,sku:string,qty:number,returned:number,gross:number,discount:number,refund:number,referral:string};
export function parseSales(csv:string,cfg:typeof defaults){
  check(cfg.verified,"Verify campaign and SKU mapping first");
  check(typeof csv==="string"&&csv.length<=800000);
  const rows=csv.trim().split(/\r?\n/);
  check(rows.shift()===header && rows.length>0 && rows.length<=5000,"Check header and row count");
  const seen=new Set<string>();
  return rows.map((row,i):Line=>{
    const fields=row.split(",");
    const [order="",date="",sku="",q="",r="",g="",d="",f="",referral=""]=fields;
    const id=order+":"+sku;
    check(fields.length===9 && /^[A-Za-z0-9_-]{1,64}$/.test(order) &&
      validDate(date)&&date>=cfg.launch&&date<=cfg.ship&&cfg.skus.includes(sku)&&
      [q,r].every(n=>/^\d{1,6}$/.test(n))&&+q>0&&+r<=+q&&
      [g,d,f].every(n=>/^\d{1,8}(\.\d\d?)?$/.test(n))&&
      /^[A-Za-z0-9_-]{0,50}$/.test(referral)&&!seen.has(id),"Check row "+(i+2));
    seen.add(id);
    const gross=Math.round(+g*100),discount=Math.round(+d*100),refund=Math.round(+f*100);
    check(discount+refund<=gross,"Discount and refund exceed gross");
    return {id,order,date,sku,qty:+q,returned:+r,gross,discount,refund,referral};
  });
}
export function metrics(lines:Line[],c:typeof defaults,today:string){
  const referralRevenue:Record<string,number>=Object.create(null);
  const units=[0,0,0,0], orders=new Set<string>(), referrals:Record<string,number>=Object.create(null);
  let gross=0,discount=0,refund=0,boxes=0;
  for(const l of lines){
    const i=c.skus.indexOf(l.sku);
    check(i>=0 && l.date<=today,"Unmapped SKU or future order");
    const n=l.qty-l.returned, count=n*(i===3?3:1);
    units[i]=(units[i]??0)+n;
    boxes+=count;
    if(n) orders.add(l.order);
    gross+=l.gross; discount+=l.discount; refund+=l.refund;
    if(l.referral) referralRevenue[l.referral]=(referralRevenue[l.referral]??0)+l.gross-l.discount-l.refund;
    if(l.referral) referrals[l.referral]=(referrals[l.referral]??0)+count;
  }
  const goal=Math.ceil(c.inventory*c.target/100),net=gross-discount-refund;
  const days=(a:string,b:string)=>1+(Date.parse(b)-Date.parse(a))/86400000;
  const left=c.deadline?days(today<c.launch?c.launch:today,c.deadline):0;
  return {gross,discount,refund,net,orders:orders.size,boxes,goal,remaining:c.inventory-boxes,
    units,referrals,referralRevenue,percent:100*boxes/c.inventory,velocity:boxes/Math.max(1,days(c.launch,today)),
    needed:left>0?Math.ceil(Math.max(0,goal-boxes)/left):null,
    milestones:[10,25,50,75,90,100].map(p=>Math.ceil(p*c.inventory/100))};
}
export function scenario(n:number,personal:number,referred:number,price:number){
  return n*(personal+referred)*price;
}
export const weights=[30,20,15,15,10,10];
export function score(signals:boolean[]){
  check(Array.isArray(signals)&&signals.length===6&&signals.every(x=>typeof x==="boolean"));
  const points=weights.reduce((s,w,i)=>s+(signals[i]?w:0),0);
  return {points,label:points>=90?"Immediate Priority":points>=75?"High Priority":points>=60?"Qualified":points>=40?"Research Further":"Low Priority"};
}
export function allowed(day:number,month:number,reserve:number,daily:number,monthly:number){
  return [day,month,reserve,daily,monthly].every(n=>Number.isFinite(n)&&n>=0)&&reserve>0&&
    day+reserve<=daily&&month+reserve<=monthly;
}
export function publicSource(s:string){
  try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password&&
    /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)&& !/\.(local|internal)$/i.test(u.hostname)}
  catch{return false}
}
export const nextStage:Record<string,string[]>={Draft:["Pending Review"],"Pending Review":["Approved","Changes Requested","Rejected"],"Changes Requested":["Draft"],Approved:["Sent","Draft"]};
export function transition(from:string,to:string,receipt:string){
  check(nextStage[from]?.includes(to)&& (to!=="Sent"||receipt.trim().length>=5),"Invalid transition or missing delivery record");
}
export const stages=["Discovered","Under Review","Qualified","Outreach Drafted","Approved","Contacted","Responded","Meeting Scheduled","Proposal Sent","Converted","Lost","Archived"];
export function clock(now=new Date(),zone="America/New_York"){
  const fmt=new Intl.DateTimeFormat("sv-SE",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"});
  const parts=fmt.formatToParts(now);
  return {day:fmt.format(now).slice(0,10),hour:Number(parts.find(p=>p.type==="hour")?.value)};
}
export function reconcile(previous:Line[],incoming:Line[],shop:boolean){
  const map=new Map<string,Line>(previous.map(l=>[l.id,l]));
  for(const line of incoming){
    const old=map.get(line.id);
    // Allow a later sync to fill missing attribution without replacing manual credit.
    if (shop && old?.referral) line.referral = old.referral;
    map.set(line.id,line);
  }
  return [...map.values()];
}
