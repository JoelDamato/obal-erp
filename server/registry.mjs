import https from 'node:https';
import forge from 'node-forge';
import {createPrivateKey,X509Certificate,randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto';
import {XMLParser} from 'fast-xml-parser';
import {AppError,tx} from './db.mjs';
import {validCuit} from './fiscal.mjs';

const parser=new XMLParser({removeNSPrefix:true,parseTagValue:false});
import {profile} from './issuers.mjs';
const fail=(code,message)=>{throw new AppError(503,code,message)};
const list=x=>x==null?[]:Array.isArray(x)?x:[x];
export function taxpayer(data,cuit){
 const d=data?.datosGenerales;
 if(!d||d.idPersona!==cuit||d.estadoClave!=='ACTIVO'||data.errorConstancia)
   fail('NO_ACTIVE_RECORD','ARCA no confirmó una constancia activa. Revisá el CUIT.');
 const active=group=>list(group?.impuesto).filter(x=>!x.estadoImpuesto||['AC','ACTIVO'].includes(x.estadoImpuesto)).map(x=>String(x.idImpuesto));
 const general=active(data.datosRegimenGeneral),mono=active(data.datosMonotributo);
 const matches=[general.includes('30')&&'Responsable inscripto',general.includes('32')&&'Exento',mono.includes('20')&&'Monotributo'].filter(Boolean);
 const a=d.domicilioFiscal;
 return {cuit,name:d.razonSocial||[d.apellido,d.nombre].filter(Boolean).join(' '),
 address:[a?.direccion,a?.localidad,a?.descripcionProvincia].filter(Boolean).join(', '),
 condition:matches.length===1?matches[0]:null,checkedAt:new Date().toISOString()};
}
// WSFE offers a short finite-field DH group. Keep certificate validation and exclude DHE.
function wsfePost(url,{headers,body,signal}){
 return new Promise((resolve,reject)=>{
  const req=https.request(url,{method:'POST',headers:{...headers,'Content-Length':Buffer.byteLength(body)},signal,
   minVersion:'TLSv1.2',rejectUnauthorized:true,ciphers:'ECDHE+AESGCM:AES256-GCM-SHA384:AES128-GCM-SHA256'},res=>{
   let xml='';res.setEncoding('utf8');
   res.on('error',reject);
   res.on('data',chunk=>{xml+=chunk;if(xml.length>3000000)res.destroy(Error('XML'))});
   res.on('end',()=>resolve({ok:res.statusCode===200,text:async()=>xml}));
  });
  req.on('error',reject);req.end(body);
 });
}
export async function soap(url,action,content){
 const post=url==='https://servicios1.afip.gov.ar/wsfev1/service.asmx'?wsfePost:fetch;
 const res=await post(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(7500),
 headers:{'Content-Type':'text/xml; charset=utf-8',SOAPAction:'"'+action+'"'},
 body:'<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>'+content+'</s:Body></s:Envelope>'});
 const xml=await res.text();
 if(xml.length>3000000||/<!DOCTYPE|<!ENTITY/i.test(xml))fail('XML','Respuesta inválida de ARCA.');
 const body=parser.parse(xml)?.Envelope?.Body;
 if(/alreadyAuthenticated|ya posee|ya tiene/i.test(JSON.stringify(body?.Fault||'')))fail('ACTIVE_TICKET','ARCA informa una sesión previa vigente. Reintentá cuando venza.');
 if(!res.ok||!body||body.Fault)fail('ARCA_REJECTED','ARCA rechazó la consulta. Revisá la conexión y los permisos.');
 return body;
}
export function signTicket(xml,config,issuer=profile("Obal").issuer){
 const cert=new X509Certificate(config.cert);
 const key=createPrivateKey({key:config.key,passphrase:config.pass});
 if(!cert.subject.includes(issuer)||!cert.checkPrivateKey(key)||Date.parse(cert.validTo)<=Date.now()||Date.parse(cert.validFrom)>Date.now())fail('BAD_CERT','Revisar el certificado de la sucursal.');
 const cms=forge.pkcs7.createSignedData(),certificate=forge.pki.certificateFromPem(config.cert);
 cms.content=forge.util.createBuffer(xml,'utf8');
 cms.addCertificate(certificate);
 cms.addSigner({key:key.export({format:'pem',type:'pkcs1'}),certificate,digestAlgorithm:forge.pki.oids.sha256});
 cms.sign();
 return forge.util.encode64(forge.asn1.toDer(cms.toAsn1()).getBytes());
}
async function login(cfg,service,issuer){
 const now=Date.now(),date=offset=>new Date(now+offset).toISOString();
 const cms=signTicket(`<loginTicketRequest version="1.0"><header><uniqueId>${Math.floor(now/1000)}</uniqueId><generationTime>${date(-120000)}</generationTime><expirationTime>${date(600000)}</expirationTime></header><service>${service}</service></loginTicketRequest>`,cfg,issuer);
 const body=await soap('https://wsaa.afip.gov.ar/ws/services/LoginCms','loginCms',`<w:loginCms xmlns:w="http://wsaa.view.sua.dvadac.desein.afip.gov"><w:in0>${cms}</w:in0></w:loginCms>`);
 const t=parser.parse(body.loginCmsResponse.loginCmsReturn).loginTicketResponse;
 if(!t.credentials?.token||!t.credentials.sign||!(Date.parse(t.header.expirationTime)>now))fail('NO_TOKEN','ARCA no devolvió autorización.');
 return {...t.credentials,until:t.header.expirationTime};
}
// Share encrypted tickets across cold starts. Never persist a private key or a plain token.
export async function cached(cfg,service,company='Obal'){
 const {issuer}=profile(company);
 const cacheId=company==='Obal'?service:issuer+':'+service;
 const key=createHash('sha256').update(cfg.pass+cfg.cert+service).digest();
 return tx(async db=>{
  await db.query('SELECT pg_advisory_xact_lock(7311864)');
  await db.query('CREATE TABLE IF NOT EXISTS obal_wsaa_cache (service text PRIMARY KEY, sealed bytea NOT NULL, expires timestamptz NOT NULL)');
  const row=(await db.query("SELECT sealed FROM obal_wsaa_cache WHERE service=$1 AND expires>now()",[cacheId])).rows[0];
  if(row){
   const v=row.sealed,dec=createDecipheriv('aes-256-gcm',key,v.subarray(0,12));
   dec.setAuthTag(v.subarray(12,28));
   return JSON.parse(Buffer.concat([dec.update(v.subarray(28)),dec.final()]).toString());
  }
  const t=await login(cfg,service,issuer),iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',key,iv);
  const bytes=Buffer.concat([enc.update(JSON.stringify(t)),enc.final()]);
  await db.query('INSERT INTO obal_wsaa_cache VALUES ($1,$2,$3) ON CONFLICT(service) DO UPDATE SET sealed=excluded.sealed,expires=excluded.expires',[cacheId,Buffer.concat([iv,enc.getAuthTag(),bytes]),t.until]);
  return t;
 });
}
export async function lookup(company,cuit){
 const {issuer,credential}=profile(company);
 if(typeof cuit!=='string'||!validCuit(cuit)||/^0+$/.test(cuit))throw new AppError(422,'INVALID_CUIT','Revisá la empresa y los 11 dígitos del CUIT de la sucursal o del cliente.');
 if(!credential)fail('PADRON_NOT_CONFIGURED','Padrón de la sucursal sin configurar.');
 try{
  const cfg=JSON.parse(credential);
  const {token,sign}=await cached(cfg,'ws_sr_constancia_inscripcion',company);
  const body=await soap('https://aws.afip.gov.ar/sr-padron/webservices/personaServiceA5','',`<a:getPersona_v2 xmlns:a="http://a5.soap.ws.server.puc.sr/"><token>${token}</token><sign>${sign}</sign><cuitRepresentada>${issuer}</cuitRepresentada><idPersona>${cuit}</idPersona></a:getPersona_v2>`);
  return taxpayer(body.getPersona_v2Response?.personaReturn,cuit);
 }catch(e){if(e instanceof AppError)throw e;fail('PADRON_UNAVAILABLE','No se pudo verificar el CUIT en ARCA. Podés continuar sin facturar.')}
}
