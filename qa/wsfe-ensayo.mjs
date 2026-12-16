// Standalone QA tool. No configurable URLs, no production signer, no POS writes.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {X509Certificate,createPrivateKey} from 'node:crypto';
import {XMLParser} from 'fast-xml-parser';
import {join} from 'node:path';
import {testRequest} from '../server/wsfe-test-documents.mjs';
const parser=new XMLParser({parseTagValue:false,removeNSPrefix:true});
const ns='http://ar.gov.afip.dif.FEV1/';
const cuit='30715204173';
const urls={loginCms:'https://wsaahomo.afip.gov.ar/ws/services/LoginCms',wsfe:'https://wswhomo.afip.gov.ar/wsfev1/service.asmx'};
async function soap(method,xml){
 const login=method==='loginCms';
 const res=await fetch(login?urls.loginCms:urls.wsfe,{method:'POST',redirect:'error',signal:AbortSignal.timeout(18000),
 headers:{'Content-Type':'text/xml; charset=utf-8',SOAPAction:login?'"loginCms"':'"'+ns+method+'"'},
 body:`<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>${xml}</s:Body></s:Envelope>`});
 const raw=await res.text();
 if(!res.ok||raw.length>3000000||/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('Error SOAP de homologación en '+method);
 const env=parser.parse(raw).Envelope;
 if(!login)assert.match(env.Header.FEHeaderInfo.ambiente,/homologacion/i);
 const response=env.Body[method+'Response'];
 if(login)return parser.parse(response.loginCmsReturn).loginTicketResponse.credentials;
 const result=response[method+'Result'];
 if(result.Errors?.Err)throw Error('Revisar errores de homologación en '+method+' '+JSON.stringify(result.Errors.Err).slice(0,250));
 return result;
}
async function connect(dir){
 const crt=join(dir,'wsass.pem'),key=join(dir,'wsass.key'),pass=join(dir,'pass');
 if(!existsSync(crt))throw Error('Falta el certificado de WSASS en wsass.pem. No se realizó ningún envío.');
 const cert=new X509Certificate(readFileSync(crt));
 assert.ok(cert.checkPrivateKey(createPrivateKey({key:readFileSync(key),passphrase:readFileSync(pass,'utf8').trim()})),'Clave de prueba incompatible');
 assert.ok(/OBALTEST202612/i.test(cert.subject)&&Date.parse(cert.validFrom)<=Date.now()&&Date.parse(cert.validTo)>Date.now(),'Verificá alias y vigencia de WSASS');
 const now=Date.now();
 const tra=`<loginTicketRequest version="1.0"><header><uniqueId>${Math.floor(now/1000)}</uniqueId><generationTime>${new Date(now-120000).toISOString()}</generationTime><expirationTime>${new Date(now+600000).toISOString()}</expirationTime></header><service>wsfe</service></loginTicketRequest>`;
 const cms=execFileSync('openssl',['cms','-sign','-signer',crt,'-inkey',key,'-passin','file:'+pass,'-binary','-nodetach','-outform','DER'],{input:tra}).toString('base64');
 const {token,sign}=await soap('loginCms',`<ws:loginCms xmlns:ws="http://wsaa.view.sua.dvadac.desein.afip.gov"><ws:in0>${cms}</ws:in0></ws:loginCms>`);
 if(!token||!sign||/[<&]/.test(token+sign))throw Error('WSAA no confirmó el acceso de prueba');
 return (method,data)=>soap(method,`<${method} xmlns="${ns}"><Auth><Token>${token}</Token><Sign>${sign}</Sign><Cuit>${cuit}</Cuit></Auth>${data}</${method}>`);
}
const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format().replaceAll('-','');
async function run(call,journal,point){
 async function issue(data){
  const type=testRequest({...data,point,date,number:1}).type;
  const last=await call('FECompUltimoAutorizado',`<PtoVta>${point}</PtoVta><CbteTipo>${type}</CbteTipo>`);
  assert.equal(Number(last.PtoVta),point);assert.equal(Number(last.CbteTipo),type);
  const number=Number(last.CbteNro)+1,doc=testRequest({...data,point,date,number});
  journal({point,number,type,date,amount:doc.balanceCents,state:'enviado'});
  let answer;
  try{answer=await call('FECAESolicitar',doc.xml)}catch{console.log('Respuesta incierta. Se consulta el mismo número sin reenvío.')}
  const det=answer?.FeDetResp?.FECAEDetResponse;
  if(det&&det.Resultado!=='A')throw Error('Rechazado en homologación '+JSON.stringify(det.Observaciones||{}).slice(0,200));
  const {ResultGet:r}=await call('FECompConsultar',`<FeCompConsReq><CbteTipo>${type}</CbteTipo><CbteNro>${number}</CbteNro><PtoVta>${point}</PtoVta></FeCompConsReq>`);
  assert.ok(r&&r.Resultado==='A'&&/^\d{14}$/.test(r.CodAutorizacion)&&/^\d{8}$/.test(r.FchVto));
  assert.equal(Number(r.CbteTipo),type);assert.equal(Number(r.PtoVta),point);
  assert.equal(Number(r.CbteDesde),number);assert.equal(Number(r.CbteHasta),number);
  assert.equal(r.CbteFch,date);assert.equal(r.DocNro,data.cuit||'0');
  assert.equal(Math.round(Number(r.ImpTotal)*100),doc.balanceCents);
  if(det)assert.equal(r.CodAutorizacion,det.CAE);
  if(data.original){
   const ref=r.CbtesAsoc.CbteAsoc;
   assert.equal(Number(ref.Nro),data.original.number);assert.equal(Number(ref.Tipo),data.original.type);assert.equal(Number(ref.PtoVta),point);
  }
  journal({point,number,type,date,state:'verificado',cae:r.CodAutorizacion,expires:r.FchVto});
  return doc;
 }
 const base={condition:'Consumidor final',cuit:''},groups=grossCents=>[{rate:21,grossCents}];
 const original=await issue({...base,groups:groups(12100)});
 for(const amount of [4840,7260]){
  await issue({...base,original,groups:groups(amount)});
  original.balanceCents-=amount;
 }
 assert.equal(original.balanceCents,0);
}
if(process.argv[2]==='--wsass'){
 const dir=process.argv[3],point=Number(process.argv[4]);
 assert.ok(Number.isInteger(point)&&point>0&&point<=99999,'Indicá un punto de homologación');
 const path=join(dir,'ensayo-'+date+'-'+point+'.jsonl');
 if(existsSync(path))throw Error('Ya hay un ensayo. Revisá el registro antes de repetir.');
 const call=await connect(dir);
 writeFileSync(path,'',{flag:'wx',mode:0o600});
 await run(call,obj=>writeFileSync(path,JSON.stringify(obj)+'\n',{flag:'a'}),point);
 console.log('Homologación: factura B y dos notas de crédito verificadas');
}else{
 const log=[];let sent=0,doc;
 const mock=async(method,xml)=>{
  if(method==='FECompUltimoAutorizado')return {...parser.parse(xml),CbteNro:String(sent)};
  if(method==='FECAESolicitar'){
   sent++;const {FeCabReq,FeDetReq}=parser.parse(xml).FeCAEReq;
   doc={...FeCabReq,...FeDetReq.FECAEDetRequest,Resultado:'A',CodAutorizacion:'12345678901234',FchVto:'20300101'};
   if(sent===2)throw Error('Corte simulado');
   return {FeDetResp:{FECAEDetResponse:{Resultado:'A',CAE:doc.CodAutorizacion}}};
  }
  assert.equal(method,'FECompConsultar');return {ResultGet:doc};
 };
 await run(mock,item=>log.push(item),3);
 assert.equal(sent,3);assert.equal(log.filter(x=>x.state==='verificado').length,3);
 console.log('Prueba local sin red OK: 3 documentos, un corte y cero reenvíos');
}
