import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {auth} from '../server/auth.mjs';import {pool} from '../server/db.mjs';
if(process.env.OBAL_ENVIRONMENT!=='test'||new URL(process.env.DATABASE_URL).pathname!=='/obal_qa')throw Error('Solo QA');const password='QA-'+randomUUID(),email='pos-'+randomUUID()+'@example.test';let browser,id;
try{const u=await auth.api.signUpEmail({body:{email,password,name:'QA POS'}});id=u.user.id;await pool.query("INSERT INTO obal_members(user_id,role,companies) VALUES($1,'Dirección',$2)",[id,JSON.stringify(['Obal','Villa Allende'])]);browser=await chromium.launch();const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const p=page;
if(process.env.OBAL_TEST_PUBLIC==='1'){
 await p.route('http://localhost:8787/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith('/api/'))return route.continue();
  return route.fulfill({path:'public'+(path==='/'?'/index.html':path)});
 });
}
await p.addInitScript(()=>{
 window.stats={cls:0};
 for(const type of ['largest-contentful-paint','layout-shift'])new PerformanceObserver(list=>{
  for(const e of list.getEntries())if(type==='layout-shift'){if(!e.hadRecentInput)stats.cls+=e.value}else stats.lcp=e.startTime;
 }).observe({type,buffered:true});
});
await p.goto('http://localhost:8787/login.html');
await p.locator('#email').fill(email);
await p.locator('#password').fill(password);
const start=Date.now();
await p.locator('#submit').click();
await p.waitForFunction(()=>window.databaseReady?.());
console.log('login',Date.now()-start);
await p.waitForTimeout(750);
console.log(await p.evaluate(()=>{
 const r=performance.getEntriesByType('resource'),nav=performance.getEntriesByType('navigation')[0];
 return {...stats,ttfb:nav.responseStart,fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,requests:r.length,bytes:r.reduce((n,x)=>n+x.transferSize,0),api:r.filter(x=>x.name.includes('/api/')).map(x=>[new URL(x.name).pathname,x.duration])};
}));
for(const sql of ["SELECT revision FROM obal_state WHERE id='main'","SELECT revision,payload FROM obal_state WHERE id='main'","SELECT id,sale_id,company,environment,status,response,attempts,updated_at FROM obal_fiscal_jobs WHERE environment='simulation' ORDER BY updated_at DESC LIMIT 200"]){
 const result=(await pool.query('EXPLAIN (ANALYZE,FORMAT JSON) '+sql)).rows[0]['QUERY PLAN'][0];
 console.log(sql.slice(0,22),result.Plan['Node Type'],result['Execution Time']);
}
console.log(await p.evaluate(()=>{
 const sample=db.products[0];
 db.products=Array.from({length:5000},(_,i)=>({...structuredClone(sample),id:i+1,name:'Vaso '+((i*719)%5000),code:'TEST'+i,stock:{Obal:0},reserved:{Obal:0}}));
 function run(fn){
 const times=[];
 for(let i=0;i<7;i++){const t=performance.now();fn();void document.body.offsetHeight;times.push(Math.round((performance.now()-t)*10)/10)}
 return {first:times[0],median:times.sort((x,y)=>x-y)[3],nodes:document.querySelectorAll('#content *').length};
 }
 const result={};
 for(const name of ['dashboard','catalog','treasury','sales']){
 result[name]=run(()=>go(name));if(page!==name)throw Error(name);
 if(name==='dashboard'){
  const host=document.querySelector('#priority-stock');
  if(host.querySelectorAll('.cart-row').length!==50)throw Error('page size');
  host.querySelector('[data-step="1"]').click();
  if(!host.innerText.includes('51–100 de 5000'))throw Error('pagination');
 }
 }
 result.search=run(()=>{const el=document.querySelector('[name=barcode]');el.value='vaso';el.dispatchEvent(new Event('input'))});
 db.treasuryOpenings=[];
 db.treasuryEntries=Array.from({length:5000},(_,i)=>({company:co(),month:tpShiftMonth('2026-12',-1-i%60),unit:'OBAL',account:'Efectivo',kind:'Egreso',state:'Realizado',real:1}));
 db.cheques=Array.from({length:100},(_,i)=>({company:co(),id:i,state:'Debitado',due:'2026-01-01',debitedAt:'2026-01-02T10:00:00Z',amount:10}));
 result.carry=run(()=>{if(tpOpeningBalances('2026-12').balances['OBAL|Efectivo']!==-5000)throw Error('saldo')});
 return result;
}));
const [brief,detail]=await p.evaluate(async()=>[await obalApi('/api/operations/status?summary=1'),await obalApi('/api/operations/status')]);
assert.equal(brief.pending,detail.events.length+detail.fiscal.length);
assert.equal(brief.backup.status,detail.backup.status);
assert.equal(brief.migrations,undefined);
assert.deepEqual(errors,[]);
const {projectState,projectFreshState}=await import('../server/commands.mjs');
const sample=await p.evaluate(()=>db.products[0]);
const actor={role:'Dirección',companies:['Obal']};
const fixture={payload:{products:Array.from({length:5000},(_,i)=>({...sample,id:i}))}};
for(const fn of [projectState,projectFreshState]){
 const times=[];
 for(let n=0;n<7;n++){
  const data=structuredClone(fixture),t=performance.now();
  const out=fn(data,actor);
  times.push(performance.now()-t);
  assert.equal(out.payload.products.length,5000);
  assert.deepEqual(Object.keys(out.payload.products[0].stock),['Obal']);
 }
 console.log(fn.name,times.sort((a,b)=>a-b)[3]);
}
await pool.query("UPDATE obal_members SET role='Caja' WHERE user_id=$1",[id]);
await p.reload();
await p.waitForFunction(()=>window.databaseReady?.()&&window.OBAL_BOOT.user.role==='Caja');
const cashier=await p.evaluate(()=>({
 scripts:performance.getEntriesByType('resource').filter(x=>/treasury-panel|payment-orders|operations-console/.test(x.name)).length,
 search:!!document.querySelector('input[name=barcode]'),role:user.role
}));
assert.deepEqual(cashier,{scripts:0,search:true,role:'Caja'});
assert.deepEqual(errors,[]);
console.log('Caja',cashier);
}finally{await browser?.close();if(id)await pool.query('UPDATE obal_members SET active=false WHERE user_id=$1',[id]);await pool.end()}
