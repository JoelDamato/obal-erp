import {persistPayload} from '../server/persist.mjs';
import {pool,tx} from '../server/db.mjs';
import {readState} from '../server/store.mjs';
import {command} from '../server/commands.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {fork} from 'node:child_process';
import assert from 'node:assert/strict';
if(process.env.OBAL_ENVIRONMENT!=='test'||new URL(process.env.DATABASE_URL).pathname!=='/obal_qa')throw Error('Solo QA');
const original=await readState(),actors=[],tag=randomUUID(),form=fields=>({$form:true,fields}),hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
try{
 for(let i=0;i<6;i++){const a={id:tag+'-'+i,name:'QA historial '+i,role:'Caja',companies:['Obal']};actors.push(a);await pool.query("INSERT INTO obal_members(user_id,role,companies) VALUES($1,'Caja',$2)",[a.id,JSON.stringify(a.companies)]);await command(a,{requestId:randomUUID(),revision:(await readState()).revision,company:'Obal',action:'openCashSession',args:[form({terminal:'__personal__',opening:'0'})]})}
 const fixture=(await readState()).payload,template=fixture.products.find(p=>p.id===2),sale=fixture.sales[0];assert.ok(sale);
 for(let i=fixture.products.length;i<5000;i++)fixture.products.push({...structuredClone(template),id:10000+i,code:'HIST-'+i,barcode:undefined,barcodes:[]});
 const count=Number(process.env.OBAL_HISTORY_ROWS||20000);
 for(let i=0;i<count;i++){const id='V-'+String(100000+i);fixture.sales.push({...structuredClone(sale),id,userId:'historical-user',cashSessionId:'historical-session',timestamp:'2025-01-15T15:00:00.000Z'});fixture.movements.push({id:2,company:'Obal',delta:-1,type:'Venta',reason:id,date:'15/1/2025'});fixture.audit.push({company:'Obal',user:'Histórico QA',action:'Venta',detail:id,date:'15/1/2025'});}
 const beforeSales=hash(fixture.sales),stock=template.stock.Obal;
 await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');const current=(await c.query("SELECT revision,payload FROM obal_state WHERE id='main'")).rows[0];await persistPayload(c,current.payload,fixture,current.revision+1)});
 let start=performance.now();const state=await readState();console.log(JSON.stringify({fixture:{products:5000,sales:fixture.sales.length,movements:fixture.movements.length,bytes:Buffer.byteLength(JSON.stringify(state))},fullReadMs:Math.round(performance.now()-start)}));
 const inputs=actors.map(a=>({requestId:randomUUID(),revision:state.revision,company:'Obal',action:'checkout',responseMode:'delta',...(process.env.OBAL_HISTORY_COMPACT==='1'?{historyMode:'compact'}:{}),expectedTotal:template.prices[0],args:[form({terminal:'Caja personal · '+a.id,payment:'Efectivo'})],context:{cart:[{id:2,units:1}],productPositions:[{id:2,index:fixture.products.findIndex(p=>p.id===2)}],saleClient:'final',activeOrder:null,fiscalDraft:{type:'Ticket demo'}}}));
 const results=await Promise.all(actors.map((actor,i)=>new Promise(resolve=>{const begin=performance.now(),child=fork(new URL('../scripts/command-worker.mjs',import.meta.url),[],{execArgv:[],stdio:['ignore','ignore','inherit','ipc']});let sent=false;child.once('message',m=>{sent=true;resolve({ms:Math.round(performance.now()-begin),...m})});child.once('exit',code=>{if(!sent)resolve({error:{code},ms:Math.round(performance.now()-begin)})});child.send({actor,input:inputs[i]})})));
 console.log('Six cashiers with history:',JSON.stringify(results.map(r=>({ms:r.ms,error:r.error?.code,saleId:r.result?.saleId}))));
 assert.ok(results.every(r=>r.result?.saved),'Todas las cajas deben confirmar');
 const after=await readState(),ids=new Set(actors.map(a=>a.id)),sales=after.payload.sales.filter(s=>ids.has(s.userId));assert.equal(sales.length,6);assert.equal(new Set(sales.map(s=>s.id)).size,6);assert.equal(hash(after.payload.sales.filter(s=>!ids.has(s.userId))),beforeSales);assert.equal(after.payload.products.find(p=>p.id===2).stock.Obal,stock-6);assert.equal(sales.reduce((n,s)=>n+s.cash,0),template.prices[0]*6);
 const replay=await command(actors[0],inputs[0]);assert.equal(replay.saleId,results[0].result.saleId);assert.equal((await readState()).revision,after.revision);for(const k of ['orders','receipts','expenses','cheques'])assert.deepEqual(after.payload[k],fixture[k]);
 console.log('PASS historical sales preserved; 6 unique sales, exact stock/cash; retry once; unrelated ledgers unchanged.');
}finally{await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');await c.query("UPDATE obal_state SET payload=$1,revision=revision+1 WHERE id='main'",[original.payload]);for(const a of actors)await c.query('UPDATE obal_members SET active=false WHERE user_id=$1',[a.id])});await pool.end()}
