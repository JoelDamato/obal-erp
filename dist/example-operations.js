/* One-time, additive demo fixtures. Existing operations are preserved. */
function loadExampleOperations(){
 const marker='document-examples-v1';
 if(db.exampleBatches?.includes(marker))return false;
 const p=db.products.find(p=>p.code==='VAS-TL-NA');
 if(!p)return false;
 const company='Obal',date=new Date().toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'});
 for(const [suffix,qty,invoice] of [['F',100,'DEMO-C-0001'],['P',200,'']]){
  const id='OC-EJEMPLO-'+suffix;
  db.orders.unshift({id,company,supplier:p.supplier,date:'2026-11-06',status:'Recibida',lines:[{id:p.id,qty,cost:150,received:qty}],note:'Ejemplo para comparar vistas',exampleBatch:marker});
  move(p.id,qty,'Recepción',id,company);
  db.receipts.unshift({company,order:id,supplier:p.supplier,invoice:invoice||'Pendiente de factura',net:qty*150,tax:0,freight:0,perceptions:0,discount:0,attachment:'',receivedAt:new Date().toISOString(),costLines:[{id:p.id,old:p.cost,actual:150,ordered:150,qty}],reviewed:true,exampleBatch:marker});
 }
 for(const [suffix,qty,invoice] of [['F',10,'DEMO-V-0001'],['P',20,'']]){
  const id='V-EJEMPLO-'+suffix,total=qty*280;
  move(p.id,-qty,'Venta',id,company);
  db.sales.unshift({id,company,date,hour:12,client:'Cliente ejemplo · '+(invoice?'facturada':'pendiente'),terminal:'Caja 1',payment:'Efectivo',cash:total,total,margin:qty*(280-150),lines:[{id:p.id,units:qty,qty,price:280,cost:150,mode:0}],invoiceReference:invoice,documentStatus:invoice?'invoiced':'pending',exampleBatch:marker});
 }
 db.exampleBatches=[...(db.exampleBatches||[]),marker];
 save();return true;
}
loadExampleOperations();
render();
