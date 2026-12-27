import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {DOMAIN,MAX_TTL_MS,evaluatePreflight} from './release-preflight.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const now=1800000000000;
const integrations=['command','circle','one-breath','vercel','replit'];
const proof=observedAt=>Object.fromEntries(integrations.map(id=>[id,{disabled:true,observedAt}]));
const seal=p=>{
  const payload=JSON.stringify(p);
  return {keyId:'owner',payload,signature:sign(null,Buffer.from(DOMAIN+payload),privateKey).toString('base64')};
};
function fixture(action='deploy',modify=()=>{}) {
  const grant={service:'command',environment:'production',action};
  if(action==='cleanup') grant.cleanupScope='synthetic-db-100';
  const request={sha:'a'.repeat(40),...grant};
  const p={...request,v:1,approver:'owner',issuedAt:now-50,expiresAt:now+500,
    nonce:'fixture-1',autoDeploy:proof(now-100)};
  modify(p);
  return {request,approval:seal(p),trust:{integrations,approvers:{owner:{
    publicKeyPem:publicKey.export({type:'spki',format:'pem'}),grants:[grant]}}},
    evidence:proof(now),nowMs:now,usedNonces:new Set()};
}
const allow=x=>evaluatePreflight(x).allow;
for(const action of ['deploy','rollback','cleanup']){
  test('signed '+action,()=>assert.equal(allow(fixture(action)),true));
  for(const other of ['deploy','rollback','cleanup'].filter(y=>y!==action)){
    test(action+' cannot authorize '+other,()=>{
      const x=fixture(other);
      x.approval=fixture(action).approval;
      assert.equal(allow(x),false);
    });
  }
}
for(const [label,change] of Object.entries({
  expired:p=>p.expiresAt=now, future:p=>p.issuedAt=now+1,
  unbounded:p=>p.expiresAt=now+MAX_TTL_MS, unauthorized:p=>p.approver='operator',
  changedSha:p=>p.sha='b'.repeat(40), sibling:p=>p.service='circle',
  staging:p=>p.environment='staging', missing:p=>delete p.autoDeploy,
  enabled:p=>p.autoDeploy.vercel.disabled=false, extra:p=>p.debug=true,
  stale:p=>p.autoDeploy.command.observedAt=now-MAX_TTL_MS-1,
  incomplete:p=>delete p.autoDeploy.circle, afterApproval:p=>p.autoDeploy.circle.observedAt=now
}))test('deny '+label,()=>assert.equal(allow(fixture('deploy',change)),false));
for(const [label,change] of Object.entries({
  nonce:x=>x.usedNonces.add('fixture-1'), absentLedger:x=>delete x.usedNonces,
  fakeSigner:x=>x.approval.keyId='other', tamper:x=>x.approval.payload+=' ',
  missingTrust:x=>delete x.trust, missingClock:x=>delete x.nowMs,
  badGrant:x=>x.trust.approvers.owner.grants[0].environment='staging',
  missingInventory:x=>x.trust.integrations=[], noProof:x=>delete x.evidence,
  staleLive:x=>x.evidence.circle.observedAt=now-51,
  invalidClock:x=>x.nowMs=Infinity, futureLive:x=>x.evidence.circle.observedAt=now+1
}))test('deny '+label,()=>{const x=fixture(); change(x);assert.equal(allow(x),false)});
for(const id of integrations)test('block automatic release on '+id,()=>{
  const x=fixture(); x.evidence[id].disabled=false; assert.equal(allow(x),false);
});
test('reject different database scope',()=>assert.equal(allow(fixture('cleanup',p=>p.cleanupScope='other')),false));
test('reject malformed input',()=>{for(const x of [null,{},[],undefined,42])assert.equal(allow(x),false)});
test('isolated rollback preserves sibling and rejects reuse',()=>{
  const state={command:'b'.repeat(40),circle:'c'.repeat(40)};
  const x=fixture('rollback');
  function apply(){
    if(!allow(x))return false;
    x.usedNonces.add(JSON.parse(x.approval.payload).nonce);
    state[x.request.service]=x.request.sha;
    return true;
  }
  assert.equal(apply(),true);
  assert.equal(apply(),false);
  assert.deepEqual(state,{command:'a'.repeat(40),circle:'c'.repeat(40)});
});
