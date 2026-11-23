import {readFullState} from './history-storage.mjs';
import {randomUUID} from 'node:crypto';
import {tx,pool,AppError} from './db.mjs';
const at=()=>new Date().toISOString();
export const fiscalCatalog={source:'Catálogo ilustrativo para ensayo; requiere sincronización WSFE y aprobación contable',types:[{id:1,label:'Factura A',class:'A'},{id:6,label:'Factura B',class:'B'},{id:11,label:'Factura C',class:'C'}],receiverConditions:[{id:1,label:'Responsable inscripto'},{id:6,label:'Monotributista'},{id:5,label:'Consumidor final'},{id:4,label:'Exento'}],concepts:[{id:1,label:'Productos'},{id:2,label:'Servicios'},{id:3,label:'Productos y servicios'}]};
export function validCuit(value){if(!/^\d{11}$/.test(value))return false;const n=[5,4,3,2,7,6,5,4,3,2].reduce((s,w,i)=>s+Number(value[i])*w,0);return (11-n%11)%11===Number(value[10]);}
export function suggestedClass(issuer,receiver){if(issuer==='Monotributista')return 'C';if(issuer==='Responsable inscripto')return ['Responsable inscripto','Monotributista'].includes(receiver)?'A':'B';return null}
export async function listJobs(){return (await pool.query('SELECT id,sale_id,company,environment,status,response,attempts,updated_at FROM obal_fiscal_jobs ORDER BY updated_at DESC LIMIT 200')).rows}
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
  let status='authorized',response={reference:'SIM-'+job.id.slice(0,8).toUpperCase(),authorizedAt:at(),validFiscal:false,amount:sale.total};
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
