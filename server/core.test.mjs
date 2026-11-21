import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {pool,tx} from './db.mjs';import {readState,writeState} from './store.mjs';import {issue,reconcile,validCuit,suggestedClass} from './fiscal.mjs';
test('Fiscal helpers do not hard-code B for a monotributista receiver',()=>{assert.equal(suggestedClass('Responsable inscripto','Monotributista'),'A');assert.equal(suggestedClass('Monotributista','Responsable inscripto'),'C');assert.equal(validCuit('20123456780'),false)});
test('Neon transactions: replay, conflicts, fiscal timeout recovery; isolated QA sale',async()=>{
 const before=await readState();const qaRun=randomUUID(),qaId='QA-'+qaRun,company='Obal';
 // Use an isolated sale in the existing snapshot; cleanup removes only its exact ID.
 const payload=structuredClone(before.payload||{products:[],sales:[],orders:[],receipts:[],movements:[],audit:[]});
 payload.sales.push({id:qaId,company,total:100,lines:[],fiscal:{type:'Factura B demo'}});
 let qaPresent=false;
 try{
  const req={requestId:randomUUID(),revision:before.revision,payload};const first=await writeState(req);qaPresent=true;assert.deepEqual(await writeState(req),first);
  await assert.rejects(writeState({...req,payload:{...payload,changed:true}}),e=>e.code==='KEY_REUSED');
  await assert.rejects(writeState({requestId:randomUUID(),revision:before.revision,payload}),e=>e.code==='REVISION_CONFLICT');
  const outcomes=await Promise.allSettled([issue({company,saleId:qaId,scenario:'timeout'}),issue({company,saleId:qaId,scenario:'ok'})]);assert.ok(outcomes.some(r=>r.status==='fulfilled'));if(outcomes.every(r=>r.status==='fulfilled'))assert.equal(outcomes[0].value.response.reference,outcomes[1].value.response.reference);
  const recovered=await reconcile({company,saleId:qaId});assert.equal(recovered.status,'authorized');assert.equal(recovered.response.validFiscal,false);
  assert.equal((await issue({company,saleId:qaId})).response.reference,recovered.response.reference);
  const count=await pool.query('SELECT count(*)::int AS n FROM obal_fiscal_jobs WHERE sale_id=$1',[qaId]);assert.equal(count.rows[0].n,1);
  console.log('Neon verified: write acknowledgement, idempotent replay, conflict rejection, one fiscal job and timeout reconciliation.');
 }finally{
  if(qaPresent)await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');const j=await c.query('SELECT id FROM obal_fiscal_jobs WHERE sale_id=$1',[qaId]);for(const row of j.rows)await c.query('DELETE FROM obal_fiscal_simulator WHERE job_id=$1',[row.id]);await c.query('DELETE FROM obal_fiscal_jobs WHERE sale_id=$1',[qaId]);const state=(await c.query("SELECT revision,payload FROM obal_state WHERE id='main' FOR UPDATE")).rows[0];if(state){state.payload.sales=state.payload.sales.filter(s=>s.id!==qaId);if(!before.payload&&state.payload.sales.length===0&&state.payload.products.length===0)await c.query("DELETE FROM obal_state WHERE id='main'");else await c.query("UPDATE obal_state SET revision=revision+1,payload=$1 WHERE id='main'",[state.payload])}});
 }
});
test.after(async()=>pool.end());
