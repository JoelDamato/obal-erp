import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {pool,tx} from './db.mjs';import {readState} from './store.mjs';import {previewMigration,applyMigration,inspectMigration} from './migration.mjs';import {recordOperation,operationalStatus,backupCondition,resolveOperationalEvent} from './monitoring.mjs';import {detachEvidence,readEvidence} from './attachments.mjs';
const id=randomUUID(),actor={id,name:'QA migración',role:'Dirección',companies:['Obal']},cash={...actor,role:'Caja'},batches=[],form={company:'Obal',source:'QA-'+id,cutoverDate:'2026-11-20'};let before;
const newRow=()=>({code:'QA-'+id,name:'Producto QA',variant:'Prueba',supplier:'Proveedor QA',category:'Rubro QA',material:'Papel',unit:'un',quantity:20,cost:10,pack:10,pack2:100,bulk:250,prices:[20,180,1600,3750]});
test.before(async()=>{before=await readState();await pool.query("INSERT INTO obal_members(user_id,role,companies) VALUES($1,'Dirección',$2)",[id,JSON.stringify(actor.companies)])});
test('Migration validates duplicate aliases, invalid packs/prices and stock reserved; no partial application',async()=>{
 const p=before.payload.products[0],bad=newRow();bad.pack=1.5;bad.prices[0]=-1;
 const out=await previewMigration(actor,{...form,rows:[bad,bad,{code:p.code,quantity:-1}]});assert.equal(out.valid,false);assert.ok(out.report.errors.length>=4);assert.deepEqual(await readState(),before);
 const state=structuredClone(before.payload);state.products[0].barcodes=['ALIAS-QA'];assert.ok(inspectMigration(state,'Obal',[{...newRow(),code:'ALIAS-QA'}]).errors.some(e=>e.message.includes('lector')));
 await assert.rejects(previewMigration(cash,{...form,rows:[newRow()]}),e=>e.status===403);
 await assert.rejects(previewMigration(actor,{...form,company:'Villa Allende',rows:[newRow()]}),e=>e.status===403);
});
test('Migration requires fresh revision and reconciliation; full batch applies once and same file is recognized',async()=>{
 const p=before.payload.products[0],rows=[newRow(),{code:p.code,quantity:p.stock.Obal+5}];
 const preview=await previewMigration(actor,{...form,rows});batches.push(preview.id);assert.equal(preview.valid,true);assert.equal(preview.report.totals.newProducts,1);
 await assert.rejects(applyMigration(actor,{id:preview.id,revision:preview.revision}),e=>e.code==='RECONCILE_REQUIRED');
 await pool.query("UPDATE obal_state SET revision=revision+1 WHERE id='main'");await assert.rejects(applyMigration(actor,{id:preview.id,revision:preview.revision,confirmedTotals:true}),e=>e.code==='STALE_MIGRATION');
 const fresh=await previewMigration(actor,{...form,rows});assert.equal(fresh.id,preview.id);
 const results=await Promise.all([applyMigration(actor,{id:fresh.id,revision:fresh.revision,confirmedTotals:true}),applyMigration(actor,{id:fresh.id,revision:fresh.revision,confirmedTotals:true})]);assert.ok(results[0].applied);assert.ok(results[1].replayed);
 const state=await readState();assert.equal(state.payload.products.filter(p=>p.code===newRow().code).length,1);assert.equal(state.payload.products.find(x=>x.id===p.id).stock.Obal,p.stock.Obal+5);assert.deepEqual(state.payload.products.find(x=>x.id===p.id).prices,p.prices);assert.deepEqual(state.payload.sales,before.payload.sales);assert.equal(state.payload.movements.filter(m=>m.reason==='Lote '+preview.id).length,2);
 const again=await previewMigration(actor,{...form,source:'Otro nombre de archivo',rows:[...rows].reverse()});assert.equal(again.id,preview.id);assert.equal(again.state,'applied');
});
test('Operational dashboard is restricted, reports latency/failures and keeps review reason',async()=>{
 await recordOperation({actor,company:'Obal',requestId:randomUUID(),duration:4100});await recordOperation({actor,company:'Obal',kind:'failure',code:'QA_FAILURE',duration:100});
 await assert.rejects(operationalStatus(cash),e=>e.status===403);const out=await operationalStatus(actor);assert.ok(out.metrics.operations>=1);const e=out.events.find(e=>e.code==='QA_FAILURE');assert.ok(e);await assert.rejects(resolveOperationalEvent(actor,{id:e.id,reason:''}),e=>e.code==='REASON_REQUIRED');await resolveOperationalEvent(actor,{id:e.id,reason:'Prueba: operación revisada'});assert.ok(!(await operationalStatus(actor)).events.some(x=>x.id===e.id));
 const now=Date.now(),good={id:'cloud-backup',at:new Date(now-1000).toISOString(),detail:{status:'ok'}};assert.equal(backupCondition([good],now).status,'ok');assert.equal(backupCondition([good],now+31*3600000).status,'late');assert.equal(backupCondition([good,{id:'cloud-backup-error',at:new Date(now).toISOString()}],now).status,'error');assert.equal(backupCondition([]).status,'pending');
});
test('Evidence leaves the operational JSON, is deduplicated, scoped and restored by URL',async()=>{
 const photo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',d={requests:[{company:'Obal',photo},{company:'Obal',photo}],movements:[]};
 await tx(c=>detachEvidence(c,d));assert.match(d.requests[0].photo,/^\/api\/attachments\//);assert.equal(d.requests[0].photo,d.requests[1].photo);const key=d.requests[0].photo.split('/').pop();assert.equal((await readEvidence(actor,key)).mime,'image/png');await assert.rejects(readEvidence(cash,key),e=>e.status===403);await assert.rejects(readEvidence({...actor,companies:['Villa Allende']},key),e=>e.status===403);
});
test.after(async()=>{await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');if(before)await c.query("UPDATE obal_state SET payload=$1,revision=revision+1 WHERE id='main'",[before.payload]);await c.query('DELETE FROM obal_migration_batches WHERE created_by=$1',[id]);await c.query('DELETE FROM obal_operational_events WHERE actor_id=$1',[id]);await c.query('UPDATE obal_members SET active=false WHERE user_id=$1',[id])});await pool.end()});
