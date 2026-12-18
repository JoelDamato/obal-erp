const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const nodes=new Map(),storage=new Map(),sessions=new Map();const stub=()=>({innerHTML:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},remove(){},setAttribute(){},getAttribute(){return ''},insertAdjacentHTML(){},showModal(){},close(){},focus(){},addEventListener(){},querySelector(){return stub()},querySelectorAll(){return []}});
const ctx={console,Intl,Date,Math,JSON,Number,String,Object,Array,Set,Blob,URL,structuredClone,setTimeout(){},document:{addEventListener(){},querySelector(s){if(!nodes.has(s))nodes.set(s,stub());return nodes.get(s)},querySelectorAll(){return []},body:{classList:{toggle(){}}},createElement(){return {click(){}}}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},sessionStorage:{getItem:k=>sessions.get(k)||null,setItem:(k,v)=>sessions.set(k,v),removeItem:k=>sessions.delete(k)},FormData:class{constructor(f){return Object.entries(f)}},assert};ctx.window=ctx;vm.createContext(ctx);
const scripts=[...fs.readFileSync('dist/index.html','utf8').matchAll(/src="([^?]+)\?/g)].map(m=>m[1]).filter(s=>!['table-viewport.js','sidebar-icons.js','example-operations.js','backend.js','bootstrap.js'].includes(s));
for(const s of scripts){if(s==='operations-nov11.js')vm.runInContext('render=()=>{};',ctx);vm.runInContext(fs.readFileSync('dist/'+s,'utf8'),ctx,{filename:s})}
vm.runInContext(`
render=()=>{};views.sales=()=>{};const ev=f=>({preventDefault(){},target:f});
function reset(){db=seed();user=profiles.direccion;documentView='invoiced';documentRendering=false;cart=[];saleClient='final';page='sales';activeOrder=null;}
reset();
documentView='all';db.company='Todas';assert.equal(guard('pos'),false);
db.company='Obal';assert.equal(guard('pos'),false);assert.equal(guard('bank'),false);assert.equal(guard(),false);
page='catalog';assert.equal(guard('pos'),false);page='sales';documentView='pending';
db.bankAccounts.push({id:'qr',company:'Obal',name:'Francés',methods:['QR']},{id:'villa',company:'Villa Allende',name:'Otra',methods:['Tarjeta']});
openCashSession(ev({terminal:'Caja 1',opening:'0',expectedClose:''}));
addCart(ev({product:'1',qty:'1'}));
for(const bankId of ['qr','villa','missing']){
 checkout(ev({terminal:'Caja 1',payment:'Tarjeta',bankId}));
 assert.equal(db.sales.length,0);assert.equal(cart.length,1);
}
checkout(ev({terminal:'Caja 1',payment:'QR',bankId:'qr'}));
assert.equal(db.sales[0].bankName,'Francés');assert.equal(db.sales[0].payment,'QR');
assert.match(collectionRows(db.sales),/Francés/);
reset();
openCashSession(ev({terminal:'Caja 1',opening:'100',expectedClose:''}));const session=myCashSession();assert.ok(session);const opening=stock(pby(1));addCart(ev({product:'1',qty:'1000'}));assert.equal(cart.length,1);checkout(ev({terminal:'Caja 1',payment:'Efectivo',cashPart:'0'}));const s=db.sales[0];assert.ok(s);assert.equal(stock(pby(1)),opening-1000);assert.equal(s.cashSessionId,session.id);assert.equal(cashSessionBalance(session),100+s.total);assert.ok(db.alerts.some(x=>x.title.includes('negativo')));
const moves=db.movements.length,total=s.total;issueDemoInvoice(s.id,'error');assert.ok(!s.invoiceReference);issueDemoInvoice(s.id,'ok');issueDemoInvoice(s.id,'ok');assert.equal(db.movements.length,moves);assert.equal(db.sales.length,1);assert.equal(s.total,total);assert.equal(s.fiscal.attempts.length,2);
correctPayment(ev({payment:'Tarjeta',cashPart:'0',reason:'Medio incorrecto'}),s.id);assert.equal(cashSessionBalance(session),100);assert.equal(db.movements.length,moves);assert.equal(s.total,total);
requestCashAction(ev({action:'Retiro a caja fuerte',amount:'20',note:'Sobre 1'}));let req=db.cashApprovals.at(-1);approveCash(req.id,true);assert.equal(req.state,'Pendiente');user=profiles.coordinadora;approveCash(req.id,true);approveCash(req.id,true);assert.equal(session.withdrawals.length,1);assert.equal(cashSessionBalance(session),80);user=profiles.direccion;requestCashAction(ev({action:'Cerrar caja',amount:'78',note:'Arqueo'}));req=db.cashApprovals.at(-1);assert.equal(session.state,'closing');assert.equal(user,null);user=profiles.coordinadora;approveCash(req.id,true);assert.equal(session.state,'closed');assert.equal(session.difference,-2);user=profiles.direccion;correctPayment(ev({payment:'Mixto',cashPart:'10',reason:'Ajuste posterior'}),s.id);assert.equal(session.expectedAtClose,80);assert.equal(cashSessionBalance(session)-session.expectedAtClose,10);
reset();const r={uid:'r1',company:'Obal',supplier:'Polides',invoice:'Pendiente de factura',order:'OC-0041',net:1000,tax:0,freight:0,perceptions:0,discount:0};db.receipts.push(r);db.bankAccounts.push({id:'b1',company:'Obal',name:'Banco demo'});const payment={receiptId:'r1',amount:'400',method:'Cheque',bank:'b1',reference:'001',due:opToday()};savePayment(ev(payment));assert.equal(treasuryTotals().debt,600);assert.equal(treasuryTotals().cheques,400);assert.equal(treasuryTotals().total,1000);const ch=db.cheques[0];chequeAction(ch.id,'covered');assert.equal(treasuryTotals().total,1000);savePayment(ev(payment));assert.equal(db.expenses.length,1);settleCheque(ev({method:'E-cheq',reference:'002',due:opToday(),reason:'Reemplazo'}),ch.id,'replace');assert.equal(treasuryTotals().total,1000);assert.equal(db.expenses.length,1);const next=db.cheques[1];settleCheque(ev({reason:'Confirmado banco'}),next.id,'debit');settleCheque(ev({reason:'Repetido'}),next.id,'debit');assert.equal(treasuryTotals().total,600);assert.equal(db.expenses.length,1);
// A count applies its delta to the current stock, preserving a sale after the cutoff.
const p=pby(2),baseline=stock(p);countDraft={company:co(),at:opNow(),rows:[{id:p.id,baseline}]};move(p.id,-3,'Venta','concurrente');saveCount(ev({['p'+p.id]:String(baseline+10),sector:'Depósito'}));assert.equal(stock(p),baseline+7);assert.ok(p.countControl.Obal);const count=db.countSessions[0];applyCount(count);assert.equal(stock(p),baseline+7);
// Pending count from purchasing is approved once by another profile.
user=profiles.compras;countDraft={company:co(),at:opNow(),rows:[{id:p.id,baseline:stock(p),revision:p.countRevision[co()]||0}]};saveCount(ev({['p'+p.id]:String(stock(p)+5),sector:'Depósito'}));const pending=db.countSessions.at(-1);assert.equal(pending.state,'Pendiente');user=profiles.direccion;approveCount(pending.id);approveCount(pending.id);assert.equal(stock(p),baseline+12);
// Central and company boundaries reject mutation, while preserving the cart.
documentView='all';const expenseCount=db.expenses.length;savePayment(ev({...payment,reference:'003',amount:'100'}));assert.equal(db.expenses.length,expenseCount);assert.equal(guard(),false);documentView='invoiced';db.company='Villa Allende';savePayment(ev({...payment,reference:'003',amount:'100'}));assert.equal(db.expenses.length,expenseCount);db.company='Obal';user=profiles.compras;savePayment(ev({...payment,reference:'003',amount:'100'}));assert.equal(db.expenses.length,expenseCount);
// Receipt invoice linking does not change account payment/cheque identity.
r.invoice='A-001';assert.equal(treasuryTotals().debt,600);assert.equal(treasuryTotals().cheques,0);
save();assert.ok(JSON.parse(localStorage.getItem(KEY)).cheques.length===2);
user=profiles.direccion;for(const pageName of ['treasury','cashSessions','staff','finance','dashboard','alerts','audit']){page=pageName;views[pageName]();}
console.log('PASS: negative stock, automatic pricing, sale/invoice idempotency, payment correction, cashier sessions, independent approval, closing snapshot, cheque replacement/debit, supplier debt, count cutoff, Central/company/role guards, persistence and new views.');
`,ctx);

(async()=>{await vm.runInContext(`(async()=>{
reset();
// Transfer replay, not only cheque reference deduplication.
db.receipts.push({uid:'replay',company:'Obal',supplier:'Polides',order:'OC-0041',net:1000});
const pay={requestId:'same-submit',receiptId:'replay',amount:'100',method:'Transferencia',due:opToday()};savePayment(ev(pay));savePayment(ev(pay));assert.equal(db.expenses.length,1);assert.equal(treasuryTotals().debt,900);
// Two overlapping count baselines may not both correct the same physical inventory.
const counted=pby(1),initial=stock(counted);const first={state:'Pendiente',id:'first',company:co(),at:opNow(),rows:[{id:1,baseline:initial,count:initial+5,revision:0}]};const second=structuredClone(first);second.id='second';assert.equal(applyCount(first),true);assert.equal(applyCount(second),false);assert.equal(stock(counted),initial+5);
// No legacy writes from Central, including calendar and invoice control.
documentView='all';const calendar=JSON.stringify(db.events);saveCommercialEvent(ev({name:'must-not-save',date:opToday(),category:'Todos',note:'test'}));assert.equal(JSON.stringify(db.events),calendar);checkInvoice(0);assert.ok(!db.receipts[0].reviewed);
// Purchasing cannot approve its own stock adjustment.
documentView='invoiced';user=profiles.compras;db.requests.push({key:778,id:1,delta:1,company:co(),reason:'test'});approveAdjustment(778,true);assert.ok(!db.requests[0].done);
// Integer stock validation on receipt and successful partial receipt + invoice linking.
user=profiles.direccion;const before=stock(pby(5));const receiptInput={q0:'0.5',actual0:'650',invoice:'',tax:'0',freight:'0',perceptions:'0',discount:'0'};
await receive(ev(receiptInput),'OC-0041');assert.equal(stock(pby(5)),before);
await receive(ev({...receiptInput,q0:'2'}),'OC-0041');assert.equal(stock(pby(5)),before+2);const received=db.receipts.find(r=>r.order==='OC-0041'&&r.net===1300);assert.ok(received);operationDefaults(db);const countMovements=db.movements.length;
await updateInvoice(ev({invoice:'QA-RECEIPT',tax:'10',freight:'0',perceptions:'0',discount:'0'}),db.receipts.indexOf(received));assert.equal(db.movements.length,countMovements);assert.equal(receiptTotal(received),1310);
// Historical commissions remain fixed when bank configuration changes.
db.bankAccounts.push({id:'rate',company:co(),name:'Test card',commission:2});openCashSession(ev({terminal:'Caja 1',opening:'0',expectedClose:''}));cart=[{id:2,units:10,qty:10,cost:pby(2).cost}];checkout(ev({terminal:'Caja 1',payment:'Mixto',cashPart:'100',bankId:'rate'}));const sold=db.sales[0];assert.equal(sold.commission,roundPrice((sold.total-100)*.02));db.bankAccounts.find(b=>b.id==='rate').commission=9;assert.equal(sold.commissionRate,2);
// Independent operator drafts. Logging back in restores only the owner's cart.
cart=[{id:2,units:3,qty:3,cost:pby(2).cost}];logout();signIn('caja');assert.equal(cart.length,0);logout();signIn('direccion');assert.equal(cart.length,1);assert.equal(cart[0].units,3);
// Replacing a cheque with a future transfer may not erase the pending debt.
db.cheques=[{id:'replace-cash',company:co(),amount:80,state:'Pendiente',bank:'rate',reference:'original',history:[]}];const expensesBeforeReplacement=db.expenses.length;settleCheque(ev({method:'Transferencia',reference:'transfer-1',due:'2099-01-01',reason:'Future'}),'replace-cash','replace');assert.equal(db.cheques[0].state,'Pendiente');settleCheque(ev({method:'Transferencia',reference:'transfer-1',due:opToday(),reason:'Confirmed'}),'replace-cash','replace');assert.equal(db.cheques[0].state,'Reemplazado');assert.equal(db.expenses.length,expensesBeforeReplacement);assert.equal(treasuryTotals().cheques,0);
// Coverage remains debt, late nondebited cheques remain outstanding.
db.cheques=[{id:'late',reference:'LATE-TEST',company:co(),amount:100,covered:true,state:'Pendiente',due:'2026-01-01'},{id:'done',company:co(),amount:500,covered:true,state:'Debitado',due:'2026-01-01'}];assert.equal(treasuryTotals().cheques,100);assert.equal(chequeDue(db.cheques[0]),'Fecha pasada');assert.ok(operationalAlerts().some(a=>a.title.includes('LATE-TEST')));
reset();assert.equal(loadChequeExamples(),true);assert.equal(db.cheques.length,6);assert.equal(treasuryTotals().debt,0);assert.equal(treasuryTotals().cheques,250000);const fixtureMoves=db.movements.length,fixtureStock=stock(pby(1));assert.equal(loadChequeExamples(),false);assert.equal(db.movements.length,fixtureMoves);assert.equal(stock(pby(1)),fixtureStock);settleCheque(ev({reason:'Banco confirmó débito de ejemplo'}),'CH-EJ-03','debit');assert.equal(treasuryTotals().cheques,190000);assert.equal(db.expenses.length,6);assert.equal(db.movements.length,fixtureMoves);assert.equal(loadChequeExamples(),false);assert.equal(treasuryTotals().cheques,190000);
console.log('PASS: payment replay, overlapping counts, legacy Central guard, purchasing permissions, integer receipt, invoice linking, fee snapshot, separate operator drafts and covered/overdue cheque debt.');
})()`,ctx)})().catch(e=>{console.error(e);process.exitCode=1});
