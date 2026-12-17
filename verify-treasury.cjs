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
s=tpSummary(P);assert.equal(s.outProjected,200000);assert.equal(s.today,500000-150000-52000,'P9: el cobro en banco no suma hasta que se acredita');assert.equal(s.close,s.today+302480,'lo pendiente de acreditar entra al estimado');
assert.equal(s.per['OBAL|Mercado Pago'].inReal,0);assert.equal(s.per['OBAL|Mercado Pago'].inPending,302480);assert.equal(s.per['OBAL|Mercado Pago'].outReal,0);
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

// ===== Revisión de Dylan (9/12), un caso por punto. Base limpia para cada uno. =====
const fresh=()=>{db.treasuryEntries=[];db.treasuryOpenings=[];db.cheques=db.cheques.filter(c=>!String(c.id).startsWith('FIX-'));db.audit=[];tpUnit='Todas'};
const ago=k=>tpShiftMonth(M,-k);
// Punto 1: el registro de actividad de tesorería no lleva importes (y el servidor lo oculta a los otros roles: ver más abajo).
fresh();saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Servicios',concept:'Luz',date:day(P,3),projected:'98765.43',account:'OBAL|Bancor'}),'');
const e1=db.treasuryEntries[0];confirmTreasuryEntry(ev({real:'98765.43',realDate:day(P,3),account:'OBAL|Bancor'}),e1.id);
saveTreasuryEntry(ev({requestId:req(),kind:'Ingreso',category:'Ventas',concept:'Venta',date:day(P,4),projected:'55555',account:'OBAL|Santander'}),'');
const i1=db.treasuryEntries[1];confirmTreasuryEntry(ev({real:'55555',realDate:day(P,4),account:'OBAL|Santander',method:'Transferencia',d_discounts:'0',d_commissions:'0',d_taxes:'0',d_vat:'0'}),i1.id);
saveTreasuryAccreditation(ev({amount:'55000',date:day(P,5)}),i1.id);
const tAudit=db.audit.filter(a=>/^Tesorería/.test(a.action));assert.ok(tAudit.length>=5);
assert.ok(tAudit.every(a=>!/[$]|98[.]?765|55[.]?555|55[.]?000/.test(a.detail)),'punto 1: el registro de actividad no muestra importes');
// Punto 2: un cheque de un banco no reconocido no desaparece del saldo al mes siguiente.
fresh();saveTreasuryOpening(ev({month:ago(2),'b_OBAL|Efectivo':'0','b_DEMO|Efectivo':'0','b_OBAL|Bancor':'100000','b_OBAL|Santander':'0','b_OBAL|Mercado Pago':'0'}));
db.cheques.push({id:'FIX-CH1',company:'Obal',supplier:'Prov',amount:30000,kind:'Cheque',bank:'banco-inexistente',reference:'9',due:day(ago(2),10),issued:day(ago(2),1),state:'Debitado',debitedAt:day(ago(2),10)+'T15:00:00.000Z',covered:true,history:[]});
let s2=tpSummary(ago(2));assert.equal(s2.other.outReal,30000);assert.equal(s2.today,70000);
s2=tpSummary(ago(1));assert.equal(s2.other.opening,-30000,'punto 2: el saldo sin cuenta se arrastra');assert.equal(s2.openingTotal,70000,'punto 2: el total arrastrado no pierde el cheque');
assert.ok(tpPanel().length>0);tpMonth=ago(1);assert.ok(tpPanel().includes('Sin cuenta asignada'));
tpUnit='DEMO';assert.equal(tpSummary(ago(1)).other.opening,0,'el saldo sin cuenta es de OBAL');tpUnit='Todas';
// Punto 3: un mes sin movimientos no corta el arrastre.
fresh();saveTreasuryOpening(ev({month:ago(3),'b_OBAL|Efectivo':'1000','b_DEMO|Efectivo':'0','b_OBAL|Bancor':'0','b_OBAL|Santander':'0','b_OBAL|Mercado Pago':'0'}));
saveTreasuryEntry(ev({requestId:req(),kind:'Ingreso',category:'Ventas',concept:'Venta',date:day(ago(3),2),projected:'500',account:'OBAL|Efectivo'}),'');
confirmTreasuryEntry(ev({real:'500',realDate:day(ago(3),2),account:'OBAL|Efectivo',method:'Efectivo',d_discounts:'0',d_commissions:'0',d_taxes:'0',d_vat:'0'}),db.treasuryEntries[0].id);
// ago(2) sin datos; ago(1) y el mes actual tienen que arrastrar 1500.
let o3=tpOpeningBalances(ago(1));assert.equal(o3.source,'carried');assert.equal(o3.balances['OBAL|Efectivo'],1500,'punto 3: el mes vacío no corta el arrastre');
assert.equal(tpOpeningBalances(M).balances['OBAL|Efectivo'],1500);
db.cheques.push({id:'FIX-CH2',company:'Obal',supplier:'Prov',amount:200,kind:'Cheque',bank:(db.bankAccounts||[]).find(b=>/bancor|córdoba|cordoba/i.test(b.name))?.id||'banco-inexistente',reference:'10',due:day(ago(2),15),issued:day(ago(2),1),state:'Debitado',debitedAt:day(ago(2),15)+'T15:00:00.000Z',covered:true,history:[]});
const o3b=tpOpeningBalances(M);assert.equal(Object.values(o3b.balances).reduce((n,v)=>n+v,0),1300,'el cheque del mes vacío también se arrastra');
// Punto 4: el movimiento cuenta en el mes de la fecha real; los débitos a la noche no saltan de día.
fresh();saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Servicios',concept:'Gas',date:day(ago(2),28),projected:'800',account:'OBAL|Bancor'}),'');
const g=db.treasuryEntries[0];confirmTreasuryEntry(ev({real:'800',realDate:day(ago(1),2),account:'OBAL|Bancor'}),g.id);
assert.equal(g.month,ago(1),'punto 4: confirmar lleva el renglón al mes del pago');assert.ok(tpRows(ago(1)).some(r=>r.id===g.id));assert.ok(!tpRows(ago(2)).some(r=>r.id===g.id));
changeTreasuryEntry(ev({reason:'Prueba'}),g.id,'reopen');assert.equal(g.month,ago(2),'deshacer lo vuelve al mes previsto');
const lastDay=(m)=>{const [y,mo]=m.split('-').map(Number);return new Date(Date.UTC(y,mo,0)).getUTCDate()};
const eve=day(ago(2),lastDay(ago(2)));const next=day(ago(1),1);
db.cheques.push({id:'FIX-CH3',company:'Obal',supplier:'Prov',amount:50,kind:'Cheque',bank:'banco-inexistente',reference:'11',due:eve,issued:eve,state:'Debitado',debitedAt:next+'T01:30:00.000Z',covered:true,history:[]});
assert.equal(tpLocalDate(next+'T01:30:00.000Z'),eve);assert.ok(tpRows(ago(2)).some(r=>r.id==='FIX-CH3'&&r.realDate===eve),'punto 4: un débito a las 22:30 de Argentina queda en su día y su mes');
// Punto 5: copiar el mes no arrastra aguinaldo ni pendientes (no duplica deuda).
fresh();const pm=ago(1);
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Sueldos y cargas sociales',concept:'Sueldos',date:day(pm,5),projected:'1000',account:'OBAL|Bancor'}),'');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Sueldos y cargas sociales',concept:'Aguinaldo 2° semestre',date:day(pm,18),projected:'500',account:'OBAL|Bancor'}),'');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Gastos varios',concept:'Bono fin de año',date:day(pm,19),projected:'300',account:'OBAL|Bancor',extraordinary:'Sí'}),'');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Proveedores',concept:'Proveedor sin pagar',date:day(pm,20),projected:'700',account:'OBAL|Bancor'}),'');
for(const x of db.treasuryEntries.filter(x=>x.concept!=='Proveedor sin pagar'))confirmTreasuryEntry(ev({real:String(x.projected),realDate:x.date>T?T:x.date,account:'OBAL|Bancor'}),x.id);
const pmRows=db.treasuryEntries.filter(x=>x.month===pm);tpMonth=M;copyTreasuryMonth(ev({month:M,adjust:'0'}));
const cp=db.treasuryEntries.filter(x=>x.month===M&&x.origin==='copia');
assert.deepEqual(cp.map(x=>x.concept).sort(),['Aguinaldo 2° semestre','Bono fin de año','Sueldos'],'P10 de Javier: lo pagado se copia entero, incluso aguinaldo y extraordinarios; lo pendiente no');
// P10: gasto que se repite sólo en ciertos meses (aguinaldo en 6 y 12): se programa solo en ese mes.
const nm=Number(N.slice(5,7));saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Sueldos y cargas sociales',concept:'Aguinaldo programado',date:day(pm,3),projected:'900',account:'OBAL|Bancor',extraordinary:'Sí',repeatMonths:String(nm)+', 99, x'}),'');
const prog=db.treasuryEntries.find(x=>x.concept==='Aguinaldo programado');assert.deepEqual(prog.repeatMonths,[nm]);
confirmTreasuryEntry(ev({real:'900',realDate:prog.date>T?T:prog.date,account:'OBAL|Bancor'}),prog.id);
tpMonth=M;copyTreasuryMonth(ev({month:M,adjust:'0'}));assert.ok(!db.treasuryEntries.some(x=>x.month===M&&x.concept==='Aguinaldo programado'),'fuera de sus meses no se copia');
tpMonth=N;copyTreasuryMonth(ev({month:N,adjust:'10'}));const pr=db.treasuryEntries.find(x=>x.month===N&&x.concept==='Aguinaldo programado');assert.ok(pr&&pr.projected===990&&pr.state==='Proyectado','en su mes se programa solo, con el ajuste');
// P1-P5: orden de pago numerada, con proveedor, factura, importe y medio (cheque con número y fecha).
{db.company='Obal';db.receipts.push({uid:'REC-OP',company:'Obal',order:'OC-OP',invoice:'FA-0001',net:5000,tax:0,freight:0,perceptions:0,discount:0,supplier:'Proveedor Prueba'});const rc=db.receipts.find(x=>x.uid==='REC-OP');{const tot=receiptTotal(rc);savePayment(ev({requestId:req(),receiptId:rc.uid,amount:String(Math.min(1000,tot)),method:'Transferencia',due:opToday(),reference:'TR-1'}));
 const pays=db.expenses.filter(x=>x.company==='Obal'&&x.orderNo);assert.ok(pays.length>=1&&/^OP-\\d{5}$/.test(pays[0].orderNo),'el pago lleva número de orden');
 const nums=new Set(pays.map(x=>x.orderNo));assert.equal(nums.size,pays.length,'números de orden únicos');const h=poHtml(pays[0]);assert.ok(h.includes(pays[0].orderNo)&&h.includes('Transferencia')&&h.includes(rc.invoice));assert.ok(poSection().includes('Órdenes de pago'))}}
// P12: cash flow por semana y por mes (ingresos por cuenta, egresos blanco y negro).
tpMonth=M;const wk=tpFlowBuckets(M,'semana'),mn=tpFlowBuckets(M,'mes');assert.equal(mn.length,6);assert.ok(wk.length>=4&&wk.length<=6);assert.equal(wk[0].from,M+'-01');
assert.equal(tpAmount(wk.reduce((n,b)=>n+b.outW+b.outB,0)),tpAmount(mn[0].outW+mn[0].outB),'las semanas suman el mes');
for(const m of ['ambos','semana','mes']){tpFlowMode=m;const h=tpPanel();assert.ok(h.includes('Cash flow proyectado'));}tpFlowMode='ambos';

assert.ok(!cp.some(x=>/sin pagar/.test(x.concept)),'lo pendiente no se copia');
// Menores: confirmar no cambia de unidad; deshacer deja la acreditación en el historial.
fresh();saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Servicios',concept:'Agua',date:day(P,3),projected:'100',account:'OBAL|Bancor'}),'');
const w=db.treasuryEntries[0];confirmTreasuryEntry(ev({real:'100',realDate:day(P,3),account:'DEMO|Efectivo'}),w.id);assert.equal(w.state,'Proyectado','un egreso OBAL no se paga desde Caja DEMO');
saveTreasuryEntry(ev({requestId:req(),kind:'Ingreso',category:'Ventas',concept:'Venta',date:day(P,4),projected:'1000',account:'OBAL|Santander'}),'');
const v=db.treasuryEntries[1];confirmTreasuryEntry(ev({real:'1000',realDate:day(P,4),account:'OBAL|Santander',method:'QR',d_discounts:'0',d_commissions:'10',d_taxes:'0',d_vat:'0'}),v.id);saveTreasuryAccreditation(ev({amount:'990',date:day(P,5)}),v.id);
changeTreasuryEntry(ev({reason:'Error'}),v.id,'reopen');assert.equal(v.accreditation,null);assert.equal(v.history.at(-1).undone.accreditation.amount,990,'la acreditación deshecha queda en el historial');
// Mes de operación (pedido de Javier 10/12): el sueldo de noviembre pagado en diciembre se lista en noviembre por operación y en diciembre por caja; los saldos no cambian.
fresh();const opPrev=ago(1);
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Sueldos y cargas sociales',concept:'Sueldo nov',date:day(M,2),opMonth:opPrev,projected:'800',account:'OBAL|Bancor'}),'');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Servicios',concept:'Luz',date:day(M,3),projected:'100',account:'OBAL|Bancor'}),'');
const sn=db.treasuryEntries.find(x=>x.concept==='Sueldo nov'),luz=db.treasuryEntries.find(x=>x.concept==='Luz');
assert.equal(sn.opMonth,opPrev);assert.equal(sn.month,M);assert.equal(luz.opMonth,M,'por defecto, el mes de la fecha');
assert.deepEqual(tpOpRows(opPrev).map(r=>r.concept),['Sueldo nov']);assert.ok(!tpOpRows(M).some(r=>r.concept==='Sueldo nov'));
assert.ok(tpRows(M).some(r=>r.concept==='Sueldo nov'),'por caja sigue en el mes del pago');
confirmTreasuryEntry(ev({real:'800',realDate:day(M,2)>T?T:day(M,2),account:'OBAL|Bancor'}),sn.id);assert.equal(sn.opMonth,opPrev,'confirmar no cambia el mes de operación');
assert.equal(tpClose(opPrev,{})['OBAL|Bancor']||0,0,'el saldo de noviembre no se toca');
const nBad=db.treasuryEntries.length;saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Servicios',concept:'x',date:day(M,1),opMonth:'2026-13',projected:'5',account:'OBAL|Bancor'}),'');assert.equal(db.treasuryEntries.length,nBad,'mes de operación inválido no se carga');
saveTreasuryEntry(ev({requestId:req(),kind:'Egreso',category:'Servicios',concept:'DEMO_ONLY',date:day(M,2),opMonth:opPrev,projected:'50',account:'DEMO|Efectivo'}),'');
tpMonth=opPrev;tpViewBy='operacion';tpUnit='OBAL';assert.ok(!tpPanel().includes('DEMO_ONLY'),'operación respeta filtro OBAL');tpUnit='DEMO';assert.ok(!tpPanel().includes('Sueldo nov'),'operación respeta filtro DEMO');tpUnit='Todas';
tpMonth=N;copyTreasuryMonth(ev({month:N,adjust:'0'}));const salaryCopy=db.treasuryEntries.find(x=>x.copiedFrom===sn.id);assert.equal(salaryCopy.opMonth,M,'copiar sueldo preserva desfase operación/caja');assert.equal(salaryCopy.month,N);
tpMonth=opPrev;tpViewBy='operacion';assert.doesNotThrow(()=>tpPanel());assert.match(tpPanel(),/Movimientos que corresponden a/);tpViewBy='caja';assert.match(tpPanel(),/Movimientos del mes/);
`,ctx);
// Punto 1 (servidor): Coordinación y Compras no reciben líneas de tesorería del registro de actividad.
import('./server/treasury-visibility.mjs').then(({hideTreasury})=>{
 const payload=()=>({treasuryEntries:[{id:1}],treasuryOpenings:[{id:2}],audit:[{action:'Tesorería · pago confirmado',detail:'TES-1'},{action:'Venta',detail:'V-1'}]});
 for(const role of ['Coordinación','Compras','Caja','Depósito']){const p=hideTreasury(payload(),role);assert.deepEqual(p.treasuryEntries,[]);assert.deepEqual(p.treasuryOpenings,[]);assert.deepEqual(p.audit.map(a=>a.action),['Venta'],'punto 1: '+role+' no ve tesorería en el registro')}
 for(const role of ['Dirección','Administración']){const p=hideTreasury(payload(),role);assert.equal(p.audit.length,2);assert.equal(p.treasuryEntries.length,1)}
 console.log('Panel de tesorería: reglas OK');
}).catch(e=>{console.error(e);process.exit(1)});
