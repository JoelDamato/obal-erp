import {hydrateHistory,readFullState,packHistory} from './history-storage.mjs';
import {createHash} from 'node:crypto';
import {pool,tx,AppError} from './db.mjs';
export function validateState(s){
 if(!s||typeof s!=='object'||!['products','sales','orders','receipts','movements','audit'].every(k=>Array.isArray(s[k])))throw new AppError(422,'INVALID_STATE','Estructura de datos inválida');
 for(const k of ['products','sales','orders']){const ids=new Set();for(const r of s[k]){if(r.id==null||ids.has(String(r.id)))throw new AppError(422,'DUPLICATE_ID','Identificadores duplicados en '+k);ids.add(String(r.id))}}
 const codes=new Map();for(const p of s.products){for(const code of [p.code,p.barcode,...(p.barcodes||[])].filter(Boolean)){if(typeof code!=='string'||codes.has(code)&&codes.get(code)!==p.id)throw new AppError(422,'DUPLICATE_BARCODE','Código compartido por varios artículos');codes.set(code,p.id)}if(!Array.isArray(p.prices)||p.prices.length!==4||p.prices.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0))throw new AppError(422,'INVALID_PRICES','Listas de precios inválidas');if(!p.stock||Object.values(p.stock).some(n=>typeof n!=='number'||!Number.isFinite(n)))throw new AppError(422,'INVALID_STOCK','Stock inválido');}
 for(const sale of s.sales){if(!Number.isFinite(sale.total)||sale.total<0||!['Obal','Villa Allende'].includes(sale.company))throw new AppError(422,'INVALID_SALE','Venta inválida')}
}
export async function readState(actor){
 if(actor?.role==='Caja'){
  const hidden=['expenses','generalExpenses','cheques','audit','supplierQuotes','orders','receipts','costReviews','staff','staffPayments','staffFiles','priceHistory','supplierPayments','treasuryEntries','treasuryOpenings'];
  const empty=JSON.stringify(Object.fromEntries(hidden.map(k=>[k,[]])));
  const r=await pool.query(`SELECT revision,(payload-$2::text[])||$3::jsonb||jsonb_build_object(
   'bankAccounts',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',v->'id','company',v->'company','name',v->'name','methods',v->'methods')) FROM jsonb_array_elements(payload->'bankAccounts') v),'[]'::jsonb),
   'sales',COALESCE((SELECT jsonb_agg(v) FROM jsonb_array_elements(payload->'sales') v WHERE v->>'userId'=$1),'[]'::jsonb),
   'cashSessions',COALESCE((SELECT jsonb_agg(v) FROM jsonb_array_elements(payload->'cashSessions') v WHERE v->>'userId'=$1),'[]'::jsonb),
   'cashApprovals',COALESCE((SELECT jsonb_agg(v) FROM jsonb_array_elements(payload->'cashApprovals') v WHERE v->>'byId'=$1),'[]'::jsonb)) AS payload FROM obal_state WHERE id='main'`,[actor.id,[...hidden,'sales','cashSessions','cashApprovals'],empty]);return (await hydrateHistory(pool,r.rows[0],actor))||{revision:0,payload:null};
 }
 const r=await pool.query("SELECT revision,payload FROM obal_state WHERE id='main'");return (await hydrateHistory(pool,r.rows[0]))||{revision:0,payload:null}}
export async function writeState(body){
 body=structuredClone(body);
 validateState(body.payload);if(!/^[0-9a-f-]{36}$/i.test(body.requestId)||!Number.isInteger(body.revision))throw new AppError(422,'INVALID_REQUEST','Identificador o revisión inválida');
 const hash=createHash('sha256').update(JSON.stringify({revision:body.revision,payload:body.payload})).digest('hex');
 return tx(async c=>{
  await c.query("SELECT pg_advisory_xact_lock(7311801)");
  const prior=await c.query('SELECT payload_hash,result FROM obal_requests WHERE request_id=$1',[body.requestId]);
  if(prior.rowCount){if(prior.rows[0].payload_hash!==hash)throw new AppError(409,'KEY_REUSED','La operación cambió; no reutilices su identificador');return prior.rows[0].result}
  const old=await c.query("SELECT revision,payload FROM obal_state WHERE id='main' FOR UPDATE");
  const revision=old.rows[0]?.revision||0;
  if(revision!==body.revision)throw new AppError(409,'REVISION_CONFLICT','Otra sesión guardó cambios. Se conserva tu borrador; recargá antes de continuar.');
  const uncertain=await c.query("SELECT sale_id,company FROM obal_fiscal_jobs WHERE status IN ('unknown','processing')");
  for(const j of uncertain.rows){const sale=body.payload.sales.find(s=>s.id===j.sale_id&&s.company===j.company);const prev=old.rows[0]?.payload.sales.find(s=>s.id===j.sale_id&&s.company===j.company);if(!sale||sale.invoiceReference!==prev?.invoiceReference)throw new AppError(409,'MUST_RECONCILE','Hay un envío fiscal incierto. Consultá el resultado antes de vincular o eliminar la venta.');}
  // Fiscal jobs are authoritative: an older UI may not unlink an authorized document.
  const jobs=await c.query("SELECT sale_id,company,response FROM obal_fiscal_jobs WHERE status='authorized' AND environment='simulation' AND NOT (response ? 'sandboxOnly')");
  for(const j of jobs.rows){const sale=body.payload.sales.find(s=>s.id===j.sale_id&&s.company===j.company);if(sale){sale.invoiceReference=j.response.reference;sale.documentStatus='invoiced';sale.fiscal={...sale.fiscal,status:'Autorizada en simulación',jobResult:j.response}}}
  if(old.rowCount)await c.query('INSERT INTO obal_snapshots(revision,payload) VALUES($1,$2) ON CONFLICT DO NOTHING',[revision,old.rows[0].payload]);
  const next=revision+1;await c.query("INSERT INTO obal_state(id,revision,payload) VALUES('main',$1,$2) ON CONFLICT(id) DO UPDATE SET revision=$1,payload=$2,updated_at=now()",[next,await packHistory(c,body.payload)]);
  const result={revision:next,saved:true};await c.query('INSERT INTO obal_requests(request_id,payload_hash,result) VALUES($1,$2,$3)',[body.requestId,hash,result]);return result;
 });
}
