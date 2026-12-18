import test from 'node:test';import assert from 'node:assert/strict';
process.env.DATABASE_URL??='postgres://qa:qa@qa.neon.tech/obal_qa';process.env.OBAL_ENVIRONMENT??='test';
const {execute,commandRoles}=await import('./command-engine.mjs');const {detachEvidence}=await import('./attachments.mjs');const {projectState}=await import('./commands.mjs');
const form=fields=>({$form:true,fields}),png='data:image/png;base64,iVBORw0KGgo=';
import vm from 'node:vm';import {readFileSync} from 'node:fs';
const stub=()=>({innerHTML:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},remove(){},setAttribute(){},getAttribute(){return ''},insertAdjacentHTML(){},showModal(){},close(){},focus(){},addEventListener(){},querySelector(){return stub()},querySelectorAll(){return []}});
const ctx={console,Intl,Date,Math,JSON,Number,String,Object,Array,Set,URL,structuredClone,setTimeout(){},document:{addEventListener(){},querySelector(){return stub()},querySelectorAll(){return []},body:{classList:{toggle(){}}},createElement:stub},localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}}};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(readFileSync('dist/app.js','utf8'),ctx);
const base=JSON.parse(vm.runInContext('JSON.stringify(Object.assign(seed(),{staff:[],staffPayments:[],staffFiles:[],company:"Obal"}))',ctx));
const dir={id:'u1',name:'Javier',role:'Dirección',companies:['Obal','Villa Allende']};
test('RRHH: ficha, archivo, pago y permisos en el servidor',async()=>{
 for(const a of ['saveStaff','saveStaffFile','deleteStaffFile','saveStaffPayment'])assert.deepEqual(commandRoles[a],['Dirección']);
 let s=(await execute(structuredClone(base),dir,{action:'saveStaff',company:'Obal',args:[form({name:'Ana',position:'Caja',start:'2026-01-05',document:'30111222',cuil:'27-30111222-4',status:'Activo'}),'']})).payload;
 const id=s.staff[0].id;assert.equal(s.staff[0].cuil,'27-30111222-4');
 s=(await execute(s,dir,{action:'saveStaffFile',company:'Obal',args:[form({category:'DNI (frente y dorso)',file:{size:10,type:'image/png',dataURL:png}}),id]})).payload;assert.equal(s.staffFiles.length,1);
 s=(await execute(s,dir,{action:'saveStaffPayment',company:'Obal',args:[form({concept:'Sueldo liquidado',period:'2026-12',paidOn:'2026-12-18',amount:'1000',method:'Efectivo',account:'OBAL|Efectivo',reference:'R-1'}),id]})).payload;assert.equal(s.staffPayments.length,1);assert.equal(s.treasuryEntries.at(-1).state,'Realizado');
 await assert.rejects(execute(s,dir,{action:'saveStaffPayment',company:'Obal',args:[form({concept:'Sueldo liquidado',period:'2026-12',paidOn:'2026-12-18',amount:'1000',reference:'R-1'}),id]}));
 // Liquidación con conceptos: 1000+200+100-300 adelantos = 1000 neto; 600 banco, 100 efectivo Obal, 300 efectivo Demo.
 const liq=o=>form({concept:'Sueldo liquidado',period:'2026-12',paidOn:'2026-12-18',reference:'L-1',c_base:'1000',c_presentismo:'200',c_voucher:'100',c_adelantos:'300',bankAccount:'OBAL|Bancor',r_banco:'600',r_efectivo:'100',r_otra:'300',...o});
 await assert.rejects(execute(s,dir,{action:'saveStaffPayment',company:'Obal',args:[liq({r_otra:'200'}),id]})); // no suma el neto
 const n0=s.treasuryEntries.length;
 s=(await execute(s,dir,{action:'saveStaffPayment',company:'Obal',args:[liq({}),id]})).payload;
 const lp=s.staffPayments.at(-1);assert.equal(lp.amount,1000);assert.equal(lp.liquidation.net,1000);assert.equal(s.treasuryEntries.length-n0,3);
 assert.deepEqual(s.treasuryEntries.slice(n0).map(x=>[x.company,x.account,x.real]),[['Obal','Bancor',600],['Obal','Efectivo',100],['Villa Allende','Efectivo',300]]); // referencia repetida: sin cambios
 // el adjunto se separa del estado y queda un enlace
 const saved=[];const client={query:async(q,p)=>{saved.push(p);return {rows:[{id:'11111111-1111-4111-8111-111111111111'}]}}};
 await detachEvidence(client,s);assert.match(s.staffFiles[0].photo,/^\/api\/attachments\//);assert.equal(saved.length,1);
 // sólo Dirección ve fichas, pagos y archivos
 for(const role of ['Administración','Coordinación','Compras y stock','Caja','Depósito']){const p=projectState({revision:1,payload:structuredClone(s)},{id:'x',role,companies:['Obal']}).payload;assert.deepEqual([p.staff,p.staffPayments,p.staffFiles??[]],[[],[],[]],role)}
 const d=projectState({revision:1,payload:structuredClone(s)},dir).payload;assert.equal(d.staffFiles.length,1);
 await assert.rejects(execute(s,{...dir,role:'Administración'},{action:'saveStaff',company:'Obal',args:[form({name:'X',position:'x',start:'2026-01-01'}),'']}));
});
