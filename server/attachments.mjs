import {createHash,randomUUID} from 'node:crypto';
import {pool,AppError} from './db.mjs';
import {permit} from './auth.mjs';
export async function detachEvidence(client,payload){
 for(const key of ['requests','movements','costReviews','receipts','staffFiles'])for(const row of payload[key]||[]){
  if(typeof row.photo!=='string'||!row.photo.startsWith('data:'))continue;
  const m=row.photo.match(/^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/);if(!m||!['Obal','Villa Allende'].includes(row.company))throw new AppError(422,'INVALID_EVIDENCE','Adjunto o empresa inválidos');
  const bytes=Buffer.from(m[2],'base64');if(bytes.length>1e6)throw new AppError(422,'EVIDENCE_TOO_LARGE','Adjunto de hasta 1 MB');
  const hash=createHash('sha256').update(bytes).digest('hex'),id=randomUUID();
  const saved=(await client.query('INSERT INTO obal_attachments(id,company,mime,sha256,data) VALUES($1,$2,$3,$4,$5) ON CONFLICT(company,sha256) DO UPDATE SET sha256=excluded.sha256 RETURNING id',[id,row.company,m[1],hash,bytes])).rows[0];row.photo='/api/attachments/'+saved.id;
 }
}
export async function readEvidence(actor,id){permit(actor,['Dirección','Administración','Coordinación','Compras y stock']);if(!/^[0-9a-f-]{36}$/i.test(id))throw new AppError(404,'NOT_FOUND','Adjunto no encontrado');const row=(await pool.query('SELECT company,mime,data FROM obal_attachments WHERE id=$1',[id])).rows[0];if(!row)throw new AppError(404,'NOT_FOUND','Adjunto no encontrado');permit(actor,null,row.company);if(actor.role!=='Dirección'&&(await pool.query("SELECT 1 FROM obal_state WHERE id='main' AND payload->'staffFiles' @> jsonb_build_array(jsonb_build_object('photo',$1::text))",['/api/attachments/'+id])).rowCount)throw new AppError(403,'FORBIDDEN','Archivo reservado a Dirección');return row;}
