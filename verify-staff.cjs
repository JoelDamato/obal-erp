const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const nodes=new Map(),storage=new Map(),sessions=new Map();const stub=()=>({innerHTML:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},remove(){},setAttribute(){},getAttribute(){return ''},insertAdjacentHTML(){},showModal(){},close(){},focus(){},addEventListener(){},querySelector(){return stub()},querySelectorAll(){return []}});
const ctx={console,Intl,Date,Math,JSON,Number,String,Object,Array,Set,Blob,URL,structuredClone,setTimeout(){},document:{addEventListener(){},querySelector(s){if(!nodes.has(s))nodes.set(s,stub());return nodes.get(s)},querySelectorAll(){return []},body:{classList:{toggle(){}}},createElement(){return {click(){}}}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},sessionStorage:{getItem:k=>sessions.get(k)||null,setItem:(k,v)=>sessions.set(k,v),removeItem:k=>sessions.delete(k)},FormData:class{constructor(f){return Object.entries(f)}},assert};ctx.window=ctx;vm.createContext(ctx);
const scripts=[...fs.readFileSync('dist/index.html','utf8').matchAll(/src="([^?]+)\?/g)].map(m=>m[1]).filter(s=>!['table-viewport.js','sidebar-icons.js','example-operations.js','backend.js','bootstrap.js'].includes(s));
for(const s of scripts){if(s==='operations-nov11.js')vm.runInContext('render=()=>{};',ctx);vm.runInContext(fs.readFileSync('dist/'+s,'utf8'),ctx,{filename:s})}
vm.runInContext(`
render=()=>{};toast=()=>{};const ev=f=>({preventDefault(){},target:f});
const png='data:image/png;base64,iVBORw0KGgo=',pdf='data:application/pdf;base64,JVBERi0=';
function reset(){db=seed();user=profiles.direccion;db.company='Obal';page='staff';documentView='pending';db.staff=[];db.staffPayments=[];db.staffFiles=[];staffSel=null}
reset();
// ficha completa
const base={name:'Ana Pérez',document:'30111222',cuil:'27-30111222-4',birth:'1990-05-02',civil:'Soltero/a',address:'Av. Goycoechea 2010',contact:'351 555 1234',email:'ana@example.com',emergencyName:'Luis',emergencyPhone:'351 555 0000',healthInsurance:'OSDE',bank:'CBU 000',contract:'Relación de dependencia',area:'Caja',schedule:'Lun-Sáb 8-14',start:'2026-01-05',position:'Cajera',salary:'900000',notes:'Premio por presentismo',status:'Activo'};saveStaff(ev(base));
assert.equal(db.staff.length,1);const ana=db.staff[0];assert.equal(ana.cuil,'27-30111222-4');assert.equal(ana.company,'Obal');assert.equal(ana.status,'Activo');
// validaciones
saveStaff(ev({name:'',position:'x',start:'2026-01-05'}));assert.equal(db.staff.length,1);
saveStaff(ev({name:'Mal',position:'x',start:'2026-13-45'}));assert.equal(db.staff.length,1);
saveStaff(ev({name:'Mal',position:'x',start:'2026-01-05',contract:'Inventado'}));assert.equal(db.staff.length,1);
// editar
saveStaff(ev({...base,position:'Encargada',status:'Baja',endDate:'2026-06-30',endReason:'Renuncia'}),ana.id);assert.equal(db.staff.length,1);assert.equal(db.staff[0].position,'Encargada');assert.equal(db.staff[0].endReason,'Renuncia');
// archivos
saveStaffFile(ev({category:'DNI (frente y dorso)',file:{size:10,type:'image/png',dataURL:png},note:'frente'}),ana.id);assert.equal(db.staffFiles.length,1);assert.equal(db.staffFiles[0].staffId,ana.id);assert.equal(db.staffFiles[0].company,'Obal');
saveStaffFile(ev({category:'Sanción o llamado de atención',file:{size:10,type:'application/pdf',dataURL:pdf}}),ana.id);assert.equal(db.staffFiles.length,2);
saveStaffFile(ev({category:'Otro documento',file:{size:10,type:'text/html',dataURL:'data:text/html;base64,AAAA'}}),ana.id);assert.equal(db.staffFiles.length,2);
saveStaffFile(ev({category:'Otro documento',file:{size:2e6,type:'image/png',dataURL:png}}),ana.id);assert.equal(db.staffFiles.length,2);
saveStaffFile(ev({category:'Inventada',file:{size:10,type:'image/png',dataURL:png}}),ana.id);assert.equal(db.staffFiles.length,2);
saveStaffFile(ev({category:'Otro documento',file:{size:0}}),ana.id);assert.equal(db.staffFiles.length,2);
saveStaffFile(ev({category:'Otro documento',file:{size:10,type:'image/png',dataURL:png}}),'no-existe');assert.equal(db.staffFiles.length,2);
// pagos
saveStaffPayment(ev({concept:'Sueldo liquidado',period:'2026-12',paidOn:'2026-12-18',amount:'850000',method:'Transferencia',account:'OBAL|Bancor',reference:'T-1',file:{size:10,type:'application/pdf',dataURL:pdf}}),ana.id);
assert.equal(db.staffPayments.length,1);assert.equal(db.staffPayments[0].amount,850000);assert.equal(db.staffFiles.length,3);assert.equal(db.staffFiles[0].paymentId,db.staffPayments[0].id);
assert.equal(db.treasuryEntries.length,1);assert.deepEqual([db.treasuryEntries[0].kind,db.treasuryEntries[0].state,db.treasuryEntries[0].real,db.treasuryEntries[0].account,db.treasuryEntries[0].staffPaymentId],['Egreso','Realizado',850000,'Bancor',db.staffPayments[0].id]);assert(!/Ana/.test(db.treasuryEntries[0].concept),'sin nombre en Tesorería');
saveStaffPayment(ev({concept:'Sueldo liquidado',period:'2026-12',paidOn:'2026-12-18',amount:'1',account:'OBAL|Efectivo',reference:'T-1'}),ana.id);assert.equal(db.staffPayments.length,1);
saveStaffPayment(ev({concept:'Sueldo liquidado',period:'2026-12',paidOn:'2026-12-18',amount:'-5',account:'OBAL|Efectivo',reference:'T-2'}),ana.id);assert.equal(db.staffPayments.length,1);
saveStaffPayment(ev({concept:'Aguinaldo',period:'2026-12',paidOn:'2026-12-18',amount:'100',account:'OBAL|Efectivo',reference:'T-3'}),'nadie');assert.equal(db.staffPayments.length,1);
// aislamiento entre empresas (Obal / Villa Allende)
db.company='Villa Allende';saveStaff(ev({name:'Beto',position:'Vendedor',start:'2026-02-01'}));assert.equal(db.staff.length,2);
assert.equal(staffFilesOf(db.staff[1].id).length,0);saveStaffFile(ev({category:'DNI (frente y dorso)',file:{size:10,type:'image/png',dataURL:png}}),ana.id);assert.equal(db.staffFiles.length,3,'no se puede subir a persona de otra empresa');
saveStaffPayment(ev({concept:'Aguinaldo',period:'2026-12',paidOn:'2026-12-18',amount:'100',account:'OBAL|Efectivo',reference:'T-9'}),ana.id);assert.equal(db.staffPayments.length,1);
saveStaffPayment(ev({concept:'Sueldo liquidado',period:'2026-12',paidOn:'2026-12-18',amount:'300',account:'DEMO|Efectivo',reference:'T-1'}),db.staff[1].id);assert.equal(db.staffPayments.length,2,'la misma referencia sirve en otra empresa');assert.equal(db.treasuryEntries[1].unit,'DEMO');
// sólo Dirección
db.company='Obal';user=profiles.admin||profiles.administracion||{...profiles.direccion,role:'Administración'};
const n=db.staff.length;saveStaff(ev({name:'Intruso',position:'x',start:'2026-01-01'}));assert.equal(db.staff.length,n);const fid=db.staffFiles[0].id;deleteStaffFile(fid);assert.equal(db.staffFiles.length,3);
user=profiles.direccion;
// quitar archivo
deleteStaffFile(fid);assert.equal(db.staffFiles.length,2);deleteStaffFile('xx');
// pantallas
let html='';set=h=>{html=h};
views.staff();assert.match(html,/Ana Pérez/);assert.doesNotMatch(html,/Beto/);assert.match(html,/Abrir ficha/);
staffSel=ana.id;views.staff();assert.match(html,/Carpeta de archivos/);assert.match(html,/Pagos de haberes/);assert.match(html,/27-30111222-4/);assert.match(html,/850[.,]000/);assert.match(html,/Sanción o llamado de atención/);
ana.name='<img src=x onerror=alert(1)>';views.staff();assert.doesNotMatch(html,/<img src=x/);
db.company='Todas';staffSel=null;views.staff();assert.match(html,/Elegí una empresa/);
user=profiles.caja;views.staff();assert.match(html,/Acceso reservado/);
`,ctx);
console.log('staff-hr OK');
