import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {taxpayer,lookup} from './registry.mjs';
import {withCredit,simulatedInvoice,credit} from './fiscal.mjs';
import {pool} from './db.mjs';
const cuit='30715204173',datosGenerales={idPersona:cuit,estadoClave:'ACTIVO',razonSocial:'OBAL',domicilioFiscal:{direccion:'Prueba'}};
test('Padrón: RI, exento, mono, sin datos, error y empresa incorrecta',async()=>{
 for(const [id,expected,letter] of [['30','Responsable inscripto','A'],['32','Exento','B'],['20','Monotributo','A'],['99',null,null]]){
  const r=taxpayer({datosGenerales,[id==='20'?'datosMonotributo':'datosRegimenGeneral']:{impuesto:{idImpuesto:id}}},cuit);
  assert.equal(r.condition,expected);
  if(letter)assert.equal(simulatedInvoice({fiscal:{...r,registry:r}}).letter,letter);
 }
 assert.equal(simulatedInvoice({}).letter,'B');
 assert.throws(()=>simulatedInvoice({fiscal:{condition:'Responsable inscripto'}}));
 assert.throws(()=>taxpayer({datosGenerales},'11111111111'));
 await assert.rejects(lookup('Villa Allende',cuit));
 await assert.rejects(lookup('Obal','00000000000'));
});
const receipt={...simulatedInvoice({}),amount:100,validFiscal:false,reference:'SIM-TEST'};
test('Créditos sin exceder original, sin duplicar, sin alterar comprobantes reales',()=>{
 const a={amount:12.34,requestId:randomUUID(),reason:'Devolución'};
 const r=withCredit(receipt,a,'user');
 assert.equal(withCredit(r,a,'user'),r);
 assert.throws(()=>withCredit(r,{...a,amount:10},'user'));
 assert.throws(()=>withCredit({...receipt,validFiscal:true},a,'user'));
 for(const amount of [0,-1,87.67,10.001])assert.throws(()=>withCredit(r,{...a,amount,requestId:randomUUID()},'user'));
 assert.equal(withCredit(r,{...a,amount:87.66,requestId:randomUUID()},'user').notes.length,2);
});
test('Neon QA: dos solicitudes simultáneas de nota total',async()=>{
 const id=randomUUID(),saleId='QA-'+id,company='Obal';
 try{
  await pool.query("INSERT INTO obal_fiscal_jobs(id,sale_id,company,environment,status,request,response) VALUES($1,$2,$3,'simulation','authorized','{}',$4)",[id,saleId,company,receipt]);
  const input={company,saleId,amount:100,reason:'Anulación',requestId:randomUUID()};
  const results=await Promise.allSettled([credit(input,'qa'),credit({...input,requestId:randomUUID()},'qa')]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal((await pool.query('SELECT response FROM obal_fiscal_jobs WHERE id=$1',[id])).rows[0].response.notes.length,1);
 }finally{await pool.query('DELETE FROM obal_fiscal_jobs WHERE id=$1',[id]);await pool.end()}
});
import {testRequest} from './wsfe-test-documents.mjs';
test('WSFEv1: A, B, NC A y NC B con asociación e IVA mixto',()=>{
 for(const [condition,type] of [['Consumidor final',6],['Responsable inscripto',1],['Exento',6],['Monotributo',1]]){
  const data={point:1,number:17,date:'20261216',condition,cuit:condition==='Consumidor final'?'':cuit,groups:[{rate:21,grossCents:12100},{rate:10.5,grossCents:11050}]};
  const original=testRequest(data);
  assert.equal(original.type,type);
  assert.match(original.xml,/<ImpNeto>200.00<\/ImpNeto>/);
  assert.match(original.xml,/<ImpIVA>31.50<\/ImpIVA>/);
  const note=testRequest({...data,number:1,original});
  assert.equal(note.type,type+2);
  assert.match(note.xml,/<Nro>17<\/Nro>/);
  assert.throws(()=>testRequest({...data,original,point:2}));
  assert.throws(()=>testRequest({...data,original:{...original,balanceCents:1}}));
 }
});

test('OBAL usa 00006 en factura y NC de prueba sin afectar otra empresa',()=>{
 const invoice={...receipt,...simulatedInvoice({company:'Obal'})};
 assert.equal(invoice.pointOfSale,'00006');
 const nc=withCredit(invoice,{amount:100,reason:'Prueba',requestId:randomUUID()},'qa').notes[0];
 assert.equal(nc.pointOfSale,'00006');
 assert.equal(nc.validFiscal,false);
});
test('Villa Allende usa su propio punto configurado en factura y NC de prueba',t=>{
 const key='VILLA_ALLENDE_WSFE_POINT',previous=process.env[key];
 t.after(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous});
 process.env[key]='6';
 assert.equal(simulatedInvoice({company:'Villa Allende'}).pointOfSale,null);
 process.env[key]='3';
 const invoice={...receipt,...simulatedInvoice({company:'Villa Allende'})};
 assert.equal(invoice.pointOfSale,'00003');
 const nc=withCredit(invoice,{amount:100,reason:'Prueba',requestId:randomUUID()},'qa').notes[0];
 assert.equal(nc.pointOfSale,'00003');
 assert.equal(nc.validFiscal,false);
});
