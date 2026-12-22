import {profile} from './issuers.mjs';
import {readFullState} from './history-storage.mjs';
import {randomUUID} from 'node:crypto';
import {tx,pool,AppError} from './db.mjs';
const at=()=>new Date().toISOString();
export const fiscalCatalog={source:'Catálogo ilustrativo para ensayo; requiere sincronización WSFE y aprobación contable',types:[{id:1,label:'Factura A',class:'A'},{id:6,label:'Factura B',class:'B'},{id:11,label:'Factura C',class:'C'}],receiverConditions:[{id:1,label:'Responsable inscripto'},{id:6,label:'Monotributista'},{id:5,label:'Consumidor final'},{id:4,label:'Exento'}],concepts:[{id:1,label:'Productos'},{id:2,label:'Servicios'},{id:3,label:'Productos y servicios'}]};
export function validCuit(value){if(!/^\d{11}$/.test(value))return false;const n=[5,4,3,2,7,6,5,4,3,2].reduce((s,w,i)=>s+Number(value[i])*w,0);return (11-n%11)%11===Number(value[10]);}
export function suggestedClass(issuer,receiver){if(issuer==='Monotributista')return 'C';if(issuer==='Responsable inscripto')return ['Responsable inscripto','Monotributista'].includes(receiver)?'A':'B';return null}
export async function listJobs(){return (await pool.query('SELECT id,sale_id,company,environment,status,response,attempts,updated_at FROM obal_fiscal_jobs WHERE environment=\'simulation\' ORDER BY updated_at DESC LIMIT 200')).rows}
export async function issue({company,saleId,scenario='ok'}){
 if(process.env.FISCAL_MODE!=='simulation'||process.env.FISCAL_LIVE_ENABLED==='true')throw new AppError(422,'LIVE_NOT_READY','Emisión real bloqueada: falta validar certificados, parámetros y homologación.');
 if(!['ok','rejection','timeout','unavailable'].includes(scenario))throw new AppError(422,'BAD_SCENARIO','Escenario inválido');
 return tx(async c=>{
  // One sale creates one durable job; concurrent requests cannot allocate another number.
  await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[company+':'+saleId]);
  const state=(await readFullState(c))?.payload;
  const sale=state?.sales.find(s=>s.id===saleId&&s.company===company);
  if(!sale)throw new AppError(404,'SALE_NOT_FOUND','Guardá la venta antes de emitir.');
  let job=(await c.query("SELECT * FROM obal_fiscal_jobs WHERE company=$1 AND sale_id=$2 AND environment='simulation' FOR UPDATE",[company,saleId])).rows[0];
  if(sale.invoiceReference&&!job)throw new AppError(409,'ALREADY_LINKED','La venta ya tiene comprobante vinculado.');
  if(job?.status==='authorized')return job;
  if(job?.status==='unknown'||job?.status==='processing')throw new AppError(409,'MUST_RECONCILE','Respuesta incierta: consultá el resultado antes de reintentar.');
  if(!job){job={id:randomUUID(),attempts:[]};await c.query("INSERT INTO obal_fiscal_jobs(id,sale_id,company,environment,status,request) VALUES($1,$2,$3,'simulation','queued',$4)",[job.id,saleId,company,{saleId,total:sale.total,fiscal:sale.fiscal,lines:sale.lines}]);}
  let status='authorized',response={...simulatedInvoice(sale),reference:'SIM-'+job.id.slice(0,8).toUpperCase(),authorizedAt:at(),validFiscal:false,amount:sale.total};
  if(scenario==='rejection'){status='rejected';response={code:'SIM_INVALID_RECEIVER',message:'Receptor rechazado en simulación. Corregí datos y reintentá la misma operación.'}}
  if(scenario==='unavailable'){status='queued';response={code:'SIM_SERVICE_DOWN',message:'Servicio no disponible antes del envío. Venta conservada; puede reintentarse.'}}
  if(['ok','timeout'].includes(scenario))await c.query('INSERT INTO obal_fiscal_simulator(job_id,receipt) VALUES($1,$2) ON CONFLICT(job_id) DO NOTHING',[job.id,response]);
  if(scenario==='timeout'){status='unknown';response={code:'SIM_TIMEOUT',message:'Se perdió la respuesta. Consultar antes de emitir de nuevo.'}}
  const attempts=[...job.attempts,{at:at(),status,code:response.code||'SIM_OK'}];
  return (await c.query('UPDATE obal_fiscal_jobs SET status=$2,response=$3,attempts=$4,updated_at=now() WHERE id=$1 RETURNING *',[job.id,status,response,JSON.stringify(attempts)])).rows[0];
 });
}
export async function reconcile({company,saleId}){return tx(async c=>{
 const job=(await c.query("SELECT * FROM obal_fiscal_jobs WHERE company=$1 AND sale_id=$2 AND environment='simulation' FOR UPDATE",[company,saleId])).rows[0];
 if(!job)throw new AppError(404,'JOB_NOT_FOUND','No hay envío registrado para consultar.');
 if(job.status==='authorized')return job;
 const receipt=(await c.query('SELECT receipt FROM obal_fiscal_simulator WHERE job_id=$1',[job.id])).rows[0]?.receipt;
 if(!receipt)return job; // Not found is not proof of rejection; preserve uncertainty.
 return (await c.query("UPDATE obal_fiscal_jobs SET status='authorized',response=$2,attempts=$3,updated_at=now() WHERE id=$1 RETURNING *",[job.id,receipt,JSON.stringify([...job.attempts,{at:at(),status:'authorized',code:'RECOVERED_BY_QUERY'}])])).rows[0];
})}

export function simulatedInvoice(sale){
 const f=sale.fiscal||{},condition=f.condition||'Consumidor final';
 const letter=suggestedClass('Responsable inscripto',condition==='Monotributo'?'Monotributista':condition);
 const cuit=String(f.cuit||'').replace(/[ -]/g,'');
 if((cuit||letter==='A')&&(!validCuit(cuit)||/^0+$/.test(cuit)))throw new AppError(422,'INVALID_CUIT','Revisá el CUIT del receptor.');
 if(!['Responsable inscripto','Monotributo','Monotributista','Exento','Consumidor final'].includes(condition))throw new AppError(422,'CONDITION','Verificá la condición fiscal.');
 if(f.type?.startsWith('Factura ')&&f.type!=='Factura '+letter+' demo')throw new AppError(422,'LETTER','La letra no coincide con la condición del receptor.');
 const point=sale.company?profile(sale.company).point:null;
 return {pointOfSale:point?String(point).padStart(5,'0'):null,letter,kind:'Factura '+letter,condition,cuit,customer:f.registry?.cuit===cuit?f.registry.name:sale.client,address:f.registry?.cuit===cuit?f.registry.address:'',tax:sale.taxPreview||null,notes:[],sandboxOnly:true};
}
export function withCredit(receipt,{amount,reason,requestId},actorId){
 if(!receipt?.sandboxOnly||receipt.validFiscal!==false||!['A','B'].includes(receipt.letter))throw new AppError(409,'NO_INVOICE','Se necesita una factura de prueba A o B.');
 const cents=Math.round(amount*100),text=String(reason||'').trim();
 if(typeof amount!=='number'||!Number.isSafeInteger(cents)||amount!==cents/100||cents<=0||text.length<3||text.length>200||!/^\w{8}-[\da-f-]{27}$/i.test(requestId))throw new AppError(422,'BAD_CREDIT','Revisá importe y motivo de la nota.');
 const prior=receipt.notes.find(n=>n.requestId===requestId);
 if(prior){
  if(prior.cents!==cents||prior.reason!==text)throw new AppError(409,'CONFLICT','La solicitud original tenía otros datos.');
  return receipt;
 }
 const available=Math.round(receipt.amount*100)-receipt.notes.reduce((a,n)=>a+n.cents,0);
 if(!Number.isSafeInteger(available)||cents>available)throw new AppError(409,'OVER_CREDIT','El importe supera el saldo de la factura.');
 const note={pointOfSale:receipt.pointOfSale??null,requestId,actorId,reason:text,cents,at:at(),kind:'Nota de crédito '+receipt.letter,reference:'NC-'+receipt.reference+'-'+(receipt.notes.length+1),original:receipt.reference,validFiscal:false};
 return {...receipt,notes:[...receipt.notes,note]};
}
export async function credit(input,actorId){
 if(process.env.FISCAL_MODE!=='simulation'||process.env.FISCAL_LIVE_ENABLED==='true')throw new AppError(422,'BLOCKED','Solo se permite simular.');
 return tx(async c=>{
  const job=(await c.query("SELECT * FROM obal_fiscal_jobs WHERE company=$1 AND sale_id=$2 AND environment='simulation' AND status='authorized' FOR UPDATE",[input.company,input.saleId])).rows[0];
  if(!job)throw new AppError(409,'NO_JOB','Falta factura de prueba.');
  const response=withCredit(job.response,input,actorId);
  if(response!==job.response){
   await c.query('UPDATE obal_fiscal_jobs SET response=$2,updated_at=now() WHERE id=$1',[job.id,response]);
   await c.query('UPDATE obal_fiscal_simulator SET receipt=$2 WHERE job_id=$1',[job.id,response]);
  }
  return {...job,response};
 });
}
