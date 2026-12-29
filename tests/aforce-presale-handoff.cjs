// Run from repository root with node tests/aforce-presale-handoff.cjs. No network or customer data.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const read=n=>fs.readFileSync('aforce-site/assets/shop/'+n+'.js','utf8'),app=read('app')
const program=app.slice(0,app.indexOf('/* product photography'))+app.slice(app.indexOf('/* the proposed pre-order terms'),app.indexOf('/* Pre-order: with nothing'))+app.match(/^\$\('bag'\).addEventListener.*$/m)[0]+'\nwindow.test={change,addAll,drawBag,checkoutURL};}'
const ids=['69635927834842','69635927769306','69635927802074']
let cases=0
for(const mode of ['notify','preview','missingApproval','open']){
for(let a=0;a<=3;a++)for(let b=0;b<=3-a;b++)for(let c=0;c<=3-a-b;c++){
 const n=a+b+c,els={},ctx={window:{},document:{documentElement:{classList:{add(){}}},getElementById:k=>els[k]??={addEventListener(t,h){this[t]=h},setAttribute(){}}},matchMedia:()=>({}),location:{search:'',assign(u){ctx.url=u}},URL,URLSearchParams,localStorage:{getItem:()=>JSON.stringify({'red-6':1}),setItem(){}},marks(){},product(){}}
 vm.runInNewContext(read('data'),ctx)
 const d=ctx.window.AFORCE
 if(mode!=='notify'){d.presale.state='open';d.preview=mode==='preview';for(let k in d.presale.approved)d.presale.approved[k]=true;if(mode==='missingApproval')d.presale.approved.checkout=false}
 vm.runInNewContext(program,ctx)
 const t=ctx.window.test
 if(mode==='open')assert.equal(d.sticks.price,7000)
 assert.equal(d.presale.shippingCents,490)
 ;[a,b,c].forEach((q,i)=>{for(let j=0;j<q;j++)t.change(['red','blue','green'][i],1)})
 if(n===3)t.change('red',1)
 t.drawBag()
 assert.equal(+els.bagN.textContent,n)
 const btn=()=>els.bag.click({target:{id:'go',closest(){return null}}})
 btn()
 if(mode==='open'&&n){
 const u=new URL(ctx.url)
 assert.ok(els.sum.innerHTML.includes("$"+(n*70)+"</span>"))
 assert.equal(u.origin,'https://shop.joinaforce.com')
 assert.equal(u.pathname,'/cart/'+[a,b,c].map((q,i)=>q?ids[i]+':'+q:'').filter(Boolean).join(','))
 assert.ok(els.sum.innerHTML.includes('$'+(n*70+4.9).toFixed(2)))
 assert.ok(els.sum.innerHTML.includes('Ships no earlier than February 28, 2027'))
 }else{assert.equal(t.checkoutURL(),null);assert.equal(ctx.url,undefined)}
 cases++
}}
console.log(cases,'passed')
