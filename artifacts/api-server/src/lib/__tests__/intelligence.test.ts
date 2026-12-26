import { afterAll, beforeAll, expect, test, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { defaults, header } from "../presale";

const state=vi.hoisted(()=>({pool:null as any, founder:true}));
vi.mock("@workspace/db",()=>({get pool(){return state.pool}}));
vi.mock("@clerk/express",()=>({getAuth:()=>({userId:"test-founder"})}));
vi.mock("../../middlewares/requireFounder",()=>({
  requireFounder:(_req:any,res:any,next:()=>void)=>state.founder?next():res.sendStatus(403)
}));
let pg:PGlite;
let server:Server;
let url:string;
beforeAll(async()=>{
  vi.stubEnv("CLERK_SECRET_KEY","test-only");
  vi.stubEnv("INTELLIGENCE_SCHEDULES_ENABLED","false");
  vi.stubEnv("XAI_ENABLED","false");
  pg=new PGlite();
  const sql=readFileSync(new URL("../../../intelligence.sql",import.meta.url),"utf8");
  await pg.exec(sql);
  await pg.exec(sql);
  const query=pg.query.bind(pg);
  state.pool={query,connect:async()=>({query,release(){}})};
  const router=(await import("../../routes/intelligence")).default;
  const app=express();
  app.use(express.json(),router);
  await new Promise<void>(resolve=>{server=app.listen(0,"127.0.0.1",()=>resolve())});
  url="http://127.0.0.1:"+(server.address() as AddressInfo).port+"/admin/command-center/intelligence";
},30000);
afterAll(async()=>{
  server?.close();
  await pg?.close();
  vi.unstubAllEnvs();
});
function post(body:unknown){
  return fetch(url,{method:"POST",headers:{"content-type":"application/json","X-Command-Intent":"founder"},body:JSON.stringify(body)});
}
test("founder gate and mutation guard protect private ledger",async()=>{
  state.founder=false;
  try{expect((await fetch(url)).status).toBe(403)}finally{state.founder=true}
  expect((await fetch(url,{method:"POST"})).status).toBe(403);
  expect((await post({op:"scan",channel:"Sales"})).status).toBe(422);
});
test("repeat imports are idempotent and malformed batches roll back",async()=>{
  const c={...defaults,launch:"2020-01-01",verified:true,skus:["B","W","S","C"]};
  expect((await post({op:"settings",c})).status).toBe(200);
  const csv=header+"\n001,2020-01-01,C,1,0,210,0,0,F01";
  for(let i=0;i<2;i++){
    const r=await post({op:"csv",csv});
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({sales:{boxes:3,orders:1,net:21000}});
  }
  expect((await post({op:"csv",csv:csv+"\ninvalid"})).status).toBe(422);
  expect(await (await fetch(url)).json()).toMatchObject({sales:{boxes:3}});
  expect((await post({op:"brief"})).status).toBe(200);
});
