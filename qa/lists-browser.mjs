import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {auth} from '../server/auth.mjs';import {pool} from '../server/db.mjs';
if(new URL(process.env.DATABASE_URL).pathname!=='/obal_qa')throw Error('Solo QA');const password='QA-'+randomUUID(),email='pos-'+randomUUID()+'@example.test';let browser,id;
try{const u=await auth.api.signUpEmail({body:{email,password,name:'QA POS'}});id=u.user.id;await pool.query("INSERT INTO obal_members(user_id,role,companies) VALUES($1,'Dirección',$2)",[id,JSON.stringify(['Obal','Villa Allende'])]);browser=await chromium.launch();const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://localhost:8787/login.html');await page.locator('#email').fill(email);await page.locator('#password').fill(password);await page.locator('#submit').click();await page.waitForFunction(()=>window.databaseReady?.());await page.evaluate(()=>{changeDocumentView('invoiced');go('sales')});const p=page;p.setDefaultTimeout(6500);assert.equal(await p.evaluate(()=>typeof poSection),'function');
const {execute}=await import('../server/command-engine.mjs');
let state=await p.evaluate(()=>db);
Object.assign(state.products[0],{cost:100,netCostConfirmedValue:100,vatRate:21});
state.priceLists=[];
await p.route('**/api/fiscal/**',r=>r.abort());
await p.route('**/api/commands',async r=>{
 const cmd=r.request().postDataJSON();
 assert.equal(cmd.action,'managePriceList');
 const out=await execute(state,{role:'Dirección',companies:['Obal','Villa Allende'],name:'QA'},cmd);
 state=out.payload;
 await r.fulfill({json:{payload:state,revision:cmd.revision+1}});
});
await p.evaluate(()=>{db.company='Obal';go('prices')});
const nav=(await p.locator('.nav button').allTextContents()).map(x=>x.trim());console.log(nav.slice(0,7));
assert.equal(nav[nav.indexOf('Stock')+1],'Listas de precios');
async function click(text){await p.getByRole('button',{name:text,exact:true}).first().click()}
await click('+ Nueva lista');
await p.locator('#modal [name=name]').fill('Volumen');
await p.locator('#modal [name=markup]').fill('30');
await p.locator('#modal [name=automatic]').check();
await p.locator('#modal [name=minimum]').fill('10');
await click('Guardar lista');
await p.getByText('Volumen',{exact:true}).waitFor();
assert.deepEqual(await p.evaluate(()=>[9,10,11].map(q=>automaticPrice(db.products[0],q).label||'-')),['-','Volumen','Volumen']);
assert.equal(await p.evaluate(()=>automaticPrice(db.products[0],10).unit),157.3);
assert.equal(await p.evaluate(()=>{const old=co();db.company='Villa Allende';const q=automaticPrice(db.products[0],10);db.company=old;return q.label}),undefined);
await click('Editar');
await p.locator('#modal [name=automatic]').uncheck();
await click('Guardar lista');
await click('Crear enlace público');
await click('Confirmar');
await p.getByText('Enlace público activo',{exact:true}).waitFor();
assert.ok(state.priceLists[0].token);
const {publicList}=await import('../server/public-list.mjs');
const token=state.priceLists[0].token;
async function publicView(){
 const result={setHeader(){},writeHead(status){this.status=status},end(body){this.body=body}};
 const isolated={query:(sql,params)=>pool.query("WITH obal_state AS (SELECT 'main' AS id,$2::jsonb AS payload) "+sql,[...params,JSON.stringify({products:[state.products[0]],priceLists:state.priceLists})])};
 await publicList(isolated,result,token);
 return result;
}
const shared=await publicView();
assert.equal(shared.status,200);
assert.match(shared.body,/157,30/);
assert.doesNotMatch(shared.body,/netCost|markup|token|Costo/);
await click('Desactivar enlace');
await click('Confirmar');
await p.getByText('Privada',{exact:true}).waitFor();
assert.ok(!state.priceLists[0].token);assert.equal((await publicView()).status,404);
assert.deepEqual(errors,[]);
console.log('OK panel, orden, POS y enlaces en copia aislada');
}finally{await browser?.close();if(id)await pool.query('UPDATE obal_members SET active=false WHERE user_id=$1',[id]);await pool.end()}
