import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID,randomBytes} from 'node:crypto';
import {pool,tx} from './db.mjs';import {readState} from './store.mjs';import {persistPayload} from './persist.mjs';import {command} from './commands.mjs';import {collectBackup,validateBackup,encryptBackup,decryptBackup,restoreBackup} from './backup.mjs';
const id=randomUUID(),actor={id,name:'QA historial',role:'Dirección',companies:['Obal','Villa Allende']};let original;
test.before(async()=>{original=await readState();await pool.query("INSERT INTO obal_members(user_id,role,companies) VALUES($1,'Dirección',$2)",[id,JSON.stringify(actor.companies)])});
test('History blocks roundtrip, archived corrections, legacy checkout and backup references remain consistent',async()=>{
 const fixture=structuredClone(original.payload),template=fixture.sales.find(s=>s.company==='Obal');for(let i=0;i<1200;i++)fixture.sales.push({...structuredClone(template),id:'V-'+(300000+i),userId:'HISTORICAL',cashSessionId:'HISTORICAL'});
 await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');await persistPayload(c,original.payload,fixture,original.revision+1)});
 let full=await readState();assert.deepEqual(full.payload.sales,fixture.sales);const stored=(await pool.query("SELECT payload FROM obal_state WHERE id='main'")).rows[0].payload;assert.ok(stored.sales.length<=500);assert.ok(stored.__history.chunks.sales.length);
 const target='V-301199',form=fields=>({$form:true,fields});
 await command(actor,{requestId:randomUUID(),revision:full.revision,company:'Obal',action:'correctPayment',args:[form({payment:'Transferencia',cashPart:'0',reason:'QA corrección histórica'}),target]});
 full=await readState();assert.equal(full.payload.sales.length,fixture.sales.length);assert.equal(full.payload.sales.find(s=>s.id===target).payment,'Transferencia');assert.equal(full.payload.sales.find(s=>s.id===target).paymentVerified,false);
 await command(actor,{requestId:randomUUID(),revision:full.revision,company:'Obal',action:'openCashSession',args:[form({terminal:'__personal__',opening:'0'})]});full=await readState();
 const p=full.payload.products.find(p=>p.id===2),cmd={requestId:randomUUID(),revision:full.revision,company:'Obal',action:'checkout',responseMode:'delta',expectedTotal:p.prices[0],args:[form({terminal:'Caja personal · '+id,payment:'Efectivo'})],context:{cart:[{id:2,units:1}],saleClient:'final',fiscalDraft:{type:'Ticket demo'}}};
 const out=await command(actor,cmd);assert.equal(out.saleId,'V-301200');const after=await readState();assert.equal(after.payload.sales.length,fixture.sales.length+1);assert.equal(after.payload.products.length,fixture.products.length);assert.equal(after.payload.sales.find(s=>s.id===target).payment,'Transferencia');
 const compact={...cmd,requestId:randomUUID(),revision:after.revision,historyMode:'compact'};
 const first=await command(actor,compact),history=await readState();
 const expanded=structuredClone(history.payload);for(let i=0;i<1000;i++)expanded.sales.unshift({...structuredClone(template),id:'V-'+(302000+i),userId:'HISTORICAL',cashSessionId:'HISTORICAL'});
 await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');await persistPayload(c,history.payload,expanded,history.revision+1)});
 assert.ok(!(await pool.query("SELECT payload->'sales' AS sales FROM obal_state WHERE id='main'")).rows[0].sales.some(s=>s.id===first.saleId));
 const beforeReplay=await readState(),replay=await command(actor,compact);assert.equal(replay.saleId,first.saleId);assert.ok(replay.replayed);assert.ok(replay.payload.sales.some(s=>s.id===first.saleId));assert.deepEqual(await readState(),beforeReplay);
 const c=await pool.connect();try{const backup=await collectBackup(c);assert.ok(backup.tables.obal_history_chunks.length);assert.doesNotThrow(()=>validateBackup(backup));const key=randomBytes(32).toString('hex'),decoded=decryptBackup(encryptBackup(backup,key),key);assert.ok((await restoreBackup(c,decoded)).restored);assert.deepEqual(await readState(),beforeReplay);backup.tables.obal_history_chunks=[];assert.throws(()=>validateBackup(backup),/Historial/)}finally{c.release()}
});
test.after(async()=>{await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');if(original)await c.query("UPDATE obal_state SET payload=$1,revision=revision+1 WHERE id='main'",[original.payload]);await c.query('UPDATE obal_members SET active=false WHERE user_id=$1',[id])});await pool.end()});
