import {test} from "node:test";
import assert from "node:assert/strict";
import {aggregate,loadFirstRelease} from "./firstRelease.ts";
const pageInfo={hasNextPage:false};
const currency=(amount:string)=>({shopMoney:{amount,currencyCode:"USD"}});
const item=(id:string)=>({id,variant:{id:"gid://shopify/ProductVariant/"+id},currentQuantity:1,discountedTotalSet:currency("70.00")});
const lines=["69635927769306","69635927834842","69635927802074"].map(item);
const o={id:"one",tags:["AFORCE-INVESTOR"],createdAt:"2026-12-31T05:00:00Z",cancelledAt:null,test:false,displayFinancialStatus:"PAID",lineItems:{pageInfo,nodes:lines},refunds:[]};
test("three prices and allocations",()=>{
 for(const n of [1,2,3]){
 const result=aggregate([{...o,lineItems:{pageInfo,nodes:lines.slice(0,n)}}]);
 assert.equal(result.goal,1971);assert.equal(result.rows[0].netCents,7000*n);
 assert.equal(result.rows[1].boxes,n);assert.equal(result.rows[2].orders,0);
 }});
test("deduplicate and partition",()=>{
 const rows=aggregate([o,o,{...o,id:"two",tags:["AFORCE-INVESTOR-X"]}]).rows;
 assert.deepEqual(rows.map(r=>r.orders),[2,1,1]);assert.deepEqual(rows[0].byFlavor,[2,2,2]);
});
test("exclusions",()=>{
 for(const patch of [{test:true},{tags:["AFORCE-REVIEW-TEST"]},{tags:["QA"]},{createdAt:"2026-12-31T04:59:59Z"},{cancelledAt:"now"},{lineItems:{pageInfo,nodes:[item("unrelated")]}},...["DRAFT","PENDING","AUTHORIZED","REFUNDED","VOIDED"].map(displayFinancialStatus=>({displayFinancialStatus}))]){
 assert.equal(aggregate([{...o,...patch}]).rows[0].orders,0);
 }});
test("partial return and unallocated refund",()=>{
 const partial={...o,displayFinancialStatus:"PARTIALLY_REFUNDED"};
 assert.throws(()=>aggregate([partial]));
 const rows=aggregate([{...partial,refunds:[{refundLineItems:{pageInfo,nodes:[{lineItem:{id:lines[0].id},subtotalSet:currency("70")}]}}],lineItems:{pageInfo,nodes:[{...lines[0],discountedTotalSet:currency("140")}]}}]).rows;
 assert.equal(rows[0].netCents,7000);assert.equal(rows[0].boxes,1);
});
test("mock Shopify only, no real requests",async t=>{
 t.mock.method(globalThis,"fetch",async()=>Response.json({data:{orders:{nodes:[o],pageInfo}}}));
 assert.equal((await loadFirstRelease()).rows[0].orders,1);
});
test("replay D4–D6 test flags and paid equivalents at launch",()=>{
 const fixtures=["19264470417626","19264470778074","19264471433434"].map((id,i)=>({...o,id,tags:["AFORCE-REVIEW-TEST"],test:true,lineItems:{pageInfo,nodes:lines.slice(0,i+1)}}));
 assert.equal(aggregate(fixtures).rows[0].orders,0);
 assert.equal(aggregate(fixtures.map(x=>({...x,test:false}))).rows[0].orders,0);
 for(const order of fixtures){
   for(const id of [order.id, "gid://shopify/Order/"+order.id]){
     assert.equal(aggregate([{...order,id,test:false,tags:[]}]).rows[0].orders,0);
   }
 }
 const total=aggregate(fixtures.map(x=>({...x,id:"control-"+x.id,test:false,tags:[]}))).rows[0];
 assert.deepEqual(total.byFlavor,[3,2,1]);assert.equal(total.netCents,42000);
});
