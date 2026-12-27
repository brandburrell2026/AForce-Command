import test from "node:test";
import assert from "node:assert/strict";
import { defaults, reconcile, settings, header, parseSales, metrics, scenario, allowed, score, transition, clock, publicSource } from "./presale";
import { foundingReferral, decode, research, shopify } from "./intelligenceProviders";

const cfg=settings({...defaults,verified:true,skus:["B","W","S","C"]});
const today="2026-12-29";
const line="123,2026-12-28,C,2,1,420,10,200,F01";
const parse=(s:string)=>parseSales(header+"\n"+s,cfg);
test("launch goals and investor cases",()=>{
  const m=metrics([],cfg,today);
  assert.deepEqual(m.milestones,[208,519,1038,1557,1868,2075]);
  assert.equal(m.goal*cfg.price,130760);
  assert.equal(cfg.inventory*cfg.price,145250);
  assert.deepEqual([0,3,10].map(n=>scenario(34,3,n,70)),[7140,14280,30940]);
  assert.equal(m.needed,null);
});
test("collection, return, dollar precision and referral attribution",()=>{
  const m=metrics(parse(line),cfg,today);
  assert.equal(m.boxes,3);assert.equal(m.referrals.F01,3);
  assert.equal(m.net,21000);assert.equal(m.orders,1);assert.equal(m.remaining,2072);
  assert.equal(metrics(parse(line),{...cfg,deadline:today},today).needed,1865);
});
test("reject unverified settings, malformed orders, duplicate rows and excess refunds",()=>{
  assert.throws(()=>settings(defaults));
  assert.throws(()=>parseSales(header+"\n"+line,defaults));
  for(const bad of [line+"\n"+line,line.replace(",C,",",Z,"),line.replace("200","500"),line.replace("12-28","12-32"),line.replace("2,1","1,3"),line+",email"])assert.throws(()=>parse(bad));
  assert.throws(()=>metrics(parse(line),cfg,"2026-12-27"));
});
test("fail closed on budget and missing evidence",()=>{
  assert.equal(allowed(4,99,1,5,100),true);
  for(const [day,month] of [[4.01,99],[1,99.5],[NaN,0]])assert.equal(allowed(day!,month!,1,5,100),false);
  assert.equal(score([false,false,false,false,false,false]).points,0);
  assert.equal(score([true,true,true,true,true,true]).points,100);
});
test("reject uncited research and non-public links",()=>{
  const result={title:"Club",published:"",url:"https://example.org/event",evidence:"Request",action:"Check",category:"Running",location:"NY",implication:"Review",confidence:"low",risk:"normal"};
  const output=[{content:[{type:"output_text",text:JSON.stringify([result])}]}];
  assert.throws(()=>decode({output}));
  assert.deepEqual(decode({output,citations:[result.url]}),[result]);
  for(const u of ["javascript:alert(1)","https://127.0.0.1","https://host.local","https://a:b@example.com"])assert.equal(publicSource(u),false);
});
test("review cannot skip approval or invent a delivery",()=>{
  assert.throws(()=>transition("Draft","Approved",""));
  assert.throws(()=>transition("Approved","Sent",""));
  transition("Draft","Pending Review","");transition("Pending Review","Approved","");
  transition("Approved","Sent","external CRM 101");
});
test("New York calendar boundaries",()=>{
  assert.deepEqual(clock(new Date("2026-12-28T04:00:00Z")),{day:"2026-12-27",hour:23});
  assert.equal(clock(new Date("2027-07-01T11:00:00Z")).hour,7);
});
test("provider failures do not expose response secrets",async t=>{
  t.mock.method(globalThis,"fetch",async()=>new Response("private error",{status:500}));
  await assert.rejects(research("test"),/^Error: Provider unavailable$/);
});
test("Shopify request is read only, excludes test orders and customer data",async t=>{
  const env=process.env;
  const saved={...env};
  Object.assign(env,{SHOPIFY_ADMIN_TOKEN:"fixture",SHOPIFY_STORE_DOMAIN:"example.myshopify.com",SHOPIFY_API_VERSION:"2026-10"});
  t.after(()=>{for(const k of ["SHOPIFY_ADMIN_TOKEN","SHOPIFY_STORE_DOMAIN","SHOPIFY_API_VERSION"])if(saved[k]===undefined)delete env[k];else env[k]=saved[k]});
  t.mock.method(globalThis,"fetch",async(_:unknown,init:RequestInit)=>{
    assert.doesNotMatch(String(init.body),/mutation|email|customer\b|address|landingPage|referrerUrl|phone/i);
    return Response.json({data:{orders:{pageInfo:{hasNextPage:false},nodes:[{test:true}]}}});
  });
  assert.deepEqual(await shopify(cfg),[]);
});
test("repeated order updates replace counts and preserve attribution on sync",()=>{
  const old=parse(line);
  assert.equal(reconcile(old,parse(line),false).length,1);
  const updated=reconcile(old,parse(line.replace("F01","").replace("2,1","2,2")),true);
  assert.equal(updated[0]?.referral,"F01");
  assert.equal(metrics(updated,cfg,today).boxes,0);
});
test("Shopify reconciles paid collection line and item refund",async t=>{
  const saved={...process.env};
  Object.assign(process.env,{SHOPIFY_ADMIN_TOKEN:"fixture",SHOPIFY_STORE_DOMAIN:"example.myshopify.com",SHOPIFY_API_VERSION:"2026-10"});
  t.after(()=>{for(const k of ["SHOPIFY_ADMIN_TOKEN","SHOPIFY_STORE_DOMAIN","SHOPIFY_API_VERSION"])if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k]});
  const flag=process.env.SHOPIFY_FOUNDING34_UTM;
  process.env.SHOPIFY_FOUNDING34_UTM="true";
  t.after(()=>{if(flag===undefined)delete process.env.SHOPIFY_FOUNDING34_UTM;else process.env.SHOPIFY_FOUNDING34_UTM=flag});
  const bag=(amount:string)=>({shopMoney:{amount,currencyCode:"USD"}});
  const pageInfo={hasNextPage:false};
  const order={customerJourneySummary:{ready:true,lastVisit:{utmParameters:{source:"founding34",content:"F34"}}},id:"gid://shopify/Order/555",createdAt:"2026-12-28T13:00:00Z",displayFinancialStatus:"PARTIALLY_REFUNDED",
    lineItems:{pageInfo,nodes:[{sku:"C",quantity:2,currentQuantity:1,originalTotalSet:bag("420"),discountedTotalSet:bag("420")}]},
    refunds:[{refundLineItems:{pageInfo,nodes:[{lineItem:{sku:"C"},subtotalSet:bag("210")}]}}]};
  t.mock.method(globalThis,"fetch",async()=>Response.json({data:{orders:{pageInfo,nodes:[order]}}}));
  const m=metrics(await shopify(cfg),cfg,today);
  assert.equal(m.boxes,3);assert.equal(m.net,21000);assert.equal(m.referrals.F34,3);
});

test("Founding 34 only accepts ready, exact campaign links, never personal purchases",()=>{
  const visit=(content:unknown,source="founding34",ready=true)=>({ready,lastVisit:{utmParameters:{source,content}}});
  for (let n=1;n<=34;n++){
    const code="F"+String(n).padStart(2,"0");
    assert.equal(foundingReferral(visit(code)),code);
  }
  for(const invalid of [null,{},visit("F01","other"),visit("F01","founding34",false),
    ...["F00","F35","F01-SELF","F1","F01,other",null,123].map(v=>visit(v))]){
    assert.equal(foundingReferral(invalid),"");
  }
  const attributed=reconcile(parse(line.replace("F01","")),parse(line),true);
  assert.equal(metrics(attributed,cfg,today).referrals.F01,3);
  assert.equal(reconcile(attributed,parse(line.replace("F01","F02")),true)[0]?.referral,"F01");
});
