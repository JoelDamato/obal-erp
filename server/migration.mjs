import {readFullState} from './history-storage.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {pool,tx,AppError} from './db.mjs';
import {assertDirector} from './access.mjs';
import {permit} from './auth.mjs';
import {validateState} from './store.mjs';
import {persistPayload} from './persist.mjs';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const round=n=>Math.round(n*100)/100;
export function inspectMigration(state,company,rows){
 const errors=[],warnings=[],items=[],codes=new Set(),existing=new Map(state.products.map(p=>[p.code,p])),aliases=new Map();
 for(const p of state.products)for(const code of [p.code,p.barcode,...(p.barcodes||[])].filter(Boolean))aliases.set(code,p.code);
 if(!Array.isArray(rows)||!rows.length||rows.length>5000)return {errors:[{row:0,message:'Se requieren entre 1 y 5.000 filas.'}],warnings,items,totals:{}};
 const totals={newProducts:0,existingProducts:0,units:0,kg:0,referenceCost:0};
 rows.forEach((raw,i)=>{
  const error=message=>errors.push({row:i+2,message});
  if(!raw||typeof raw!=='object'){error('Fila inválida');return}
  const code=typeof raw.code==='string'?raw.code.trim():'';
  if(!code||code.length>100){error('Código obligatorio de hasta 100 caracteres');return}
  if(codes.has(code))error('Código repetido: '+code);codes.add(code);
  if(aliases.has(code)&&aliases.get(code)!==code)error('Coincide con un código del lector de '+aliases.get(code));
  const p=existing.get(code),unit=p?.unit||raw.unit;
  if(!['un','kg'].includes(unit))error('Unidad debe ser un o kg');
  if(typeof raw.quantity!=='number'||!Number.isFinite(raw.quantity)||raw.quantity<0||raw.quantity>1e9||unit==='un'&&!Number.isInteger(raw.quantity))error('Stock inválido: unidades enteras o kg, sin importes negativos');
  if(Number.isFinite(raw.quantity)&&Math.abs(raw.quantity*100-Math.round(raw.quantity*100))>0.00001)error('La cantidad admite hasta dos decimales');
  if(p&&raw.quantity<(p.reserved?.[company]||0))error('Stock inferior a lo reservado');
  if(p&&Object.entries(p.locationStock?.[company]||{}).filter(([name])=>name!=='Sin asignar').reduce((n,[,qty])=>n+qty,0)>raw.quantity)error('El total es menor que las ubicaciones identificadas: conciliá el stock por ubicación antes de importar');
  const item={code,quantity:raw.quantity,unit,existingId:p?.id??null,before:p?.stock[company]||0};
  if(!p){
   for(const k of ['brand','color','variant2','description'])if(raw[k]!=null){if(typeof raw[k]!=='string'||raw[k].length>(k==='description'?1000:200))error('Revisá '+k);else item[k]=raw[k].trim()}
   for(const k of ['minStock','maxStock'])if(raw[k]!==undefined){if(raw[k]!==null&&(typeof raw[k]!=='number'||!Number.isFinite(raw[k])||raw[k]<0||raw[k]>1e9||unit==='un'&&!Number.isInteger(raw[k])))error('Revisá '+k);item[k]=raw[k]}
   if(item.minStock!=null&&item.maxStock!=null&&item.maxStock<item.minStock)error('Máximo inferior al mínimo');
   for(const k of ['name','variant','supplier','category','material']){if(typeof raw[k]!=='string'||!raw[k].trim()||raw[k].length>200)error('Falta '+k+' o supera 200 caracteres');item[k]=typeof raw[k]==='string'?raw[k].trim():''}
   for(const k of ['cost','pack','pack2','bulk']){if(typeof raw[k]!=='number'||!Number.isFinite(raw[k])||raw[k]<=0||raw[k]>1e9||(k!=='cost'&&unit==='un'&&!Number.isInteger(raw[k])))error(k+' debe ser positivo y válido');item[k]=raw[k]}
   if(!Array.isArray(raw.prices)||raw.prices.length!==4||raw.prices.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<=0||n>1e12))error('Se requieren cuatro precios positivos, totales por presentación');item.prices=raw.prices;totals.newProducts++;
  }else{totals.existingProducts++;if(Object.keys(raw).some(k=>!['code','quantity','unit'].includes(k)))warnings.push({row:i+2,message:'Producto existente: sólo cambia stock; ficha y precios se conservan.'});}
  items.push(item);if(Number.isFinite(raw.quantity)){totals[unit==='kg'?'kg':'units']+=raw.quantity;totals.referenceCost+=raw.quantity*(p?.cost||raw.cost||0)}
 });
 for(const k of ['units','kg','referenceCost'])totals[k]=round(totals[k]);
 return {errors,warnings,items,totals};
}
export async function previewMigration(actor,input){
 permit(actor,['Dirección'],input.company);
 const {company,source,cutoverDate,rows}=input;
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if(typeof source!=='string'||!source.trim()||source.length>200||typeof cutoverDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(cutoverDate)||!Number.isFinite(Date.parse(cutoverDate))||new Date(cutoverDate).toISOString().slice(0,10)!==cutoverDate||cutoverDate>today)throw new AppError(422,'INVALID_MIGRATION','Informá origen y fecha de corte válida, hasta hoy');
 const state=(await pool.query("SELECT revision,payload FROM obal_state WHERE id='main'")).rows[0],report=inspectMigration(state.payload,company,rows);
 if(report.errors.length)return {valid:false,report:{...report,items:[]}};
 const fingerprint=digest({company,cutoverDate,rows:rows.map(r=>Object.fromEntries(Object.entries({...r,code:r.code.trim()}).sort(([a],[b])=>a.localeCompare(b)))).sort((a,b)=>a.code.localeCompare(b.code))}),id=randomUUID(),summary={errors:[],warnings:report.warnings,totals:report.totals};
 const saved=(await pool.query("INSERT INTO obal_migration_batches(id,company,created_by,revision,fingerprint,source,cutover_date,payload,report) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(company,fingerprint) DO UPDATE SET revision=CASE WHEN obal_migration_batches.state='preview' THEN excluded.revision ELSE obal_migration_batches.revision END,payload=CASE WHEN obal_migration_batches.state='preview' THEN excluded.payload ELSE obal_migration_batches.payload END,report=CASE WHEN obal_migration_batches.state='preview' THEN excluded.report ELSE obal_migration_batches.report END RETURNING id,state,revision,report",[id,company,actor.id,state.revision,fingerprint,source.trim(),cutoverDate,JSON.stringify(report.items),summary])).rows[0];
 return {valid:true,...saved,revision:Number(saved.revision),rows:report.items.map(({code,before,quantity,existingId})=>({code,before,quantity,action:existingId===null?'Crear':'Stock',difference:round(quantity-before)}))};
}
export async function applyMigration(actor,{id,revision,confirmedTotals}){
 permit(actor,['Dirección']);if(typeof id!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(id)||!Number.isInteger(revision))throw new AppError(422,'INVALID_MIGRATION','Vista previa requerida');
 return tx(async c=>{
  await c.query('SELECT pg_advisory_xact_lock(7311801)');const admin=await assertDirector(c,actor);
  const batch=(await c.query('SELECT * FROM obal_migration_batches WHERE id=$1 FOR UPDATE',[id])).rows[0];if(!batch)throw new AppError(404,'NOT_FOUND','Importación no encontrada');permit({...actor,companies:admin.companies},['Dirección'],batch.company);
  if(batch.state==='applied')return {...batch.result,replayed:true};
  if(confirmedTotals!==true)throw new AppError(422,'RECONCILE_REQUIRED','Revisá los totales contra la exportación de origen');
  const state=await readFullState(c,true);
  if(state.revision!==revision||Number(batch.revision)!==revision)throw new AppError(409,'STALE_MIGRATION','Hubo movimientos desde la revisión. Volvé a cargar el archivo y revisá las diferencias; no se aplicó nada.');
  const d=structuredClone(state.payload),check=inspectMigration(d,batch.company,batch.payload);if(check.errors.length)throw new AppError(422,'INVALID_MIGRATION','La carga dejó de ser válida');
  let nextId=d.products.reduce((n,p)=>typeof p.id==='number'?Math.max(n,p.id):n,0)+1;
  for(const r of batch.payload){let p=d.products.find(p=>p.code===r.code);if(!p){p={id:nextId++,code:r.code,name:r.name,variant:r.variant,supplier:r.supplier,category:r.category,material:r.material,brand:r.brand||'',color:r.color||'',variant2:r.variant2||'',description:r.description||'',minStock:r.minStock??null,maxStock:r.maxStock??null,unit:r.unit,cost:r.cost,pack:r.pack,pack2:r.pack2,bulk:r.bulk,prices:r.prices,pricingVersion:2,stock:{Obal:0,'Villa Allende':0},reserved:{Obal:0,'Villa Allende':0},countControl:{},countRevision:{},avg:0,coverage:10,safety:3,lead:4,icon:'□'};d.products.push(p)}
   const delta=round(r.quantity-(p.stock[batch.company]||0));p.stock[batch.company]=r.quantity;
   p.locationStock??={};p.locationStock[batch.company]??={'Sin asignar':r.quantity-delta};p.locationStock[batch.company]['Sin asignar']=round((p.locationStock[batch.company]['Sin asignar']||0)+delta);
   if(delta)d.movements.unshift({id:p.id,delta,type:'Migración inicial',reason:'Lote '+id,company:batch.company,date:new Date().toISOString(),cutoverDate:batch.cutover_date});
  }
  d.audit.unshift({date:new Date().toISOString(),user:actor.name,company:batch.company,action:'Migración validada',detail:id+' · '+batch.source});validateState(d);
  await persistPayload(c,state.payload,d,state.revision+1);const result={applied:true,id,revision:state.revision+1,rows:batch.payload.length,totals:batch.report.totals};
  await c.query("UPDATE obal_migration_batches SET state='applied',applied_at=now(),applied_by=$2,result=$3 WHERE id=$1",[id,actor.id,result]);
  await c.query("INSERT INTO obal_access_audit(actor_id,action,detail) VALUES($1,'migration-applied',$2)",[actor.id,{id,company:batch.company,rows:batch.payload.length,revision:result.revision}]);return result;
 });
}
