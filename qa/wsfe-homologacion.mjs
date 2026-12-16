// Only ARCA test endpoints. Never import production secrets, database state or POS sales.
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {XMLParser} from 'fast-xml-parser';
import {testRequest} from '../server/wsfe-test-documents.mjs';
import assert from 'node:assert/strict';
const ns='http://ar.gov.afip.dif.FEV1/';
const wsfe='https://wswhomo.afip.gov.ar/wsfev1/service.asmx';
const parser=new XMLParser({removeNSPrefix:true,parseTagValue:false});
const dir=mkdtempSync(join(tmpdir(),'obal-wsfe-'));
const wsdl=readFileSync(process.argv[2],'utf8');
const schema=wsdl.match(/<s:schema\b[\s\S]*?<\/s:schema>/)[0].replace('<s:schema ',`<s:schema xmlns:s="http://www.w3.org/2001/XMLSchema" xmlns:tns="${ns}" `);
writeFileSync(join(dir,'wsfe.xsd'),schema);
function validate(xml){
 execFileSync('xmllint',['--nonet','--noout','--schema',join(dir,'wsfe.xsd'),'-'],{input:xml,stdio:['pipe','pipe','pipe']});
}
const auth='<Auth><Token>TEST</Token><Sign>TEST</Sign><Cuit>30715204173</Cuit></Auth>';
const request=(method,body)=>`<${method} xmlns="${ns}">${auth}${body}</${method}>`;
function verify(doc){
 const {type,point,number}=doc;
 validate(request('FECompUltimoAutorizado',`<PtoVta>${point}</PtoVta><CbteTipo>${type}</CbteTipo>`));
 validate(request('FECAESolicitar',doc.xml));
 validate(request('FECompConsultar',`<FeCompConsReq><CbteTipo>${type}</CbteTipo><CbteNro>${number}</CbteNro><PtoVta>${point}</PtoVta></FeCompConsReq>`));
}
const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires'}).format().replaceAll('-','');
for(const [condition,letter] of [['Consumidor final',6],['Monotributo',1],['Responsable inscripto',1],['Exento',6]]){
 const common={point:3,date,condition,cuit:condition==='Consumidor final'?'':'30715204173'};
 const groups=grossCents=>[{rate:21,grossCents}];
 const original=testRequest({...common,number:47,groups:groups(1210000)});
 assert.equal(original.type,letter);
 assert.match(original.xml,/<ImpNeto>10000.00<\/ImpNeto>/);
 assert.match(original.xml,/<ImpIVA>2100.00<\/ImpIVA>/);
 verify(original);
 for(const [i,amount] of [484000,726000].entries()){
  const nc=testRequest({...common,number:i+1,groups:groups(amount),original});
  assert.equal(nc.type,letter+2);
  assert.ok(nc.xml.includes('<Nro>47</Nro>'));
  verify(nc);original.balanceCents-=amount;
 }
 assert.equal(original.balanceCents,0);
 assert.throws(()=>testRequest({...common,number:3,groups:groups(1),original}));
 console.log(condition,'OK factura y NC 40% + 60%');
}
assert.throws(()=>validate(request('FECAESolicitar','<Desconocido/>')));
console.log('36 validaciones XSD correctas y control negativo rechazado');
if(process.argv.includes('--dummy')){
 const dummy=`<FEDummy xmlns="${ns}"/>`;
 validate(dummy);
 const res=await fetch(wsfe,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'text/xml; charset=utf-8',SOAPAction:'"'+ns+'FEDummy"'},body:`<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>${dummy}</s:Body></s:Envelope>`});
 const env=parser.parse(await res.text()).Envelope;
 assert.match(env.Header.FEHeaderInfo.ambiente,/homologacion/i);
 const status=env.Body.FEDummyResponse.FEDummyResult;
 for(const k of ['AppServer','DbServer','AuthServer'])assert.equal(status[k],'OK');
 console.log('ARCA homologación FEDummy',status);
}
