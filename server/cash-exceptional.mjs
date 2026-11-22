import {pool,AppError} from './db.mjs';
import {permit} from './auth.mjs';
export async function suspendedCashSessions(actor,company){
 permit(actor,['Dirección','Administración','Coordinación'],company);
 if(!actor.companies.includes(company))throw new AppError(403,'COMPANY_FORBIDDEN','Seleccioná una empresa habilitada');
 const rows=(await pool.query(`SELECT s->>'id' AS id FROM obal_state d CROSS JOIN LATERAL jsonb_array_elements(d.payload->'cashSessions') s JOIN obal_members m ON m.user_id=s->>'userId' WHERE d.id='main' AND s->>'company'=$1 AND s->>'state'<>'closed' AND m.active=false`,[company])).rows;
 return {sessionIds:rows.map(r=>r.id)};
}
// Called inside the same writer transaction as commands; client flags are never authority.
export async function prepareExceptionalCash(c,actor,state,cmd){
 if(cmd.action==='approveCash'){
  const a=state.cashApprovals.find(a=>a.id===cmd.args[0]);if(a?.exceptional)throw new AppError(409,'EXCEPTIONAL_REVIEW_REQUIRED','Usá la revisión de cierre excepcional con motivo.');
 }
 if(!['requestExceptionalClose','reviewExceptionalClose'].includes(cmd.action))return;
 const form=cmd.args[0]?.fields;if(!form||typeof form!=='object')throw new AppError(422,'INVALID_CLOSE','Completá el formulario de cierre');
 const review=cmd.action==='reviewExceptionalClose',approval=review?state.cashApprovals.find(a=>a.id===cmd.args[1]&&a.company===cmd.company):null;
 const session=state.cashSessions.find(s=>s.id===(review?approval?.sessionId:cmd.args[1])&&s.company===cmd.company);
 if(!session||session.state==='closed'||!session.userId)throw new AppError(409,'CASH_NOT_AVAILABLE','Sesión no disponible para cierre excepcional');
 if(review&&(!approval?.exceptional||approval.state!=='Pendiente'))throw new AppError(409,'CLOSE_NOT_PENDING','Cierre ya resuelto o no disponible');
 if(review&&approval.byId===actor.id)throw new AppError(403,'SELF_APPROVAL','Otra persona habilitada debe autorizar o rechazar el cierre');
 if(review&&!['approve','reject'].includes(form.decision))throw new AppError(422,'INVALID_DECISION','Elegí autorizar o rechazar');
 const reason=review?form.reviewReason:form.reason;
 if(typeof reason!=='string'||!reason.trim()||reason.length>1000)throw new AppError(422,'REASON_REQUIRED','Ingresá el motivo (hasta 1.000 caracteres)');
 if(!review){const amount=Number(form.amount);if(!['string','number'].includes(typeof form.amount)||String(form.amount).trim()===''||!Number.isFinite(amount)||amount<0||amount>999999999999||Math.abs(amount*100-Math.round(amount*100))>0.001)throw new AppError(422,'INVALID_COUNT','Ingresá efectivo contado válido, con hasta dos decimales');if(form.reference!=null&&(typeof form.reference!=='string'||form.reference.length>200))throw new AppError(422,'INVALID_REFERENCE','Referencia de hasta 200 caracteres');}
 const member=(await c.query('SELECT active FROM obal_members WHERE user_id=$1 FOR SHARE',[session.userId])).rows[0];
 if((!review||form.decision==='approve')&&member?.active!==false)throw new AppError(409,'OWNER_NOT_SUSPENDED','El usuario debe estar suspendido. Revisá el estado de acceso.');
}
