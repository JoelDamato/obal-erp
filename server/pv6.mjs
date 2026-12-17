import {randomUUID,createHash} from 'node:crypto';
import QRCode from 'qrcode';
import {pool,tx,AppError} from './db.mjs';
import {readFullState} from './history-storage.mjs';
import {persistPayload} from './persist.mjs';
import {cached,soap,lookup} from './registry.mjs';
import {encodeRequest} from './wsfe-documents.mjs';
import {validCuit} from './fiscal.mjs';

import {profile} from './issuers.mjs';
export function fiscalService(company){
const {issuer,point,credential,setting,scope,address,iibb}=profile(company);
const label=point?String(point).padStart(5,'0'):'pendiente';
const ns='http://ar.gov.afip.dif.FEV1/';
const endpoint='https://servicios1.afip.gov.ar/wsfev1/service.asmx';
const dateAR=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format().replaceAll('-','');
const fail=(message,code='PV6_CHECK')=>{throw new AppError(409,code,message)};
const array=x=>[x||[]].flat();
const cents=v=>Math.round(Number(v)*100);
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const mode=()=>process.env.VERCEL_ENV==='production'&&point&&credential&&['read','live'].includes(setting)?setting:'off';
const summary=r=>array(r?.Observaciones?.Obs||r?.Errors?.Err).map(o=>String(o.Code)+' '+String(o.Msg)).join(' / ').slice(0,420);
async function arcaStep(stage,fn){
 try{return await fn()}catch(e){
  if(e instanceof AppError)throw e;
  const reason=String(e.cause?.code||e.code||e.name).replace(/[^a-zA-Z0-9_]/g,'').slice(0,45);
  throw new AppError(503,stage+'_'+reason,'No se pudo completar la consulta de ARCA ('+stage+'). Revisá el estado antes de continuar.');
 }
}
async function connect(){
 if(mode()==='off')fail('Servicio WSFE de producción pendiente de habilitación.');
 const {token,sign}=await arcaStep('WSAA',()=>cached(JSON.parse(credential),'wsfe',company));
 if(!token||!sign||/[<&]/.test(token+sign))fail('Credencial WSAA inválida.');
 return async (method,xml='')=>{
  if(method==='FECAESolicitar'&&mode()!=='live')fail('Emisión desactivada.');
  const result=await arcaStep(method,()=>soap(endpoint,ns+method,`<${method} xmlns="${ns}"><Auth><Token>${token}</Token><Sign>${sign}</Sign><Cuit>${issuer}</Cuit></Auth>${xml}</${method}>`));
  const r=result[method+'Response']?.[method+'Result'];
  if(!r||r.Errors?.Err)fail(summary(r)||'ARCA no devolvió una respuesta válida.');
  return r;
 };
}
async function last(call,type){
 const r=await call('FECompUltimoAutorizado',`<PtoVta>${point}</PtoVta><CbteTipo>${type}</CbteTipo>`);
 if(+r.PtoVta!==point||+r.CbteTipo!==type||!/^\d{1,8}$/.test(r.CbteNro))fail('No se pudo verificar la numeración del '+label+'.');
 return Number(r.CbteNro);
}
async function verifyPoint(call){
 const r=await call('FEParamGetPtosVenta');
 const pv=array(r.ResultGet?.PtoVenta).find(v=>+v.Nro===point);
 if(!pv||pv.Bloqueado!=='N'||(pv.FchBaja&&pv.FchBaja!=='NULL')||!/^CAE(?:$|\s)/.test(pv.EmisionTipo))fail('ARCA no confirmó el '+label+' activo y habilitado para CAE.');
 return pv.EmisionTipo;
}
async function checkPoint(){
 const call=await connect(),emission=await verifyPoint(call);
 const types=[1,6,3,8],numbers=[];
 for(const t of types)numbers.push(await last(call,t));
 return {point,issuer,emission,last:Object.fromEntries(types.map((t,i)=>[t,numbers[i]])),mode:mode(),checkedAt:new Date().toISOString()};
}
function fromSale(s,products){
 if(s?.company!==company||!/^V-\d+$/.test(s.id)||!s.cashSessionId||!s.userId||!s.timestamp||s.invoiceReference||s.cancelled||s.voided)fail('Se requiere una venta de caja de la sucursal sin factura vinculada.');
 const condition=s.fiscal?.condition,cuit=String(s.fiscal?.cuit||'').replace(/[ .-]/g,'');
 if(!['Consumidor final','Responsable inscripto','Monotributo','Exento'].includes(condition))fail('Verificá la condición fiscal.');
 if((cuit||condition!=='Consumidor final')&&(!validCuit(cuit)||/^0+$/.test(cuit)||cuit===issuer))fail('Verificá el CUIT del receptor.');
 if(!s.lines?.length||s.lines.some(l=>!(Number.isFinite(l.qty)&&Number.isFinite(l.price)&&l.qty>0&&l.price>0)||l.vatRate!=null&&+l.vatRate!==21))fail('Solo productos gravados al 21%. Revisá las líneas de venta.');
 const total=cents(s.total);
 if(!Number.isSafeInteger(total)||total<=0||s.total!==total/100||cents(s.lines.reduce((n,l)=>n+l.qty*l.price,0))!==total)fail('Los importes de la venta no coinciden.');
 if(condition==='Consumidor final'&&!cuit&&total>=1000000000)fail('Hace falta identificar al consumidor final.');
 const lines=s.lines.map(l=>({qty:l.qty,price:l.price,name:products.find(p=>p.id===l.id)?.name||l.name||String(l.id)}));
 return {saleId:s.id,total,condition,cuit,lines,letter:['Responsable inscripto','Monotributo'].includes(condition)?'A':'B'};
}
function documentFor(data,number,date=dateAR()){
 const {condition,cuit,total,original}=data;
 return encodeRequest({point,number,date,condition,cuit,groups:[{rate:21,grossCents:total}],original});
}
function classify(doc,res){
 const h=res?.FeCabResp,d=res?.FeDetResp?.FECAEDetResponse;
 if(+h?.Cuit!==+issuer||+h?.PtoVta!==point||+h?.CbteTipo!==doc.type||+h?.CantReg!==1||
 +d?.CbteDesde!==doc.number||+d?.CbteHasta!==doc.number||+d?.DocNro!==+(doc.cuit||0)||
 +d?.DocTipo!==(doc.cuit?80:99)||d?.CbteFch!==doc.date)return {status:'unknown'};
 if(h.Resultado==='R'&&d.Resultado==='R'&&!d.CAE)return {status:'rejected',message:summary(d)||'Comprobante rechazado por ARCA.'};
 if(h.Resultado!=='A'||d.Resultado!=='A'||!/^\d{14}$/.test(d.CAE)||!/^\d{8}$/.test(d.CAEFchVto)||h.Reproceso==='S')return {status:'unknown'};
 return {status:'authorized',cae:d.CAE,expires:d.CAEFchVto,message:summary(d)};
}
function matches(doc,r){
 return !!r&&r.Resultado==='A'&&/^\d{14}$/.test(r.CodAutorizacion)&&/^\d{8}$/.test(r.FchVto)&&
 +r.CbteTipo===doc.type&&+r.PtoVta===point&&+r.CbteDesde===doc.number&&+r.CbteHasta===doc.number&&
 r.CbteFch===doc.date&&+r.DocTipo===(doc.cuit?80:99)&&+r.DocNro===+(doc.cuit||0)&&
 r.MonId==='PES'&&+r.Concepto===1&&cents(r.ImpTotal)===doc.total&&cents(r.ImpNeto)===Math.round(doc.total/1.21)&&
 cents(r.ImpIVA)===doc.total-Math.round(doc.total/1.21)&&(!doc.original||(+r.CbtesAsoc?.CbteAsoc?.Nro===doc.original.number&&+r.CbtesAsoc?.CbteAsoc?.Tipo===doc.original.type&&+r.CbtesAsoc?.CbteAsoc?.PtoVta===point));
}
const ref=d=>(d.original?'NC ':'Factura ')+d.letter+' '+label+'-'+String(d.number).padStart(8,'0');
const iso=s=>s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6);
async function qr(d){
 const fields={ver:1,fecha:iso(d.date),cuit:+issuer,ptoVta:point,tipoCmp:d.type,nroCmp:d.number,importe:d.total/100,moneda:'PES',ctz:1,...(d.cuit?{tipoDocRec:80,nroDocRec:+d.cuit}:{}),tipoCodAut:'E',codAut:+d.cae};
 return QRCode.toDataURL('https://www.arca.gob.ar/fe/qr/?p='+Buffer.from(JSON.stringify(fields)).toString('base64'),{margin:4,width:320});
}

const admin=a=>['Dirección','Administración'].includes(a.role);
const guard=(s,a)=>{
 if(!s||s.company!==company||!a.companies.includes(company)||(!admin(a)&&(a.role!=='Caja'||s.userId!==a.id)))throw new AppError(403,'FORBIDDEN','Sin acceso a esta venta.');
};
const saleOf=(state,id)=>state.sales.find(s=>s.id===id&&s.company===company);
const lock=async db=>db.query('SELECT pg_advisory_xact_lock(7311801)');
async function config(db){
 const result=await db.query("SELECT detail FROM obal_access_audit WHERE action=$1 ORDER BY id DESC LIMIT 1",[scope+'.configuration']);
 const cfg=result.rows[0]?.detail;
 return cfg?.issuer===issuer&&cfg.point===point?cfg:null;
}
async function pv6Enabled(){
 return mode()==='live'&&(await config(pool))?.enabled===true;
}
async function configure(b,a){
 if(a.role!=='Dirección'||mode()!=='live')fail('Solo Dirección puede configurar la emisión habilitada.');
 if(b.enabled!==false){
  if(b.enabled!==true||typeof b.start!=='string'||b.confirm!==label||!/^20\d\d-\d\d-\d\d$/.test(b.start)||!Number.isFinite(Date.parse(b.start))||new Date(b.start).toISOString().slice(0,10)!==b.start||b.start.replaceAll('-','')>dateAR())fail('Verificá el inicio de actividades y la confirmación del punto '+label+'.');
  await checkPoint();
 }
 const location=address||String(b.address||'').trim(),registration=iibb||String(b.iibb||'').trim();
 if(b.enabled&&(location.length<6||location.length>200||!/^[-0-9. ]{6,24}$/.test(registration)||registration.replace(/\D/g,'').length<6))fail('Faltan domicilio e Ingresos Brutos.');
 const detail={address:location,iibb:registration,enabled:b.enabled,start:b.enabled?b.start:null,point,issuer,at:new Date().toISOString()};
 await tx(async db=>{
  await lock(db);
  await db.query("INSERT INTO obal_access_audit(actor_id,action,detail) VALUES($1,$3,$2)",[a.id,detail,scope+'.configuration']);
 });
 return detail;
}
async function jobs(db,id){
 const records=(await db.query("SELECT * FROM obal_fiscal_jobs WHERE company=$3 AND environment='production' AND sale_id IN ($1,$2)",[id,'NC:'+id,company])).rows;
 if(records.some(j=>j.request.point!==point||(j.request.issuer??"30715204173")!==issuer))fail('La venta tiene solicitudes de otro punto de venta.');
 return records;
}
function expose(job){
 const d=job.request;
 return {location:d.location||address,registration:d.registration||iibb,id:job.id,status:job.status,saleId:d.saleId,type:d.type,number:d.number,date:d.date,total:d.total,letter:d.letter,condition:d.condition,cuit:d.cuit,customer:d.customer,address:d.address,lines:d.lines,start:d.start,reason:d.reason,related:d.related,...job.response};
}
async function status(id,a){
 const state=(await readFullState(pool)).payload,s=saleOf(state,id);
 guard(s,a);
 const rows=await jobs(pool,id),cfg=await config(pool);
 const docs=rows.map(expose);
 for(const d of docs)if(d.status==='authorized')d.qr=await qr(d);
 let draft,problem;
 if(!docs.some(d=>d.status==='authorized')){
  try{draft=fromSale(s,state.products)}catch(e){problem=e.message}
 }
 return {docs,draft,problem,enabled:mode()==='live'&&cfg?.enabled===true};
}
async function reserve(b,a){
 const credit=b.action==='credit',id=b.saleId;
 if(mode()!=='live'||b.confirm!=='EMITIR '+label||(credit&&!admin(a)))fail('Emisión no habilitada o sin confirmación.');
 if(!(await config(pool))?.enabled)fail('Falta habilitar la emisión en Facturación y conexión.');
 const state=(await readFullState(pool)).payload,s=saleOf(state,id);
 guard(s,a);
 const key=credit?'NC:'+id:id;
 const invoice=credit?(await jobs(pool,id)).find(j=>j.sale_id===id&&j.status==='authorized'):null;
 let draft;
 if(credit){
  if(!invoice||invoice.response.reference!==s.invoiceReference||typeof b.reason!=='string'||b.reason.trim().length<5||b.reason.length>180)fail('Se requiere una factura del ERP y el motivo de la nota de crédito total.');
  const {number,type,cuit,total,letter,condition,customer,address,lines}=invoice.request;
  draft={saleId:id,total,letter,condition,cuit,customer,address,lines,related:invoice.response.reference,reason:b.reason.trim(),original:{type,number,cuit,point,balanceCents:total}};
 }else{
  draft=fromSale(s,state.products);
  if(!Number.isFinite(Date.parse(s.timestamp))||new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format(new Date(s.timestamp)).replaceAll('-','')!==dateAR())fail('Solo se admite emisión para ventas del día. Revisá esta operación con Administración.');
 }
 if(b.total!==draft.total||b.cuit!==draft.cuit||b.letter!==draft.letter||b.condition!==draft.condition)fail('La venta cambió. Volvé a abrir el comprobante.');
 const fingerprint=hash(draft);
 if(!credit){
  const receiver=draft.cuit?await lookup(company,draft.cuit):null;
  if(receiver&&(!receiver.name||!receiver.address||receiver.condition!==draft.condition&&draft.condition!=='Consumidor final'))fail('El padrón no coincide con la condición de IVA elegida.');
  draft.customer=receiver?.name||'Consumidor final';draft.address=receiver?.address||'';
 }
 const call=await connect();
 await verifyPoint(call);
 const type=documentFor(draft,1).type;
 const number=await last(call,type)+1,date=dateAR();
 const {xml}=documentFor(draft,number,date);
 const doc=await tx(async db=>{
  await lock(db);
  const cfg=await config(db);
  if(!cfg?.enabled||!cfg.start)fail('Falta habilitar la emisión en Facturación y conexión.');
  const now=(await readFullState(db)).payload,current=saleOf(now,id);
  guard(current,a);
  if(credit?current.invoiceReference!==draft.related:hash(fromSale(current,now.products))!==fingerprint)fail('Venta modificada. Revisá el comprobante.');
  const rows=await jobs(db,id),old=rows.find(j=>j.sale_id===key);
  if(old&&old.status!=='rejected')fail('Ya existe una solicitud. Consultá el resultado antes de continuar.');
  if(old&&old.request.requestId===b.requestId)fail('Solicitud ya procesada.');
  const busy=await db.query("SELECT 1 FROM obal_fiscal_jobs WHERE environment='production' AND company=$3 AND request->>'type'=$1 AND (status IN ('processing','unknown') OR (status='authorized' AND (request->>'number')::int >= $2)) LIMIT 1",[String(type),number,company]);
  if(busy.rowCount)fail('Numeración ocupada o pendiente de conciliación. Actualizá el estado. No se envió esta solicitud.');
  const request={...draft,issuer,location:cfg.address||address,registration:cfg.iibb||iibb,number,date,type,point,start:cfg.start,actor:a.id,requestId:b.requestId,at:new Date().toISOString(),digest:hash(xml)};
  await db.query(`INSERT INTO obal_fiscal_jobs (id,sale_id,company,environment,status,request)
   VALUES($1,$2,$4,'production','processing',$3)
   ON CONFLICT(company,sale_id,environment) DO UPDATE SET status='processing',request=excluded.request,response=null,updated_at=now()`,[old?.id||randomUUID(),key,request,company]);
  return request;
 });
 return {doc,call,xml};
}
async function finish(doc,result,a){
 const key=doc.original?'NC:'+doc.saleId:doc.saleId;
 const response={message:result.message||'',validFiscal:result.status==='authorized'};
 if(result.status==='authorized')Object.assign(response,{reference:ref(doc),cae:result.cae,expires:result.expires});
 await tx(async db=>{
  await lock(db);
  const audit={actor:a.id,at:new Date().toISOString(),number:doc.number,type:doc.type,requestId:doc.requestId,digest:doc.digest,status:result.status,message:response.message};
  const change=await db.query(`UPDATE obal_fiscal_jobs SET status=$2,response=$3,updated_at=now(),attempts=attempts||jsonb_build_array($4::jsonb)
    WHERE company=$6 AND environment='production' AND sale_id=$1 AND request->>'requestId'=$5 AND status IN ('unknown','processing')`,[key,result.status,response,audit,doc.requestId,company]);
  if(!change.rowCount)fail('La solicitud ya fue resuelta. Actualizá el estado.');
  if(response.validFiscal){
   const state=await readFullState(db,true),s=saleOf(state.payload,doc.saleId);
   if(!s)fail('Venta no encontrada. Conciliá con ARCA.');
   const before={sales:structuredClone(state.payload.sales),customerOrders:structuredClone(state.payload.customerOrders)};
   if(doc.original)s.creditReference=response.reference;
   else{
    s.invoiceReference=response.reference;s.documentStatus='invoiced';
    s.fiscal={...s.fiscal,status:'Autorizada por ARCA',type:'Factura '+doc.letter,cae:result.cae};
    state.payload.customerOrders.filter(o=>o.saleId===s.id&&o.company===company).forEach(o=>o.invoiced=true);
   }
   await persistPayload(db,{...state.payload,...before},state.payload,state.revision+1);
  }
  await db.query("INSERT INTO obal_access_audit(actor_id,action,detail) VALUES($1,$3,$2)",[a.id,{...audit,saleId:key,issuer,point},scope+'.result']);
 });
 return result;
}
async function reconcile(b,a){
 const s=saleOf((await readFullState(pool)).payload,b.saleId);guard(s,a);
 const j=(await jobs(pool,b.saleId)).find(j=>j.id===b.jobId);
 if(!j||!['processing','unknown'].includes(j.status))fail('No hay una solicitud pendiente para consultar.');
 const doc=j.request;
 if(Date.now()-Date.parse(doc.at)<30000)fail('Envío reciente. Esperá 30 segundos antes de consultar.');
 const call=await connect();
 const {ResultGet:r}=await call('FECompConsultar',`<FeCompConsReq><CbteTipo>${doc.type}</CbteTipo><CbteNro>${doc.number}</CbteNro><PtoVta>${point}</PtoVta></FeCompConsReq>`);
 if(!matches(doc,r))fail('Sin coincidencia segura. No se reenvió ni vinculó la operación. Revisá ambos sistemas.');
 // Another POS could have the same recipient, date and total. Never adopt an ambiguous CAE automatically.
 if(!admin(a)||b.verified!==r.CodAutorizacion)return {review:true,cae:r.CodAutorizacion,reference:ref(doc)};
 return finish(doc,{status:'authorized',cae:r.CodAutorizacion,expires:r.FchVto,message:'Conciliación manual verificada por Administración.'},a);
}
async function pv6(b,a){
 if(b.company!==company||!a.companies.includes(company))fail('Sucursal no autorizada.');
 if(['point','issuer','credential'].some(k=>Object.hasOwn(b,k)))fail('El emisor lo determina la sucursal.');
 if(b.action==='settings'){
  const cfg=await config(pool);
  const pending=admin(a)?(await pool.query("SELECT request->>'saleId' AS sale,status,request->>'number' AS number,request->>'type' AS type FROM obal_fiscal_jobs WHERE environment='production' AND company=$1 AND status IN ('processing','unknown','rejected') ORDER BY updated_at DESC LIMIT 100",[company])).rows:[];
  return {point,config:cfg,mode:mode(),pending};
 }
 if(b.action==='configure')return configure(b,a);
 if(b.action==='check'&&admin(a))return checkPoint();
 if(typeof b.saleId!=='string'||!/^V-\d{1,12}$/.test(b.saleId))fail('Identificador de venta inválido.');
 if(b.action==='status')return status(b.saleId,a);
 if(b.action==='query')return reconcile(b,a);
 if(!['invoice','credit'].includes(b.action)||typeof b.requestId!=='string'||!/^[-a-f0-9]{36}$/i.test(b.requestId))fail('Operación inválida.');
 const {doc,call,xml}=await reserve(b,a);
 let outcome;
 try{outcome=classify(doc,await call('FECAESolicitar',xml))}
 catch{outcome={status:'unknown',message:'ARCA no confirmó el resultado. Consultá sin reenviar.'}}
 return finish(doc,outcome,a);
}

return {pv6,pv6Enabled,mode,checkPoint,fromSale,documentFor,classify,matches,qr};
}
export const {pv6Enabled,mode,checkPoint,fromSale,documentFor,classify,matches,qr}=fiscalService('Obal');
export async function pv6(b,a){
 if(!a.companies.includes(b.company))throw new AppError(403,'FORBIDDEN','Sucursal no autorizada.');
 return fiscalService(b.company).pv6(b,a);
}
