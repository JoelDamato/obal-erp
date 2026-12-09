// Reglas del panel mensual de tesorería (dist/treasury-panel.js), sin base de datos.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const nodes=new Map(),storage=new Map(),sessions=new Map();const stub=()=>({innerHTML:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},remove(){},setAttribute(){},getAttribute(){return ''},insertAdjacentHTML(){},showModal(){},close(){},focus(){},addEventListener(){},querySelector(){return stub()},querySelectorAll(){return []}});
const ctx={console,Intl,Date,Math,JSON,Number,String,Object,Array,Set,Blob,URL,structuredClone,setTimeout(){},document:{addEventListener(){},querySelector(s){if(!nodes.has(s))nodes.set(s,stub());return nodes.get(s)},querySelectorAll(){return []},body:{classList:{toggle(){}}},createElement(){return {click(){}}}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},sessionStorage:{getItem:k=>sessions.get(k)||null,setItem:(k,v)=>sessions.set(k,v),removeItem:k=>sessions.delete(k)},FormData:class{constructor(f){return Object.entries(f)}},assert};ctx.window=ctx;vm.createContext(ctx);
const scripts=[...fs.readFileSync('dist/index.html','utf8').matchAll(/src="([^?]+)\?/g)].map(m=>m[1]).filter(s=>!['table-viewport.js','sidebar-icons.js','example-operations.js','backend.js','bootstrap.js'].includes(s));
assert.ok(scripts.includes('treasury-panel.js'),'treasury-panel.js debe estar en index.html');
for(const s of scripts){if(s==='operations-nov11.js')vm.runInContext('render=()=>{};',ctx);vm.runInContext(fs.readFileSync('dist/'+s,'utf8'),ctx,{filename:s})}
vm.runInContext(`
render=()=>{};const ev=f=>({preventDefault(){},target:f});
db=seed();user={...profiles.direccion,role:'Administración'};documentView='invoiced';db.company='Obal';
const T=opToday(),M=T.slice(0,7),P=tpShiftMonth(M,-1),N=tpShiftMonth(M,1),req=()=>opId('REQ');
const day=(m,d)=>m+'-'+String(d).padStart(2,'0');
// Saldo inicial de diciembre y movimientos de noviembre (mes anterior).
tpMonth=P;
saveTreasuryOpening(ev({month:P,'b_OBAL|Efectivo':'100000','b_DEMO|Efectivo':'80000','b_OBAL|Bancor':'210000','b_OBAL|Santander':'90000','b_OBAL|Mercado Pago':'20000'}));
assert.equal(tpOpeningBalances(P).source,'saved');assert.equal(tpSummary(P).openingTotal,500000);
const r1=req();saveTreasuryEntry(ev({requestId:r1,kind:'Ingreso',category:'Ventas',concept:'Ventas QR',date:day(P,5),projected:'300000',account:'OBAL|Bancor'}),'');
saveTreasuryEntry(ev({requestId:r1,kind:'Ingreso',category:'Ventas',concept:'Ventas QR',date:day(P,5),projected:'300000',account:'OBAL|Bancor'}),'');
assert.equal(db.treasuryEntries.length,1,'el mismo pedido no duplica');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Alquiler',concept:'Alquiler local',date:day(P,31>28?28:10),projected:'150000',account:'OBAL|Santander'}),'');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Impuestos',concept:'Impuesto mensual',date:day(P,15),projected:'50000',account:'DEMO|Efectivo'}),'');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Cheques',concept:'Cheque manual',date:day(P,20),projected:'40000',account:'OBAL|Bancor'}),'');
assert.equal(db.treasuryEntries.length,4);
// Validaciones: rubro de otro tipo, importe 0, fecha inválida.
const n=db.treasuryEntries.length;
saveTreasuryEntry(ev({requestId:req(),kind:'Ingreso',category:'Alquiler',concept:'x',date:day(P,1),projected:'10',account:'OBAL|Bancor'}),'');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Servicios',concept:'x',date:day(P,1),projected:'0',account:'OBAL|Bancor'}),'');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Servicios',concept:'x',date:P+'-31x',projected:'5',account:'OBAL|Bancor'}),'');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Servicios',concept:'x',date:day(P,2),projected:'5',account:'DEMO|Bancor'}),'');
assert.equal(db.treasuryEntries.length,n,'datos inválidos no se cargan');
let s=tpSummary(P);assert.equal(s.inProjected,300000);assert.equal(s.outProjected,240000);assert.equal(s.netProjected,60000);assert.equal(s.close,560000);assert.equal(s.today,500000);
// Confirmar con importe real distinto: se ajusta sobre el mismo renglón.
const [venta,alquiler,impuesto,cheque]=db.treasuryEntries;
confirmTreasuryEntry(ev({real:'320000',realDate:day(P,6),account:'OBAL|Mercado Pago',method:'Otro',d_discounts:'0',d_commissions:'0',d_taxes:'0',d_vat:'0'}),venta.id);assert.equal(venta.state,'Proyectado','medio inválido');
confirmTreasuryEntry(ev({real:'320000',realDate:day(P,6),account:'OBAL|Mercado Pago',method:'QR',terminal:'QR caja 1',d_discounts:'300000',d_commissions:'30000',d_taxes:'0',d_vat:'0'}),venta.id);assert.equal(venta.state,'Proyectado','descuentos mayores al bruto');
confirmTreasuryEntry(ev({real:'320000',realDate:day(P,6),account:'OBAL|Mercado Pago',method:'QR',terminal:'QR caja 1',d_discounts:'0',d_commissions:'12000',d_taxes:'3000',d_vat:'2520'}),venta.id);
confirmTreasuryEntry(ev({real:'999',realDate:day(P,6),account:'OBAL|Mercado Pago'}),venta.id);
assert.equal(venta.state,'Realizado');assert.equal(venta.real,320000);assert.equal(venta.method,'QR');assert.equal(tpDeducted(venta),17520);assert.equal(tpExpectedNet(venta),302480);assert.equal(venta.account,'Mercado Pago');assert.equal(db.treasuryEntries.length,4);
confirmTreasuryEntry(ev({real:'150000',realDate:day(N,1),account:'OBAL|Santander'}),alquiler.id);assert.equal(alquiler.state,'Proyectado','fecha real futura no se acepta');
confirmTreasuryEntry(ev({real:'150000',realDate:day(P,10),account:'OBAL|Santander'}),alquiler.id);
confirmTreasuryEntry(ev({real:'52000',realDate:day(P,15),account:'DEMO|Efectivo'}),impuesto.id);
changeTreasuryEntry(ev({reason:'Se pagó con transferencia'}),cheque.id,'annul');assert.equal(cheque.state,'Anulado');
s=tpSummary(P);assert.equal(s.outProjected,200000);assert.equal(s.today,500000+320000-17520-150000-52000);assert.equal(s.close,s.today);
assert.equal(s.per['OBAL|Mercado Pago'].inReal,320000);assert.equal(s.per['OBAL|Mercado Pago'].outReal,17520);
// Acreditación: al día siguiente, se compara con el neto esperado.
saveTreasuryAccreditation(ev({amount:'302000',date:day(N,1)}),venta.id);assert.equal(venta.accreditation,undefined,'fecha futura');
saveTreasuryAccreditation(ev({amount:'302000',date:day(P,5)}),venta.id);assert.equal(venta.accreditation,undefined,'antes del cobro');
saveTreasuryAccreditation(ev({amount:'302000',date:day(P,7)}),venta.id);assert.equal(venta.accreditation.amount,302000);assert.equal(venta.accreditation.amount-tpExpectedNet(venta),-480);
saveTreasuryAccreditation(ev({amount:'302480',date:day(P,7)}),venta.id);assert.equal(venta.accreditation.amount,302480);assert.equal(venta.history.filter(h=>/Acreditación/.test(h.event)).length,2);
saveTreasuryAccreditation(ev({amount:'1',date:day(P,15)}),impuesto.id);assert.equal(impuesto.accreditation,undefined,'egreso no se acredita');
assert.ok(tpCollections(tpSummary(P).rows,r=>r.account).includes('Sin diferencia'));assert.equal(s.per['DEMO|Efectivo'].outReal,52000);
// Filtro OBAL / DEMO.
tpUnit='DEMO';s=tpSummary(P);assert.equal(s.openingTotal,80000);assert.equal(s.outProjected,50000);assert.equal(s.today,28000);tpUnit='OBAL';s=tpSummary(P);assert.equal(s.openingTotal,420000);assert.equal(s.inProjected,300000);tpUnit='Todas';
// Deshacer confirmación y volver a confirmar.
changeTreasuryEntry(ev({reason:'Error de cuenta'}),impuesto.id,'reopen');assert.equal(impuesto.state,'Proyectado');assert.equal(impuesto.real,null);
confirmTreasuryEntry(ev({real:'52000',realDate:day(P,15),account:'DEMO|Efectivo'}),impuesto.id);
// Arrastre: el saldo inicial del mes actual es el cierre real del anterior.
const close=tpClose(P,tpOpeningBalances(P).balances);let o=tpOpeningBalances(M);assert.equal(o.source,'carried');assert.deepEqual(o.balances,close);
assert.equal(o.balances['OBAL|Mercado Pago'],322480);assert.equal(o.balances['DEMO|Efectivo'],28000);
// Copia del mes anterior con ajuste por inflación (los cheques no se copian; los anulados tampoco).
tpMonth=M;copyTreasuryMonth(ev({month:M,adjust:'10'}));
const copied=db.treasuryEntries.filter(x=>x.month===M);assert.equal(copied.length,3);assert.ok(copied.every(x=>x.state==='Proyectado'&&x.origin==='copia'));
assert.equal(copied.find(x=>x.concept==='Ventas QR').projected,352000);assert.equal(copied.find(x=>x.concept==='Impuesto mensual').projected,57200);
copyTreasuryMonth(ev({month:M,adjust:'10'}));assert.equal(db.treasuryEntries.filter(x=>x.month===M).length,3,'no se copia dos veces');
// Editar un proyectado; no se edita uno confirmado.
const c0=copied[0];saveTreasuryEntry(ev({requestId:req(),kind:c0.kind,category:c0.category,concept:'Editado',date:c0.date,projected:'1234',account:'OBAL|Bancor'}),c0.id);assert.equal(c0.concept,'Editado');assert.equal(c0.projected,1234);
saveTreasuryEntry(ev({requestId:req(),kind:'Ingreso',category:'Ventas',concept:'Pisado',date:day(P,5),projected:'1',account:'OBAL|Bancor'}),venta.id);assert.equal(venta.concept,'Ventas QR');
// Saldo inicial guardado reemplaza al arrastre y queda historial de la corrección.
saveTreasuryOpening(ev({month:M,'b_OBAL|Efectivo':'1','b_DEMO|Efectivo':'2','b_OBAL|Bancor':'3','b_OBAL|Santander':'4','b_OBAL|Mercado Pago':'5'}));assert.equal(tpOpeningBalances(M).source,'saved');assert.equal(tpSummary(M).openingTotal,15);
saveTreasuryOpening(ev({month:M,'b_OBAL|Efectivo':'10','b_DEMO|Efectivo':'2','b_OBAL|Bancor':'3','b_OBAL|Santander':'4','b_OBAL|Mercado Pago':'5'}));const op=tpOpening(M);assert.equal(op.history.length,2);assert.equal(op.history[1].before['OBAL|Efectivo'],1);
// Cheque emitido desde «Pagar proveedor» aparece solo, sin cargarlo de nuevo.
db.cheques.push({id:'CH-T',company:'Obal',supplier:'Proveedor X',amount:70000,kind:'Cheque',bank:'',reference:'123',due:day(M,12),issued:T,state:'Pendiente',covered:false,history:[]});
db.cheques.push({id:'CH-EJ-99',exampleBatch:'x',company:'Obal',supplier:'Ejemplo',amount:5,kind:'Cheque',bank:'',reference:'EJ',due:day(M,12),issued:T,state:'Pendiente',covered:false,history:[]});
s=tpSummary(M);assert.ok(s.rows.some(r=>r.fromCheque&&r.id==='CH-T'));assert.ok(!s.rows.some(r=>r.id==='CH-EJ-99'),'cheques de ejemplo no cuentan');assert.equal(s.outProjected,copied.filter(x=>x.kind==='Egreso').reduce((n,x)=>n+x.projected,0)+70000);
// Otra empresa no ve ni toca lo de Obal.
db.company='Villa Allende';assert.equal(tpEntries().length,0);confirmTreasuryEntry(ev({real:'1',realDate:T,account:'OBAL|Bancor'}),copied[1].id);assert.equal(copied[1].state,'Proyectado');db.company='Obal';
// Roles sin permiso no cargan.
user={...user,role:'Caja'};const before=db.treasuryEntries.length;saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Servicios',concept:'Luz',date:T,projected:'10',account:'OBAL|Bancor'}),'');assert.equal(db.treasuryEntries.length,before);
user={...user,role:'Administración'};
// La vista arma el panel sin errores.
tpMonth=P;tpTab='panel';const html=tpPanel();assert.ok(html.includes('Cobros y acreditaciones'));assert.ok(html.includes('Disponibilidad estimada al cierre')&&html.includes('Caja DEMO')&&html.includes('Mercado Pago'));
`,ctx);
console.log('Panel de tesorería: reglas OK');
