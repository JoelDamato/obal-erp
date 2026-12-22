/* Documentary status is independent of delivery, stock and payment. */
let documentView=localStorage.getItem('obal-document-view')||'all';
if(!['all','invoiced','pending'].includes(documentView))documentView='all';
let documentRendering=false;
function companyRecords(arr){return arr.filter(x=>co()==='Todas'||x.company===co())}
function saleDocumentState(s){return s.invoiceReference?'invoiced':'pending'}
function applyDocumentFilter(arr,rows){if(!documentRendering||documentView==='all')return rows;if(arr===db.receipts)return rows.filter(r=>purchaseDocumentState(r)===documentView);if(arr===db.sales)return rows.filter(s=>saleDocumentState(s)===documentView);return rows}
function salesBreakdown(){const sales=companyRecords(db.sales);return ['invoiced','pending'].map(state=>{const rows=sales.filter(s=>saleDocumentState(s)===state);return {state,count:rows.length,total:rows.reduce((a,s)=>a+s.total,0),cash:rows.reduce((a,s)=>a+(s.cash||0),0),margin:rows.reduce((a,s)=>a+s.margin,0)}})}
function purchaseDocumentState(r){return (r.invoice||'').trim()&&r.invoice.trim().toLowerCase()!=='pendiente de factura'?'invoiced':'pending'}
function receiptTotal(r){return ['net','tax','freight','perceptions'].reduce((a,k)=>a+(Number(r[k])||0),0)-(Number(r.discount)||0)}
function purchasesBreakdown(){return ['invoiced','pending'].map(state=>{const rows=companyRecords(db.receipts).filter(r=>purchaseDocumentState(r)===state);return {state,count:rows.length,total:rows.reduce((a,r)=>a+receiptTotal(r),0)}})}
function purchaseSummary(){const rows=purchasesBreakdown().filter(r=>documentView==='all'||r.state===documentView);return `<section class="document-summary"><div><b>Compras recibidas · ${esc(co())}</b><small>Stock ingresado una sola vez. Pendientes: valorización provisional. No incluye mercadería aún no recibida.</small></div><div class="document-totals">${rows.map(r=>`<span>${r.state==='invoiced'?'Con factura':'Pendientes de factura'}<strong>${money(r.total)}</strong><small>${r.count} recepciones</small></span>`).join('')}${documentView==='all'?`<span>Total Central<strong>${money(rows.reduce((a,r)=>a+r.total,0))}</strong><small>Con factura + pendientes</small></span>`:''}</div><button onclick="purchaseDocuments()">Ver recepciones y facturas</button></section>`}
function purchaseDocuments(){const rows=companyRecords(db.receipts).filter(r=>documentView==='all'||purchaseDocumentState(r)===documentView);modal('Recepciones y facturas de compra',table(['ORDEN / PROVEEDOR','ESTADO','IMPORTE RECIBIDO',''],rows.map(r=>`<tr><td>${esc(r.order)}<small>${esc(r.supplier||db.orders.find(o=>o.id===r.order)?.supplier||'')} · ${esc(r.company)}</small></td><td>${purchaseDocumentState(r)==='invoiced'?esc(r.invoice):'Pendiente de factura'}</td><td>${money(receiptTotal(r))}</td><td><button onclick="invoiceForm(${db.receipts.indexOf(r)})">${purchaseDocumentState(r)==='invoiced'?'Ver / editar factura':'Vincular factura'}</button></td></tr>`)))}
function consolidatedOperations(){
 const sales=salesBreakdown(),purchases=purchasesBreakdown();
 return {sales,purchases,salesTotal:sales.reduce((a,r)=>a+r.total,0),purchaseTotal:purchases.reduce((a,r)=>a+r.total,0),payments:companyRecords(db.expenses).reduce((a,e)=>a+(Number(e.amount)||0),0)};
}
function operationsOverview(){
 if(documentView!=='all')return documentarySummary()+purchaseSummary();
 const d=consolidatedOperations();
 return `<section class="card operations-overview"><div class="section-title"><h3>Central · ventas y compras · ${esc(co())}</h3><span class="pill">Todo el historial local</span></div><p class="muted">Facturadas y pendientes juntas, con el desglose de cada categoría.</p>`+table(['OPERACIONES','FACTURADAS','PENDIENTES DE FACTURA','TOTAL CENTRAL'],[['Ventas confirmadas',d.sales,d.salesTotal],['Compras recibidas',d.purchases,d.purchaseTotal]].map(([name,rows,total])=>`<tr><td><strong>${name}</strong></td>${rows.map(r=>`<td>${money(r.total)}<small>${r.count} ${name==='Ventas confirmadas'?'ventas':'recepciones'}</small></td>`).join('')}<td><strong>${money(total)}</strong></td></tr>`))+`<p class="muted">Cada venta o recepción se cuenta una sola vez. Vincular su factura cambia de categoría; los cargos de compra que se editen sí actualizan su importe. Compras pendientes: valorización provisional. No incluye presupuestos sin confirmar ni mercadería por recibir.</p><div class="actions"><button onclick="saleDocuments()">Ver ventas y comprobantes</button><button onclick="purchaseDocuments()">Ver recepciones y facturas</button></div></section>`;
}
function changeDocumentView(value){if(!['all','invoiced','pending'].includes(value))return;if(value!==documentView&&document.querySelector('#modal[open] #pv-send'))closeModal();
 documentView=value;localStorage.setItem('obal-document-view',value);
 const history=page==='sales'&&document.querySelector('#pos-history');
 if(!history)return render();
 // Keep the checkout, modal and current input selection intact.
 applyViewClasses();
 history.outerHTML=saleHistoryHTML();
 if(typeof syncPosView==='function')syncPosView();
 toast({all:'Central',invoiced:'OBAL',pending:'Facturas 2'}[value]);
}
function documentarySummary(){const rows=salesBreakdown().filter(r=>documentView==='all'||r.state===documentView),total=rows.reduce((a,r)=>a+r.total,0);return `<section class="document-summary"><div><b>Ventas confirmadas · ${esc(co())}</b><small>${documentView==='all'?'Central':documentView==='invoiced'?'Vista: OBAL':'Vista: Facturas 2'}. Stock, caja y reposición incluyen todas las ventas confirmadas.</small></div><div class="document-totals">${rows.map(r=>`<span>${r.state==='invoiced'?'Facturadas':'Pendientes de facturar'}<strong>${money(r.total)}</strong><small>${r.count} ventas · efectivo ${money(r.cash)}</small></span>`).join('')}${documentView==='all'?`<span>Total Central<strong>${money(total)}</strong><small>No incluye presupuestos sin confirmar</small></span>`:''}</div><button onclick="saleDocuments()">Ver ventas y comprobantes</button></section>`}
function saleDocuments(){const rows=companyRecords(db.sales).filter(s=>documentView==='all'||saleDocumentState(s)===documentView);modal('Ventas confirmadas y comprobantes',`<p class="muted">Confirmar una venta registra el cobro y descuenta stock. Vincular su factura solo cambia el estado documental. Facturas de demostración: no hay emisión fiscal ni CAE.</p>`+table(['VENTA / CLIENTE','TOTAL COBRADO','ESTADO','COMPROBANTE',''],rows.map(s=>`<tr><td>${esc(s.id)}<small>${esc(s.client)} · ${esc(s.company)}</small></td><td>${money(s.total)}<small>${esc(s.payment)}</small></td><td><span class="pill ${s.invoiceReference?'green':'yellow'}">${s.invoiceReference?'Facturada · simulada':'Pendiente de facturar'}</span></td><td>${esc(s.invoiceReference||'Sin vincular')}</td><td><button onclick="fiscalForm('${s.id}')">Factura / NC de prueba</button>${!s.invoiceReference?`<button onclick="saleInvoiceForm('${s.id}')">Vincular factura</button>`:'Vinculada'}</td></tr>`))) }
function saleInvoiceForm(id){const s=db.sales.find(s=>s.id===id);if(!s||s.invoiceReference)return toast('La venta ya tiene factura vinculada');if(co()==='Todas'||co()!==s.company)return toast('Seleccioná la empresa de la venta');modal('Vincular factura · '+esc(id),`<div class="notice">${esc(s.client)} · ${money(s.total)}. La mercadería y el cobro ya fueron registrados. Esta acción no modifica stock, caja ni el importe de la venta.</div><form onsubmit="linkSaleInvoice(event,'${s.id}')">${field('Referencia del comprobante simulado',inp('reference','','text','required placeholder="Ej. A-0001-00000015"'))}<div class="form-actions"><button class="primary">Vincular sin repetir movimientos</button></div></form>`)}
function linkSaleInvoice(e,id){const f=values(e),s=db.sales.find(s=>s.id===id),ref=(f.reference||'').trim();if(!s||co()==='Todas'||co()!==s.company)return toast('Seleccioná la empresa de la venta');if(s.invoiceReference)return toast('Esta venta ya tiene factura: no se realizaron cambios');if(!ref)return toast('Ingresá la referencia');if(db.sales.some(x=>x.company===s.company&&x.invoiceReference?.toUpperCase()===ref.toUpperCase()))return toast('Ese comprobante ya está vinculado a otra venta');s.invoiceReference=ref;s.invoiceLinkedAt=new Date().toISOString();s.invoiceLinkedBy=user.name;s.documentStatus='invoiced';db.customerOrders.filter(o=>o.saleId===id).forEach(o=>o.invoiced=true);log('Factura vinculada a venta',id+' · '+ref+' · sin movimiento de stock ni cobro');save();closeModal();render();toast('Factura vinculada; stock y cobros conservados')}
const checkoutBeforeDocuments=checkout;checkout=function(e){const before=db.sales.length,orderId=activeOrder;checkoutBeforeDocuments(e);if(db.sales.length>before){const s=db.sales[0];s.documentStatus='pending';if(orderId){const o=db.customerOrders.find(o=>o.id===orderId);if(o)o.invoiced=false}save();$('#modal').insertAdjacentHTML('beforeend',`<div class="notice"><b>Venta confirmada pendiente de facturar.</b> Stock y cobro registrados una sola vez.</div><button onclick="saleInvoiceForm('${s.id}')">Vincular factura</button>`);render()}};
// Every screen shares the same selector and cross-company breakdown. Operational data remains complete.
for(const [name,view] of Object.entries(views)){views[name]=function(...args){const previous=documentRendering;documentRendering=true;try{return view(...args)}finally{documentRendering=previous;if(user&&['dashboard','finance'].includes(name)){$('#content').insertAdjacentHTML('afterbegin',operationsOverview())}}}}
const renderBeforeDocuments=render;render=function(){renderBeforeDocuments();applyViewClasses()};
function applyViewClasses(){document.body.classList.toggle('view-invoiced',!!user&&documentView==='invoiced');document.body.classList.toggle('view-pending',!!user&&documentView==='pending')};
// Counters are display-only; demand and incoming calculations must never lose sales or purchases.
const demandBeforeDocuments=demandCalc;demandCalc=function(p){const prev=documentRendering;documentRendering=false;try{return demandBeforeDocuments(p)}finally{documentRendering=prev}};
const cashBeforeDocuments=cashForm;cashForm=function(){const prev=documentRendering;documentRendering=false;try{return cashBeforeDocuments()}finally{documentRendering=prev}};
render();
const orderToSaleBeforeDocuments=orderToSale;orderToSale=function(id){const o=db.customerOrders.find(o=>o.id===id);if(o?.saleId||o?.paid)return toast('Este pedido ya tiene una venta confirmada. Vinculá su factura sin volver a cobrar.');return orderToSaleBeforeDocuments(id)};
const updateOrderBeforeDocuments=updateOrder;updateOrder=function(id,key,value){if(key==='invoiced'){const o=db.customerOrders.find(o=>o.id===id);if(!o?.saleId)return toast('Primero confirmá la venta del pedido');if(!db.sales.find(s=>s.id===o.saleId)?.invoiceReference)return saleInvoiceForm(o.saleId);return toast('El estado de factura depende del comprobante vinculado')}return updateOrderBeforeDocuments(id,key,value)};

// Use physical digit codes so Option shortcuts also work on macOS keyboards.
function documentViewShortcut(event){
  if(!user||!event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.isComposing)return;
  const editing=event.target?.closest?.('input, textarea, select, [contenteditable="true"]')||document.querySelector('dialog[open]');
  if(event.code==='Digit0'&&!editing&&!event.repeat){event.preventDefault();toggleSidebar();return;}
  const next={Digit1:'invoiced',Digit2:'pending',Digit3:'all'}[event.code];
  if(!next||editing&&!(page==='sales'&&document.querySelector('#pos-history')))return;
  event.preventDefault();
  if(event.repeat)return;
  changeDocumentView(next);
}
document.addEventListener('keydown',documentViewShortcut);

const receiveBeforePurchaseDocuments=receive;
const receivingOrders=new Set();
receive=async function(e,id){
 e.preventDefault();const order=db.orders.find(o=>o.id===id);
 if(!order||co()==='Todas'||order.company!==co())return toast('Seleccioná la empresa de la compra');
 if(receivingOrders.has(id))return;
 const f=Object.fromEntries(new FormData(e.target));
 if(['tax','freight','perceptions','discount'].some(k=>!Number.isFinite(Number(f[k]||0))||Number(f[k]||0)<0))return toast('Revisá los importes del comprobante');
 receivingOrders.add(id);
 try{await receiveBeforePurchaseDocuments(e,id)}finally{receivingOrders.delete(id)}
};
const invoiceFormBeforePurchaseDocuments=invoiceForm;
invoiceForm=function(i){const r=db.receipts[i];if(!r||co()==='Todas'||r.company!==co())return toast('Seleccioná la empresa de la recepción');invoiceFormBeforePurchaseDocuments(i);if(purchaseDocumentState(r)==='pending')$('#modal input[name="invoice"]').value='';$('#modal').insertAdjacentHTML('beforeend','<p class="muted">Los importes corresponden solo a esta recepción. Si una factura reúne varias recepciones, distribuí sus cargos entre ellas. Vincularla no registra pagos ni nuevos ingresos de stock.</p>')};
const updateInvoiceBeforePurchaseDocuments=updateInvoice;
const linkingReceipts=new Set();
updateInvoice=async function(e,i){
 e.preventDefault();const r=db.receipts[i],f=Object.fromEntries(new FormData(e.target));
 if(!r||co()==='Todas'||r.company!==co())return toast('Seleccioná la empresa de la recepción');
 if(linkingReceipts.has(r))return;
 const ref=(f.invoice||'').trim();
 if(!ref||ref.toLowerCase()==='pendiente de factura')return toast('Ingresá un número de factura válido');
 if(['tax','freight','perceptions','discount'].some(k=>!Number.isFinite(Number(f[k]))||Number(f[k])<0))return toast('Revisá los importes del comprobante');
 linkingReceipts.add(r);
 try{await updateInvoiceBeforePurchaseDocuments(e,i);if(purchaseDocumentState(r)==='invoiced'){r.invoice=r.invoice.trim();r.invoiceLinkedAt=r.invoiceLinkedAt||new Date().toISOString();save()}}finally{linkingReceipts.delete(r)}
};
