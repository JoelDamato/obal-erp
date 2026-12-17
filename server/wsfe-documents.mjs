// Pure WSFEv1 encoder. No network or credentials.
import {validCuit} from './fiscal.mjs';
const money=cents=>(cents/100).toFixed(2);
const iva=new Map([[0,3],[2.5,9],[5,8],[10.5,4],[21,5],[27,6]]);
export function encodeRequest({point,number,date,condition,cuit,groups,original}){
 const recipient=new Map([['Responsable inscripto',1],['Monotributo',6],['Exento',4],['Consumidor final',5]]).get(condition);
 const invoice=[1,6].includes(recipient)?1:6;
 const type=original?invoice+2:invoice;
 const numeric=n=>Number.isSafeInteger(n)&&n>0&&n<=99999999;
 if(!recipient||!numeric(point)||point>99999||!numeric(number)||!/^\d{8}$/.test(date)||!groups?.length)throw Error('Datos incompletos del comprobante.');
 if(typeof cuit!=="string"|| (cuit||recipient!==5)&&(!validCuit(cuit)||/^0+$/.test(cuit)))throw Error('CUIT inválido.');
 if(original&&(original.type!==invoice||point!==original.point||!numeric(original.number)||original.cuit!==cuit))throw Error('Factura asociada incompatible.');
 let net=0,tax=0;
 const rates=new Set();
 const items=groups.map(({rate,grossCents})=>{
  if(!iva.has(rate)||rates.has(rate)||(!Number.isSafeInteger(grossCents)||grossCents<1||grossCents>99999999999))throw Error('Revisá los grupos de IVA.');
  rates.add(rate);
  const base=Math.round(grossCents*100/(100+rate));
  net+=base;tax+=grossCents-base;
  return `<AlicIva><Id>${iva.get(rate)}</Id><BaseImp>${money(base)}</BaseImp><Importe>${money(grossCents-base)}</Importe></AlicIva>`;
 }).join('');
 if(original&&(!Number.isSafeInteger(original.balanceCents)||net+tax>original.balanceCents))throw Error('Saldo insuficiente.');
 const link=original?`<CbtesAsoc><CbteAsoc><Tipo>${invoice}</Tipo><PtoVta>${point}</PtoVta><Nro>${original.number}</Nro></CbteAsoc></CbtesAsoc>`:'';
 const xml=`<FeCAEReq><FeCabReq><CantReg>1</CantReg><PtoVta>${point}</PtoVta><CbteTipo>${type}</CbteTipo></FeCabReq><FeDetReq><FECAEDetRequest>
 <Concepto>1</Concepto><DocTipo>${cuit?80:99}</DocTipo><DocNro>${cuit||0}</DocNro><CbteDesde>${number}</CbteDesde><CbteHasta>${number}</CbteHasta><CbteFch>${date}</CbteFch>
 <ImpTotal>${money(net+tax)}</ImpTotal><ImpTotConc>0.00</ImpTotConc><ImpNeto>${money(net)}</ImpNeto><ImpOpEx>0.00</ImpOpEx><ImpTrib>0.00</ImpTrib><ImpIVA>${money(tax)}</ImpIVA>
 <MonId>PES</MonId><MonCotiz>1</MonCotiz><CondicionIVAReceptorId>${recipient}</CondicionIVAReceptorId>${link}<Iva>${items}</Iva></FECAEDetRequest></FeDetReq></FeCAEReq>`;
 return {xml,type,point,number,cuit,balanceCents:net+tax};
}
