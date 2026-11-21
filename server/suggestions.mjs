import {tx,AppError} from './db.mjs';
import {permit} from './auth.mjs';
import {execute} from './command-engine.mjs';
import {persistPayload} from './persist.mjs';
import {validateState} from './store.mjs';
export async function reviewSuggestion(actor,{id,decision,revision,reason}){
 permit(actor,['Dirección']);if(typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)||!['approve','reject'].includes(decision)||!Number.isInteger(revision))throw new AppError(422,'INVALID_REVIEW','Revisá la decisión');
 return tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');const member=(await c.query('SELECT * FROM obal_members WHERE user_id=$1 AND active=true FOR SHARE',[actor.id])).rows[0];if(member?.role!=='Dirección')throw new AppError(403,'ACCESS_CHANGED','Tu acceso cambió');
 const suggestion=(await c.query('SELECT * FROM obal_catalog_suggestions WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!suggestion)throw new AppError(404,'NOT_FOUND','Propuesta no encontrada');permit({...actor,companies:member.companies},['Dirección'],suggestion.company);
 if(suggestion.status!=='pending')return {status:suggestion.status,replayed:true};
 if(decision==='approve'){const state=(await c.query("SELECT revision,payload FROM obal_state WHERE id='main' FOR UPDATE")).rows[0];if(state.revision!==revision)throw new AppError(409,'STALE_EDIT','El stock cambió. Volvé a revisar la propuesta antes de confirmar.');const cmd={action:'applyBulkInventory',company:suggestion.company,requestId:id,args:[],context:{bulkDraft:{payload:{company:suggestion.company,items:suggestion.payload.rows},rows:suggestion.payload.rows.map(r=>{const p=state.payload.products.find(p=>p.code===r.code);return {existingId:p?.id,before:p?.stock[suggestion.company]||0}})}}};const result=await execute(state.payload,actor,cmd);validateState(result.payload);await persistPayload(c,state.payload,result.payload,state.revision+1);}
 else if(typeof reason!=='string'||!reason.trim()||reason.length>500)throw new AppError(422,'REASON_REQUIRED','Indicá un motivo de rechazo');
 const status=decision==='approve'?'approved':'rejected';await c.query('UPDATE obal_catalog_suggestions SET status=$2 WHERE id=$1',[id,status]);await c.query("INSERT INTO obal_access_audit(actor_id,action,detail) VALUES($1,'suggestion-reviewed',$2)",[actor.id,{id,company:suggestion.company,status,reason:decision==='reject'?reason:null}]);return {status};
 });
}
