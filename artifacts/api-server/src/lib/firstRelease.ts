// Shopify shopMoney is USD. currentQuantity excludes removed/refunded units.
const flavors = ["69635927769306","69635927834842","69635927802074"];
// Shopify test checkouts #1006, #1007 and #1008, independent of tag changes.
const reviewOrders = new Set(["19264470417626","19264470778074","19264471433434"]);
const start = "2026-12-31T05:00:00Z"; // midnight New York
type Money = {amount:string,currencyCode:string};
type Line = {id:string,variant:{id:string}|null,currentQuantity:number,discountedTotalSet:{shopMoney:Money}};
type List<T> = {nodes:T[],pageInfo:{hasNextPage:boolean}};
type Order = {id:string,createdAt:string,test:boolean,tags:string[],cancelledAt:string|null,displayFinancialStatus:string,lineItems:List<Line>,refunds:{refundLineItems:List<{lineItem:{id:string},subtotalSet:{shopMoney:Money}}> }[]};
function cents(m:Money) {
  if(m.currencyCode!=="USD" || !/^\d+(\.\d{1,2})?$/.test(m.amount)) throw Error("Check currency");
  return Math.round(Number(m.amount)*100);
}
export function aggregate(orders:Order[]) {
  const row=(label:string)=>({label,orders:0,boxes:0,byFlavor:[0,0,0],netCents:0});
  const rows=[row("All paid"),row("Confirmed investor"),row("Other paid")];
  for(const o of new Map(orders.map(o=>[o.id,o])).values()){
    if(reviewOrders.has(o.id.split("/").pop() ?? "") || o.test !== false || o.cancelledAt ||
      !(Date.parse(o.createdAt)>=Date.parse(start)) ||
      !["PAID","PARTIALLY_REFUNDED"].includes(o.displayFinancialStatus) ||
      o.tags.some(t=>/^(?:AFORCE-REVIEW-TEST|AFORCE-TEST|TEST|QA)$/i.test(t.trim())))continue;
    if(o.lineItems.pageInfo.hasNextPage)throw Error("Incomplete order");
    const refunds=new Map<string,number>();
    for(const r of o.refunds){
      if(r.refundLineItems.pageInfo.hasNextPage || !r.refundLineItems.nodes.length)throw Error("Review unallocated refund");
      for(const x of r.refundLineItems.nodes)refunds.set(x.lineItem.id,(refunds.get(x.lineItem.id)||0)+cents(x.subtotalSet.shopMoney));
    }
    if(o.displayFinancialStatus==="PARTIALLY_REFUNDED"&&!refunds.size)throw Error("Review refund");
    const count=[0,0,0];let net=0;
    for(const l of o.lineItems.nodes){
      const i=flavors.indexOf(l.variant?.id.split("/").pop()??"");
      if(i<0||!l.currentQuantity)continue;
      count[i]+=l.currentQuantity;
      net+=Math.max(0,cents(l.discountedTotalSet.shopMoney)-(refunds.get(l.id)||0));
    }
    if(!net)continue;
    for(const r of [rows[0],rows[o.tags.includes("AFORCE-INVESTOR")?1:2]]){
      r.orders++;r.netCents+=net;
      count.forEach((q,i)=>{r.byFlavor[i]+=q;r.boxes+=q});
    }
  }
  return {rows,goal:1971,planned:[750,750,690],timestamp:new Date().toISOString()};
}
const query=`query FirstRelease($after:String){
 orders(first:10,after:$after,sortKey:CREATED_AT,query:"created_at:>=${start}"){
 pageInfo{hasNextPage endCursor} nodes{id createdAt tags cancelledAt test displayFinancialStatus
 lineItems(first:10){pageInfo{hasNextPage} nodes{id variant{id} currentQuantity discountedTotalSet(withCodeDiscounts:true){shopMoney{amount currencyCode}}}}
 refunds{refundLineItems(first:10){pageInfo{hasNextPage} nodes{lineItem{id} subtotalSet{shopMoney{amount currencyCode}}}}}
 }}}`;
export async function loadFirstRelease(){
  const env=process.env,orders:Order[]=[];
  let after:string|null=null;
  for(let i=0;i<500;i++){
    const res=await fetch("https://"+env.SHOPIFY_STORE_DOMAIN+"/admin/api/"+env.SHOPIFY_API_VERSION+"/graphql.json",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(15000),
      headers:{"Content-Type":"application/json","X-Shopify-Access-Token":env.SHOPIFY_ADMIN_TOKEN!},
      body:JSON.stringify({query,variables:{after}})
    });
    if(!res.ok)throw Error("Unavailable");
    const json:any=await res.json();
    if(json.errors?.length||!json.data?.orders)throw Error("Incomplete");
    const page=json.data.orders;
    orders.push(...page.nodes);
    if(!page.pageInfo.hasNextPage)return aggregate(orders);
    if(!page.pageInfo.endCursor||page.pageInfo.endCursor===after)break;
    after=page.pageInfo.endCursor;
    await new Promise(resolve=>setTimeout(resolve,750));
  }
  throw Error("Pagination incomplete");
}
