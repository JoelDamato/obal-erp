import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {pool,tx} from './db.mjs';import {readState} from './store.mjs';import {command,projectState} from './commands.mjs';
// Panel mensual de tesorería: acciones en el servidor, permisos por rol y visibilidad por rol.
const tag=randomUUID(),admin={id:tag,name:'QA tesorería',role:'Administración',companies:['Obal']},caja={id:tag+'-caja',name:'QA caja',role:'Caja',companies:['Obal']},coord={id:tag+'-coord',name:'QA coordinación',role:'Coordinación',companies:['Obal']},form=fields=>({$form:true,fields});let original;
const run=async(actor,action,args=[])=>command(actor,{requestId:randomUUID(),revision:(await readState()).revision,company:'Obal',action,args});
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),month=today.slice(0,7);
test.before(async()=>{original=await readState();for(const a of [admin,caja,coord])await pool.query('INSERT INTO obal_members(user_id,role,companies) VALUES($1,$2,$3)',[a.id,a.role,JSON.stringify(a.companies)])});
test('Tesorería: carga, confirmación sin duplicar, permisos y datos ocultos a Caja y Coordinación',async()=>{
 const concept='QA '+tag;
 const request={requestId:randomUUID(),revision:(await readState()).revision,company:'Obal',action:'saveTreasuryEntry',args:[form({requestId:randomUUID(),kind:'Egreso',category:'Servicios',concept,date:today,projected:'12500',account:'OBAL|Bancor'}),'']};
 const out=await command(admin,request);assert.equal(out.saved,true);assert.ok((await command(admin,request)).replayed,'el reintento no duplica');
 let state=await readState();const row=state.payload.treasuryEntries.filter(r=>r.concept===concept);assert.equal(row.length,1);assert.equal(row[0].state,'Proyectado');assert.equal(row[0].company,'Obal');
 await assert.rejects(run(caja,'saveTreasuryEntry',[form({requestId:randomUUID(),kind:'Egreso',category:'Servicios',concept:'Caja',date:today,projected:'1',account:'OBAL|Bancor'}),'']),e=>e.status===403);
 await assert.rejects(run(coord,'confirmTreasuryEntry',[form({real:'1',realDate:today,account:'OBAL|Bancor'}),row[0].id]),e=>e.status===403);
 await assert.rejects(run(admin,'saveTreasuryEntry',[form({requestId:randomUUID(),kind:'Egreso',category:'Servicios',concept:'DEMO banco',date:today,projected:'1',account:'DEMO|Bancor'}),'']),e=>e.status===409||e.status===422,'DEMO sólo efectivo');
 await run(admin,'confirmTreasuryEntry',[form({real:'13000',realDate:today,account:'OBAL|Santander'}),row[0].id]);
 await assert.rejects(run(admin,'confirmTreasuryEntry',[form({real:'13000',realDate:today,account:'OBAL|Santander'}),row[0].id]),e=>e.status===409,'no se confirma dos veces');
 state=await readState();const done=state.payload.treasuryEntries.find(r=>r.id===row[0].id);assert.equal(done.state,'Realizado');assert.equal(done.real,13000);assert.equal(done.account,'Santander');assert.equal(state.payload.treasuryEntries.filter(r=>r.concept===concept).length,1);
 const income={requestId:randomUUID(),revision:(await readState()).revision,company:'Obal',action:'saveTreasuryEntry',args:[form({requestId:randomUUID(),kind:'Ingreso',category:'Ventas',concept:concept+' cobro',date:today,projected:'100000',account:'OBAL|Mercado Pago'}),'']};await command(admin,income);
 let inc=(await readState()).payload.treasuryEntries.find(r=>r.concept===concept+' cobro');
 await run(admin,'confirmTreasuryEntry',[form({real:'100000',realDate:today,account:'OBAL|Mercado Pago',method:'QR',terminal:'QR caja 1',d_discounts:'0',d_commissions:'4000',d_taxes:'1000',d_vat:'840'}),inc.id]);
 await run(admin,'saveTreasuryAccreditation',[form({amount:'94160',date:today}),inc.id]);
 await assert.rejects(run(caja,'saveTreasuryAccreditation',[form({amount:'1',date:today}),inc.id]),e=>e.status===403);
 inc=(await readState()).payload.treasuryEntries.find(r=>r.id===inc.id);assert.equal(inc.method,'QR');assert.equal(inc.deductions.commissions,4000);assert.equal(inc.accreditation.amount,94160);
 await run(admin,'saveTreasuryOpening',[form({month,'b_OBAL|Efectivo':'100','b_DEMO|Efectivo':'50','b_OBAL|Bancor':'0','b_OBAL|Santander':'0','b_OBAL|Mercado Pago':'0'})]);
 state=await readState();assert.ok(state.payload.treasuryOpenings.some(o=>o.company==='Obal'&&o.month===month));
 for(const actor of [caja,coord]){const p=projectState(state,actor).payload;assert.deepEqual(p.treasuryEntries,[]);assert.deepEqual(p.treasuryOpenings,[]);assert.ok(!(p.audit||[]).some(a=>/^Tesorería/.test(a.action)),'el registro no muestra tesorería a '+actor.role)}
 assert.ok(projectState(state,admin).payload.audit.some(a=>/^Tesorería/.test(a.action)));
 assert.ok(projectState(state,admin).payload.treasuryEntries.some(r=>r.id===row[0].id));
 const cajaView=await readState(caja);assert.deepEqual(cajaView.payload.treasuryEntries,[]);assert.deepEqual(cajaView.payload.treasuryOpenings,[]);
});
test.after(async()=>{await tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');if(original)await c.query("UPDATE obal_state SET payload=$1,revision=revision+1 WHERE id='main'",[original.payload]);for(const a of [admin,caja,coord])await c.query('UPDATE obal_members SET active=false WHERE user_id=$1',[a.id])});await pool.end()});
