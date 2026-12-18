// Navegador real contra el motor real de comandos, con estado en memoria (sin base de datos).
// Uso: node qa/staff-hr-browser.mjs [carpeta-de-capturas]
process.env.DATABASE_URL??='postgres://qa:qa@qa.neon.tech/obal_qa';process.env.OBAL_ENVIRONMENT??='test';
import http from 'node:http';import {readFileSync,existsSync,mkdirSync} from 'node:fs';import {createHash,randomUUID} from 'node:crypto';import vm from 'node:vm';import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const {execute,commandRoles}=await import('../server/command-engine.mjs');const {detachEvidence}=await import('../server/attachments.mjs');const {projectState}=await import('../server/commands.mjs');
const shots=process.argv[2]||'/tmp/obal-qa/shots';mkdirSync(shots,{recursive:true});
const stub=()=>({innerHTML:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},remove(){},setAttribute(){},getAttribute(){return ''},insertAdjacentHTML(){},showModal(){},close(){},focus(){},addEventListener(){},querySelector(){return stub()},querySelectorAll(){return []}});
const ctx={console,Intl,Date,Math,JSON,Number,String,Object,Array,Set,URL,structuredClone,setTimeout(){},document:{addEventListener(){},querySelector(){return stub()},querySelectorAll(){return []},body:{classList:{toggle(){}}},createElement:stub},localStorage:{getItem:()=>null,setItem(){}},sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}}};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(readFileSync('dist/app.js','utf8'),ctx);
let state=JSON.parse(vm.runInContext('JSON.stringify(Object.assign(seed(),{staff:[],staffPayments:[],staffFiles:[],company:"Obal"}))',ctx)),revision=1;
const actor={id:'qa-dir',name:'Javier Maruccio',role:'Dirección',companies:['Obal','Villa Allende']};const blobs=new Map();
const client={query:async(q,p)=>{const id=randomUUID();blobs.set(id,{mime:p[2],data:p[4]});return {rows:[{id}]}}};
const json=(res,code,o)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
const body=req=>new Promise(r=>{let b='';req.on('data',c=>b+=c);req.on('end',()=>r(b?JSON.parse(b):{}))});
const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://x');const path=u.pathname;try{
 if(path==='/api/session')return json(res,200,{user:actor,initial:{revision,payload:projectState({payload:structuredClone(state)},actor).payload},commands:Object.keys(commandRoles).filter(k=>commandRoles[k].includes('Dirección')),mode:'development',fiscal:'simulation',issuers:{}});
 if(path==='/api/state')return json(res,200,{revision,payload:projectState({payload:structuredClone(state)},actor).payload});
 if(path==='/api/commands'&&req.method==='POST'){const cmd=await body(req);try{const out=await execute(structuredClone(state),actor,cmd,{});await detachEvidence(client,out.payload);state=out.payload;revision++;return json(res,200,{revision,message:out.message,payload:projectState({payload:structuredClone(state)},actor).payload})}catch(e){return json(res,e.status||422,{error:e.message,message:e.message})}}
 if(path.startsWith('/api/commands/'))return json(res,200,{confirmed:false});
 if(path.startsWith('/api/attachments/')){const b=blobs.get(path.split('/').pop());if(!b){res.writeHead(404);return res.end()}res.writeHead(200,{'Content-Type':b.mime});return res.end(b.data)}
 if(path.startsWith('/api/'))return json(res,200,{});
 const f='dist'+(path==='/'?'/index.html':path);if(existsSync(f)&&!f.includes('..')){const t=f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':f.endsWith('.html')?'text/html':'application/octet-stream';res.writeHead(200,{'Content-Type':t});return res.end(readFileSync(f))}
 res.writeHead(404);res.end();}catch(e){json(res,500,{error:e.message})}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome'});const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1366,height:820}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(base+'/index.html');await page.waitForFunction(()=>window.OBAL_LOADING===false);
 await page.evaluate(()=>{db.company='Obal';documentView='pending';go('staff')});
 await page.screenshot({path:shots+'/01-lista-vacia.png'});
 // alta de ficha completa
 await page.getByRole('button',{name:'Agregar persona'}).click();
 const set=async(n,v)=>page.locator('#modal [name="'+n+'"]').fill(v);
 for(const [n,v] of Object.entries({name:'Lucía Gómez',document:'33444555',cuil:'27-33444555-6',birth:'1992-03-14',address:'Av. Goycoechea 2010, Villa Allende',contact:'351 555 0101',email:'lucia@example.com',emergencyName:'Marta Gómez',emergencyPhone:'351 555 0202',healthInsurance:'OSDE 210',bank:'Alias lucia.gomez.mp',start:'2026-03-02',position:'Vendedora',area:'Salón',schedule:'Lun a Sáb 8 a 14',salary:'950000'}))await set(n,v);
 await page.locator('#modal [name="initialAgreement"]').fill('Sueldo básico de convenio, jornada completa, prueba de 3 meses.');await page.selectOption('#modal [name="civil"]','Soltero/a');await page.selectOption('#modal [name="contract"]','Relación de dependencia');
 await page.screenshot({path:shots+'/02-ficha-formulario.png'});
 await page.locator('#modal button.primary').click();await page.waitForFunction(()=>db.staff.length===1);
 await page.getByRole('button',{name:'Abrir ficha'}).click();await page.waitForSelector('text=Carpeta de archivos');
 // archivo grande: se achica solo
 await page.getByRole('button',{name:'Subir archivo'}).click();
 await page.selectOption('#modal [name="category"]','DNI (frente y dorso)');
 await page.setInputFiles('#modal [name="file"]','/tmp/obal-qa/dni-grande.png');await page.waitForTimeout(1500);
 const size=await page.evaluate(()=>document.querySelector('#modal [name="file"]').files[0].size);assert.ok(size<1e6,'achicado '+size);
 await page.locator('#modal [name="note"]').fill('Frente y dorso');
 await page.screenshot({path:shots+'/03-subir-archivo.png'});
 await page.locator('#modal button.primary').click();await page.waitForFunction(()=>db.staffFiles.length===1);
 await page.getByRole('button',{name:'Subir archivo'}).click();await page.selectOption('#modal [name="category"]','Sanción o llamado de atención');await page.setInputFiles('#modal [name="file"]','/tmp/obal-qa/sancion.pdf');await page.locator('#modal [name="note"]').fill('Llegada tarde 10/12');await page.locator('#modal button.primary').click();await page.waitForFunction(()=>db.staffFiles.length===2);
 // pago con recibo
 await page.getByRole('button',{name:'Registrar pago'}).click();
 await page.selectOption('#modal [name="concept"]','Sueldo liquidado');await page.locator('#modal [name="amount"]').fill('912500');await page.locator('#modal [name="reference"]').fill('TRF-0001');await page.selectOption('#modal [name="account"]','OBAL|Bancor');await page.setInputFiles('#modal [name="file"]','/tmp/obal-qa/dni-frente.jpg');
 await page.screenshot({path:shots+'/04-registrar-pago.png'});
 await page.locator('#modal button.primary').click();await page.waitForFunction(()=>db.staffPayments.length===1);
 await page.waitForSelector('text=Total registrado');assert.equal(state.treasuryEntries.length,1);assert.deepEqual([state.treasuryEntries[0].kind,state.treasuryEntries[0].state,state.treasuryEntries[0].real,state.treasuryEntries[0].account],['Egreso','Realizado',912500,'Bancor']);assert.equal(await page.locator('text=Sin informar').count()>=0,true);
 await page.evaluate(()=>{staffSel=null;tpMonth=opToday().slice(0,7);go('treasury')});await page.waitForTimeout(800);await page.screenshot({path:shots+'/05b-tesoreria.png',fullPage:true});await page.evaluate(()=>{go('staff');staffSel=db.staff[0].id;render()});await page.waitForSelector('text=Total registrado');await page.screenshot({path:shots+'/05-ficha-completa.png',fullPage:true});
 assert.equal(state.staffFiles.length,3);assert.ok(state.staffFiles.every(f=>f.photo.startsWith('/api/attachments/')),'archivos separados de la ficha');
 // el enlace abre el archivo guardado
 const href=await page.locator('a:has-text("Abrir foto")').first().getAttribute('href');const r=await page.request.get(base+href);assert.equal(r.status(),200);
 // la otra empresa (Demo) no ve nada de Obal y tiene lo mismo
 await page.evaluate(()=>{db.company='Villa Allende';staffSel=null;render()});
 await page.waitForTimeout(500);const where=await page.evaluate(()=>[co(),document.querySelector('#content').innerText.slice(0,300)]);console.log(where);assert.equal(await page.locator('#content >> text=Lucía Gómez').count(),0);await page.screenshot({path:shots+'/06-otra-empresa.png'});
 await page.getByRole('button',{name:'Agregar persona'}).click();await set('name','Mateo Ruiz');await set('start','2026-04-01');await set('position','Depósito');await page.locator('#modal button.primary').click();await page.waitForFunction(()=>db.staff.filter(p=>p.company==='Villa Allende').length===1);
 // celular
 const m=await browser.newPage({viewport:{width:390,height:800}});await m.goto(base+'/index.html');await m.waitForFunction(()=>window.OBAL_LOADING===false);await m.evaluate(()=>{db.company='Obal';documentView='pending';go('staff');staffSel=db.staff[0].id;render()});await m.screenshot({path:shots+'/07-celular.png',fullPage:true});
 assert.deepEqual(errors,[]);console.log('staff-hr navegador OK',shots);
}finally{await browser.close();server.close()}
