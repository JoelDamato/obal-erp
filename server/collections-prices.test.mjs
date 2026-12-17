import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {pool,tx} from './db.mjs';import {readState} from './store.mjs';import {command,projectState} from './commands.mjs';
// Acciones publicadas el 09/12 22:18: destino de cobros, movimientos bancarios y costo/precio comercial.
const tag=randomUUID(),direccion={id:tag,name:'QA dirección',role:'Dirección',companies:['Obal']},admin={id:tag+'-adm',name:'QA administración',role:'Administración',companies:['Obal']},caja={id:tag+'-caja',name:'QA caja',role:'Caja',companies:['Obal']},form=fields=>({$form:true,fields});let original;
const run=async(actor,action,args=[])=>command(actor,{requestId:randomUUID(),revision:(await readState()).revision,company:'Obal',action,args});
const saleId='QA-COB-'+tag.slice(0,8);
test.before(async()=>{original=await readState();for(const a of [direccion,admin,caja])await pool.query('INSERT INTO obal_members(user_id,role,companies) VALUES($1,$2,$3)',[a.id,a.role,JSON.stringify(a.companies)]);
 const p=structuredClone(original.payload);p.bankAccounts??=[];if(!p.bankAccounts.some(b=>b.id==='QA-BANCOR'))p.bankAccounts.push({id:'QA-BANCOR',company:'Obal',name:'Bancor QA',methods:['QR'],notes:'Privado'});
 p.sales.unshift({id:saleId,company:'Obal',date:new Date().toISOString(),total:10000,collectedNow:10000,cash:0,payment:'QR',userId:caja.id,user:caja.name,items:[]});
 await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');await c.query("UPDATE obal_state SET payload=$1,revision=revision+1 WHERE id='main'",[p])});});
test('Cobros: destino, importación sin duplicar, permisos y datos ocultos a Caja',async()=>{
 await assert.rejects(run(caja,'saveCollectionDestination',[form({bankId:'QA-BANCOR',reason:'extracto QA'}),saleId]),e=>e.status===403);
 await run(admin,'saveCollectionDestination',[form({bankId:'QA-BANCOR',reason:'extracto QA'}),saleId]);
 let sale=(await readState()).payload.sales.find(s=>s.id===saleId);assert.equal(sale.bankId,'QA-BANCOR');assert.equal(sale.destinationHistory.length,1);
 const csv=`venta;cuenta;referencia;fecha;tipo;importe\n${saleId};QA-BANCOR;R1-${tag};2026-12-09;credito;9879\n${saleId};QA-BANCOR;R2-${tag};2026-12-09;debito;60`;
 await run(admin,'importCollectionMovements',[form({csv})]);
 await assert.rejects(run(admin,'importCollectionMovements',[form({csv})]),e=>e.status===409,'reimportar no duplica');
 await assert.rejects(run(caja,'importCollectionMovements',[form({csv})]),e=>e.status===403);
 const state=await readState();sale=state.payload.sales.find(s=>s.id===saleId);assert.equal(sale.bankMovements.length,2);
 assert.equal(sale.bankMovements.filter(m=>m.type==='credito').reduce((n,m)=>n+m.amount,0)-sale.bankMovements.filter(m=>m.type==='debito').reduce((n,m)=>n+m.amount,0),9819);
 await assert.rejects(run(admin,'saveCollectionDestination',[form({bankId:'QA-BANCOR',reason:'otro'}),saleId]),e=>e.status===409,'con movimientos no cambia la cuenta');
 const directory=projectState(await readState(caja),caja).payload.bankAccounts;assert.deepEqual(directory.find(b=>b.id==='QA-BANCOR').methods,['QR']);assert.ok(directory.every(b=>Object.keys(b).every(k=>['id','company','name','methods'].includes(k))));
 const cajaSale=projectState(state,caja).payload.sales.find(s=>s.id===saleId);assert.ok(cajaSale,'Caja ve su venta');assert.equal(cajaSale.bankMovements,undefined);assert.equal(cajaSale.destinationHistory,undefined);
 assert.equal(projectState(await readState(caja),caja).payload.sales.find(s=>s.id===saleId)?.bankMovements,undefined,"lo que sirve /api/state a Caja");
 assert.equal(projectState(state,admin).payload.sales.find(s=>s.id===saleId).bankMovements.length,2);
});
test('Precios: sólo Dirección guarda costo neto, IVA y precio con historial',async()=>{
 let state=await readState();const p=state.payload.products[0],factors=[1,p.pack,p.pack2,p.bulk];
 const snapshot=JSON.stringify({cost:p.cost,netCostConfirmedValue:p.netCostConfirmedValue??null,vatRate:p.vatRate??null,prices:p.prices,factors});
 const fields={snapshot,company:'Obal',list:'0',mode:'price',netCost:'1000',vatRate:'21',price:String(p.prices[0]+1),margin:'',reason:'QA precio '+tag};
 await assert.rejects(run(admin,'saveCommercialPrice',[form(fields),p.id]),e=>e.status===403);
 await run(direccion,'saveCommercialPrice',[form(fields),p.id]);
 state=await readState();const after=state.payload.products.find(x=>x.id===p.id);assert.equal(after.cost,1000);assert.equal(after.vatRate,21);assert.equal(after.prices[0],p.prices[0]+1);
 assert.ok(state.payload.priceHistory.some(h=>h.productId===p.id&&h.reason==='QA precio '+tag));
 await assert.rejects(run(direccion,'saveCommercialPrice',[form(fields),p.id]),e=>e.status===409,'snapshot viejo no pisa');
});
test.after(async()=>{await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');if(original)await c.query("UPDATE obal_state SET payload=$1,revision=revision+1 WHERE id='main'",[original.payload]);for(const a of [direccion,admin,caja])await c.query('UPDATE obal_members SET active=false WHERE user_id=$1',[a.id])});await pool.end()});
