import https from 'node:https';
import {Readable} from 'node:stream';
import {EventEmitter} from 'node:events';
// Local only. npm install --no-save @electric-sql/pglite@0.4.1 in a disposable checkout.
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {createCipheriv,createHash,randomBytes,randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const db=new PGlite();await db.waitReady;
Object.assign(process.env,{DATABASE_URL:'postgres://test.invalid.neon.tech/obal_qa',VERCEL_ENV:'production',OBAL_WSFE_PV6:'live',OBAL_ARCA_REGISTRY:'{"pass":"fake","cert":"fake"}'});
const {pool}=await import('../server/db.mjs');
pool.query=async(sql,args)=>{
 if(sql.startsWith("BEGIN;"))return db.exec(sql);const r=await db.query(sql,args);return {...r,rowCount:r.affectedRows||r.rows.length};
};
pool.connect=async()=>({query:pool.query,release(){}});
await db.exec(readFileSync('db/001-core.sql','utf8').split('CREATE TABLE IF NOT EXISTS obal_catalog_suggestions')[0]+readFileSync('db/002-access.sql','utf8').split('\n').slice(0,4).join('\n'));
await db.exec('CREATE TABLE obal_wsaa_cache(service text primary key,sealed bytea,expires timestamptz)');
const iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',createHash('sha256').update('fakefakewsfe').digest(),iv);
const v=Buffer.concat([enc.update(JSON.stringify({token:'fake',sign:'fake'})),enc.final()]);
await db.query("INSERT INTO obal_wsaa_cache VALUES('wsfe',$1,now()+interval '1 hour')",[Buffer.concat([iv,enc.getAuthTag(),v])]);
const {pv6,matches,classify,fromSale}=await import('../server/pv6.mjs');
const sale={company:'Obal',id:'V-000001',userId:'test',cashSessionId:'ABC',timestamp:new Date().toISOString(),total:121,fiscal:{condition:'Consumidor final'},lines:[{id:42,price:121,qty:1}]};
const state={products:[{id:42,name:'Prueba'}],customerOrders:[],sales:[sale,{...sale,id:'V-000002'}]};
await db.query("INSERT INTO obal_state(id,payload) VALUES('main',$1)",[state]);
const a={role:'Dirección',id:'test',companies:['Obal']};
const run=(action,b={},actor=a)=>pv6({company:'Obal',action,saleId:sale.id,...b},actor);
let sent=0,timeout=false,reject=false,other=10;
globalThis.fetch=async()=>{throw Error('Red desactivada')};
https.request=(url,opts,cb)=>{
 assert.equal(opts.rejectUnauthorized,true);
 const req=new EventEmitter();
 req.end=async body=>{
  try{
   const xml=mockResponse(body);
   const res=Readable.from([xml]);res.statusCode=200;cb(res);
  }catch(e){req.emit('error',e)}
 };
 return req;
};
function mockResponse(body){
 const tag=k=>body.match(new RegExp('<'+k+'>(.*?)</'+k+'>'))?.[1];
 const method=body.match(/<(FE\w+) xmlns=/)[1],type=tag('CbteTipo'),n=tag('CbteDesde'),date=tag('CbteFch');
 let r;
 if(method==='FEParamGetPtosVenta')r='<ResultGet><PtoVenta><Nro>6</Nro><EmisionTipo>CAE</EmisionTipo><Bloqueado>N</Bloqueado></PtoVenta></ResultGet>';
 else if(method==='FECompUltimoAutorizado')r=`<PtoVta>6</PtoVta><CbteTipo>${type}</CbteTipo><CbteNro>${other}</CbteNro>`;
 else if(method==='FECAESolicitar'){
  sent++;if(timeout)throw Error('Timeout');
  const outcome=reject?'R':'A';
  r=`<FeCabResp><Cuit>30715204173</Cuit><PtoVta>6</PtoVta><CbteTipo>${type}</CbteTipo><CantReg>1</CantReg><Resultado>${outcome}</Resultado></FeCabResp><FeDetResp><FECAEDetResponse><CbteDesde>${n}</CbteDesde><CbteHasta>${n}</CbteHasta><DocTipo>99</DocTipo><DocNro>0</DocNro><CbteFch>${date}</CbteFch><Resultado>${outcome}</Resultado>${reject?'':'<CAE>12345678901234</CAE><CAEFchVto>20270101</CAEFchVto>'}</FECAEDetResponse></FeDetResp>`;
 }else throw Error(method);
 return `<Envelope><Body><${method}Response><${method}Result>${r}</${method}Result></${method}Response></Body></Envelope>`;
};
const cmd={confirm:'EMITIR 00006',total:12100,cuit:'',letter:'B',condition:'Consumidor final',requestId:randomUUID()};
await assert.rejects(run('invoice',cmd),/habilitar/);
await assert.rejects(run('configure',{enabled:true,start:'2016-04-01',confirm:'00006'},{...a,role:'Caja'}));
await assert.rejects(run('configure',{enabled:true,start:'2016-04-01',confirm:'00003'}));
await run('configure',{enabled:true,start:'2016-04-01',confirm:'00006'});
await assert.rejects(run('invoice',{...cmd,total:1}),/cambió/);
await assert.rejects(run('invoice',cmd,{...a,role:'Caja',id:'another'}));
assert.equal(sent,0);
assert.equal((await run('invoice',cmd)).status,'authorized');
await assert.rejects(run('invoice',cmd));assert.equal(sent,1);
const doc=(await run('status')).docs[0];
assert.equal(doc.number,11);assert.match(doc.qr,/^data:image\/png/);
assert.equal((await run('credit',{...cmd,requestId:randomUUID(),reason:'Devolución total'})).status,'authorized');
await assert.rejects(run('credit',{...cmd,requestId:randomUUID(),reason:'Devolución total'}));
assert.equal(sent,2);assert.equal((await run('status')).docs.length,2);
other=20;reject=true;
const next={...cmd,saleId:'V-000002',requestId:randomUUID()};
assert.equal((await run('invoice',next)).status,'rejected');
await assert.rejects(run('invoice',next));
other=21;reject=false;timeout=true;
assert.equal((await run('invoice',{...next,requestId:randomUUID()})).status,'unknown');
await assert.rejects(run('invoice',{...next,requestId:randomUUID()}));
assert.equal(sent,4);assert.equal((await run('settings')).pending[0].number,'22');
assert.equal(matches(doc,{Resultado:'A',CodAutorizacion:'12345678901234',PtoVta:4}),false);
assert.equal(classify(doc,{}).status,'unknown');
assert.throws(()=>fromSale({...sale,company:'Villa Allende'},[]));
await run('configure',{enabled:false});assert.equal((await run('settings')).config.enabled,false);
console.log('OK · PostgreSQL local en memoria · permisos, bloqueo inicial, importes, CAE, QR, NC, doble envío, salto externo de número, rechazo, timeout, suspensión. Sin red.');
await db.close();
