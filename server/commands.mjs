import '../dist/list-math.js';
import {readFullState} from './history-storage.mjs';
import {prepareExceptionalCash} from './cash-exceptional.mjs';
import {checkoutFast} from './checkout-fast.mjs';
import {prepareStation} from './stations.mjs';
import {createHash} from 'node:crypto';
import {tx,AppError} from './db.mjs';
import {execute,commandRoles,concurrent} from './command-engine.mjs';
import {permit} from './auth.mjs';
import {persistPayload} from './persist.mjs';
import {validateState} from './store.mjs';
import {hideTreasury} from './treasury-visibility.mjs';
export {commandRoles};
export function projectState(state,actor){
 return projectFreshState(state.payload?{...state,payload:structuredClone(state.payload)}:state,actor);
}
// Consumes an exclusively owned, freshly parsed DB result. Never pass shared or command state.
export function projectFreshState(state,actor){if(!state.payload)return state;const p=state.payload;delete p.__history;const scopes=actor.companies;
 for(const [k,v]of Object.entries(p)){if(Array.isArray(v))p[k]=v.filter(r=>!r?.company||scopes.includes(r.company));else if(v&&typeof v==='object'&&('Obal'in v||'Villa Allende'in v))p[k]=Object.fromEntries(Object.entries(v).filter(([c])=>scopes.includes(c)));}
 for(const product of p.products){for(const key of ['stock','reserved','countControl','countRevision','exampleAttributes','locationStock'])if(product[key]&&typeof product[key]==='object')product[key]=Object.fromEntries(Object.entries(product[key]).filter(([c])=>scopes.includes(c)));}
 if(actor.role==='Depósito'){const empty=Object.fromEntries(Object.entries(p).filter(([,v])=>Array.isArray(v)).map(([k])=>[k,[]]));const keys=['id','pricingVersion','code','name','variant','variant2','unit','supplier','material','category','brand','color','description','stock','reserved','locationStock','minStock','maxStock','countControl','countRevision','exampleAttributes'];return {...state,payload:{...empty,company:scopes.includes(p.company)?p.company:scopes[0],products:p.products.map(row=>Object.fromEntries(keys.filter(k=>k in row).map(k=>[k,row[k]]))),stockObservations:p.stockObservations||[]}};}
 if(actor.role!=='Dirección'){for(const list of p.priceLists||[])delete list.token;p.staff=[];p.staffPayments=[];p.staffFiles=[];}
 hideTreasury(p,actor.role);
 if(actor.role==='Caja'){
  // Cashiers receive final unit amounts only, including on compact cart refreshes.
  const rules=(p.priceLists||[]).filter(r=>r.automatic);
  for(const product of p.products){
   product.registerRates=Object.fromEntries(rules.map(r=>[r.id,globalThis.obalListPrice(product,r.markup)]));
  }
  p.priceLists=rules.map(({id,company,name,minimum,automatic})=>({id,company,name,minimum,automatic}));
  p.bankAccounts=(p.bankAccounts||[]).map(({id,company,name,methods})=>({id,company,name,methods}));if(p.sales)p.sales=p.sales.filter(s=>s.userId===actor.id).map(({bankMovements,destinationHistory,...s})=>s);if(p.cashSessions)p.cashSessions=p.cashSessions.filter(s=>s.userId===actor.id);if(p.cashApprovals)p.cashApprovals=p.cashApprovals.filter(s=>s.byId===actor.id);for(const k of ['expenses','generalExpenses','cheques','audit','supplierQuotes','orders','receipts','costReviews','staff','staffPayments','staffFiles','priceHistory','supplierPayments','treasuryEntries','treasuryOpenings'])p[k]=[];const redact=value=>{if(!value||typeof value!=='object')return;for(const key of Object.keys(value)){if(/cost|margin|profit/i.test(key)&&!(Array.isArray(value[key])&&value[key].length===0))delete value[key];else redact(value[key])}};redact(p);}
 p.company=scopes.includes(p.company)?p.company:scopes[0];return {...state,payload:p};
}
let commandQueue=Promise.resolve();
export function command(actor,input){const next=commandQueue.then(async()=>{for(let attempt=0;;attempt++){try{return await applyCommand(actor,input)}catch(e){if(attempt>=2||!['55P03','40001','40P01'].includes(e.code))throw e;await new Promise(resolve=>setTimeout(resolve,100+Math.random()*200));}}});commandQueue=next.catch(()=>{});return next;}
async function applyCommand(actor,input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new AppError(422,'INVALID_COMMAND','Operación inválida');const cmd=structuredClone(input);if(!Object.hasOwn(commandRoles,cmd.action))throw new AppError(404,'UNKNOWN_COMMAND','Operación no disponible');permit(actor,commandRoles[cmd.action],cmd.company);
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cmd.requestId)||!Number.isInteger(cmd.revision)||!Array.isArray(cmd.args)||cmd.args.length>4)throw new AppError(422,'INVALID_COMMAND','Operación inválida');
 if(['approveCash','approveAdjustment'].includes(cmd.action)&&typeof cmd.args[1]!=='boolean')throw new AppError(422,'INVALID_DECISION','La autorización debe ser una decisión explícita');
 const hash=createHash('sha256').update(JSON.stringify(cmd)).digest('hex');
 if(cmd.action==='checkout'&&cmd.responseMode==='delta')return projectState(await checkoutFast(actor,cmd,hash),actor);
 return tx(async c=>{
  await c.query('SELECT pg_advisory_xact_lock(7311801)');
  const membership=(await c.query('SELECT active,role,companies,stations FROM obal_members WHERE user_id=$1 FOR SHARE',[actor.id])).rows[0];if(!membership?.active||membership.role!==actor.role||!membership.companies.includes(cmd.company))throw new AppError(403,'ACCESS_CHANGED','El acceso cambió. Volvé a iniciar sesión.');
  const old=await readFullState(c,true);if(!old)throw new AppError(409,'NOT_INITIALIZED','Base operativa pendiente de inicialización');
  const replay=(await c.query('SELECT * FROM obal_commands WHERE request_id=$1',[cmd.requestId])).rows[0];if(replay){if(replay.actor_id!==actor.id||replay.payload_hash!==hash)throw new AppError(409,'KEY_REUSED','La clave pertenece a otra operación');return {...replay.result,replayed:true,...projectState(old,actor)}}
  if(cmd.revision!==old.revision&&!concurrent.has(cmd.action))throw new AppError(409,'STALE_EDIT','Los datos cambiaron. Actualizá y revisá esta edición; no se sobrescribió ningún dato.');
  // Requests use stable IDs. Legacy index-based edits are allowed only at the exact revision.
  if(cmd.action==='linkSaleInvoice'){const id=cmd.args[1];if((await c.query("SELECT 1 FROM obal_fiscal_jobs WHERE company=$1 AND sale_id=$2 AND (status IN ('unknown','processing') OR (environment='production' AND status='authorized'))",[cmd.company,id])).rowCount)throw new AppError(409,'MUST_RECONCILE','Consultá el resultado fiscal antes de vincular otra referencia');}
  await prepareExceptionalCash(c,actor,old.payload,cmd);
  const working=structuredClone(old.payload);prepareStation(actor,membership,working,cmd);let result;try{result=await execute(working,actor,cmd)}catch(e){if(e.status)throw e;throw new AppError(422,'INVALID_OPERATION','Revisá los datos y el estado de la operación. No se aplicaron cambios.')}validateState(result.payload);
  for(const [key,rows]of Object.entries(old.payload)){if(!Array.isArray(rows))continue;const inaccessible=rows.filter(r=>r?.company&&!actor.companies.includes(r.company));const updated=result.payload[key];for(const r of inaccessible)if(!updated?.some(n=>JSON.stringify(n)===JSON.stringify(r)))throw new AppError(403,'COMPANY_FORBIDDEN','No se permiten cambios en otra empresa');}
  const authorized=(await c.query("SELECT sale_id,company,response FROM obal_fiscal_jobs WHERE status='authorized' AND environment='simulation' AND NOT (response ? 'sandboxOnly')")).rows;for(const j of authorized){const sale=result.payload.sales.find(s=>s.id===j.sale_id&&s.company===j.company);if(sale){sale.invoiceReference=j.response.reference;sale.documentStatus='invoiced'}}
  const revision=old.revision+1;await persistPayload(c,old.payload,result.payload,revision);
  const receipt={saved:true,revision,message:result.message,saleId:result.sale?.id||null};await c.query('INSERT INTO obal_commands(request_id,actor_id,payload_hash,result) VALUES($1,$2,$3,$4)',[cmd.requestId,actor.id,hash,receipt]);await c.query("INSERT INTO obal_access_audit(actor_id,action,detail) VALUES($1,$2,$3)",[actor.id,cmd.action,{requestId:cmd.requestId,company:cmd.company,revision}]);return {...receipt,...projectState({revision,payload:result.payload},actor)};
 });
}
export async function syncFiscal(){return tx(async c=>{await c.query('SELECT pg_advisory_xact_lock(7311801)');const old=await readFullState(c,true);if(!old)return;const jobs=(await c.query("SELECT sale_id,company,response FROM obal_fiscal_jobs WHERE status='authorized' AND environment='simulation' AND NOT (response ? 'sandboxOnly')")).rows;let changed=false;for(const j of jobs){const s=old.payload.sales.find(s=>s.id===j.sale_id&&s.company===j.company);if(s&&s.invoiceReference!==j.response.reference){s.invoiceReference=j.response.reference;s.documentStatus='invoiced';old.payload.customerOrders.filter(o=>o.saleId===s.id&&o.company===s.company).forEach(o=>o.invoiced=true);changed=true}}if(changed){await persistPayload(c,{},old.payload,old.revision+1)}})}
