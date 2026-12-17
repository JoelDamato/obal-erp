import {randomUUID} from 'node:crypto';
import {pool,AppError} from './db.mjs';
import {permit} from './auth.mjs';
export async function recordOperation({actor,kind='command',code='OK',requestId,duration=0,company}){
 if(!actor)return;
 await pool.query('INSERT INTO obal_operational_events(id,kind,actor_id,company,request_id,code,duration_ms,resolved_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[randomUUID(),kind,actor.id,actor.companies.includes(company)?company:null,/^[0-9a-f-]{36}$/i.test(requestId||'')?requestId:null,String(code).slice(0,80),Math.min(2147483647,Math.max(0,Math.round(duration))),kind==='command'&&duration<3000?new Date():null]);
 if(kind==='command'&&requestId)await pool.query("UPDATE obal_operational_events SET resolved_at=now(),resolution='Operación confirmada en servidor' WHERE actor_id=$1 AND request_id=$2 AND kind='client-pending' AND resolved_at IS NULL",[actor.id,requestId]);
}
export async function reportPending(actor,{requestId,company}){
 permit(actor,null,company);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requestId||''))throw new AppError(422,'INVALID_EVENT','Operación inválida');
 const confirmed=(await pool.query('SELECT 1 FROM obal_commands WHERE request_id=$1 AND actor_id=$2',[requestId,actor.id])).rowCount>0;
 await pool.query("INSERT INTO obal_operational_events(id,kind,actor_id,company,request_id,code,resolved_at) VALUES($1,'client-pending',$2,$3,$4,'RESPONSE_UNCERTAIN',$5) ON CONFLICT(actor_id,request_id) WHERE kind='client-pending' DO UPDATE SET resolved_at=CASE WHEN $5::timestamptz IS NOT NULL THEN $5 ELSE obal_operational_events.resolved_at END",[randomUUID(),actor.id,company,requestId,confirmed?new Date():null]);return {confirmed};
}
export function backupCondition(rows,now=Date.now()){
 const success=rows.find(r=>r.id==='cloud-backup'),failure=rows.find(r=>r.id==='cloud-backup-error');
 if(failure&&(!success||Date.parse(failure.at)>Date.parse(success.at)))return {status:'error',message:'Falló el último respaldo. Revisar antes de darlo por protegido.',at:failure.at};
 if(!success||success.detail?.status!=='ok')return {status:'pending',message:'No hay un respaldo verificado registrado.'};
 if(now-Date.parse(success.at)>30*3600000)return {status:'late',message:'Pasaron más de 30 horas desde el último respaldo verificado.',at:success.at};
 return {status:'ok',message:'Último respaldo verificado.',at:success.at};
}
export async function operationalStatus(actor,summary=false){
 permit(actor,['Dirección']);
 await pool.query("UPDATE obal_operational_events e SET resolved_at=now(),resolution='Resultado confirmado en servidor' WHERE kind='client-pending' AND resolved_at IS NULL AND EXISTS (SELECT 1 FROM obal_commands c WHERE c.request_id=e.request_id AND c.actor_id=e.actor_id)");
 if(summary){
  // Match the two 100-row limits in the detailed view without reading reports or percentiles.
  const {rows:[row]}=await pool.query(`SELECT
   (SELECT count(*)::int FROM (SELECT 1 FROM obal_operational_events WHERE resolved_at IS NULL AND (company IS NULL OR company=ANY($1::text[])) LIMIT 100) e) AS events,
   (SELECT count(*)::int FROM (SELECT 1 FROM obal_fiscal_jobs WHERE company=ANY($1::text[]) AND status IN ('unknown','processing') LIMIT 100) f) AS fiscal,
   (SELECT json_agg(m) FROM (SELECT id,at,detail FROM obal_maintenance WHERE id IN ('cloud-backup','cloud-backup-error')) m) AS backups`,[actor.companies]);
  return {checkedAt:new Date().toISOString(),pending:row.events+row.fiscal,backup:backupCondition(row.backups||[])};
 }
 const [events,metrics,maintenance,fiscal,migrations]=await Promise.all([
  pool.query('SELECT id,at,kind,company,request_id,code,duration_ms FROM obal_operational_events WHERE resolved_at IS NULL AND (company IS NULL OR company=ANY($1::text[])) ORDER BY at DESC LIMIT 100',[actor.companies]),
  pool.query("SELECT count(*)::int AS operations,round(percentile_cont(.95) WITHIN GROUP (ORDER BY duration_ms))::int AS p95_ms,max(duration_ms) AS max_ms FROM obal_operational_events WHERE at>now()-interval '24 hours' AND kind='command' AND (company IS NULL OR company=ANY($1::text[]))",[actor.companies]),
  pool.query("SELECT id,at,detail FROM obal_maintenance WHERE id IN ('cloud-backup','cloud-backup-error','reservations')"),
  pool.query("SELECT id,company,sale_id,status,updated_at FROM obal_fiscal_jobs WHERE company=ANY($1::text[]) AND status IN ('unknown','processing') ORDER BY updated_at LIMIT 100",[actor.companies]),
  pool.query('SELECT id,company,source,cutover_date,state,created_at,applied_at,report FROM obal_migration_batches WHERE company=ANY($1::text[]) ORDER BY created_at DESC LIMIT 30',[actor.companies])
 ]);
 return {checkedAt:new Date().toISOString(),events:events.rows,metrics:metrics.rows[0],backup:backupCondition(maintenance.rows),maintenance:maintenance.rows.find(r=>r.id==='reservations')?.at||null,fiscal:fiscal.rows,migrations:migrations.rows,externalAlertsConfigured:false};
}
export async function resolveOperationalEvent(actor,{id,reason}){
 permit(actor,['Dirección']);if(typeof id!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(id))throw new AppError(422,'INVALID_EVENT','Incidente inválido');if(typeof reason!=='string'||!reason.trim()||reason.length>500)throw new AppError(422,'REASON_REQUIRED','Indicá qué se revisó y resolvió');
 const result=await pool.query('UPDATE obal_operational_events SET resolved_at=now(),resolved_by=$2,resolution=$3 WHERE id=$1 AND resolved_at IS NULL AND (company IS NULL OR company=ANY($4::text[])) RETURNING id',[id,actor.id,reason.trim(),actor.companies]);return {resolved:result.rowCount===1};
}
