/* Additive local examples: load once, retain subsequent coverage/debit changes. */
function loadChequeExamples(){
 const batch='cheque-examples-20261118-v1';
 if(db.exampleBatches?.includes(batch))return false;
 operationDefaults(db);
 const p=db.products.find(p=>p.unit==='un');if(!p)return false;
 const company='Obal',today=opToday(),at=opNow();
 const dateOffset=n=>{const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
 const banks=['Banco demo · Cuenta A','Banco demo · Cuenta B'].map((name,i)=>{const id='BANCO-CH-EJ-'+i;if(!db.bankAccounts.some(b=>b.id===id))db.bankAccounts.push({id,company,name,commission:null,notes:'Cuenta ficticia para presentar vencimientos y cobertura.',exampleBatch:batch});return id});
 const examples=[
  ['01',-3,45000,false,'Cheque','Pendiente','Vencido sin cubrir'],
  ['02',-1,30000,true,'E-cheq','Pendiente','Vencido cubierto, aún no debitado'],
  ['03',0,60000,true,'Cheque','Pendiente','Vence hoy, fondos cubiertos'],
  ['04',1,25000,false,'E-cheq','Pendiente','Vence mañana, falta cubrir'],
  ['05',7,90000,false,'Cheque','Pendiente','Vence en una semana'],
  ['06',-2,20000,true,'E-cheq','Debitado','Débito ya confirmado · historial']
 ];
 examples.forEach(([suffix,days,amount,covered,kind,state,label],i)=>{
  const order='OC-CH-EJ-'+suffix,receiptId='REC-CH-EJ-'+suffix,paymentId='PAG-CH-EJ-'+suffix,id='CH-EJ-'+suffix,reference='DEMO-CH-'+suffix,bank=banks[i%2],qty=amount/1000;
  db.orders.push({id:order,company,supplier:p.supplier,date:dateOffset(-5),status:'Recibida',lines:[{id:p.id,qty,cost:1000,received:qty}],note:'Ejemplo ficticio · '+label,exampleBatch:batch});
  move(p.id,qty,'Recepción de ejemplo',order,company);
  db.receipts.push({uid:receiptId,company,order,supplier:p.supplier,invoice:'DEMO-COMPRA-CH-'+suffix,net:amount,tax:0,freight:0,perceptions:0,discount:0,receivedAt:at,invoiceDate:dateOffset(-5),paymentDue:dateOffset(days),paymentTerms:'Cheque diferido · ejemplo',reviewed:true,reviewer:'Datos de demostración',costLines:[{id:p.id,qty,actual:1000,ordered:1000,old:p.cost}],exampleBatch:batch});
  db.expenses.push({uid:paymentId,company,receiptId,supplier:p.supplier,amount,method:kind,date:dateOffset(-5),creditDate:dateOffset(days),reference,bank,by:'Datos de demostración',exampleBatch:batch});
  const history=[{at,by:'Datos de demostración',event:'Emitido · '+label}];if(covered)history.push({at,by:'Datos de demostración',event:'Fondos cubiertos'});if(state==='Debitado')history.push({at,by:'Datos de demostración',event:'Débito confirmado'});
  db.cheques.push({id,company,paymentId,receiptId,supplier:p.supplier,amount,kind,bank,reference,due:dateOffset(days),issued:dateOffset(-5),state,covered,history,...(state==='Debitado'?{debitedAt:at}:{}),exampleBatch:batch});
 });
 db.exampleBatches=[...(db.exampleBatches||[]),batch];
 db.audit.unshift({date:new Date().toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires'}),user:'Datos de demostración',company,action:'Ejemplos de cheques',detail:'6 cheques ficticios: 5 pendientes por $250.000 y uno debitado por $20.000. Compras y pagos vinculados; stock ingresado una vez.'});
 save();return true;
}
loadChequeExamples();render();
