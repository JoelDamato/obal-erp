import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {auth} from '../server/auth.mjs';import {pool} from '../server/db.mjs';
if(new URL(process.env.DATABASE_URL).pathname!=='/obal_qa')throw Error('Solo QA');const password='QA-'+randomUUID(),email='pos-'+randomUUID()+'@example.test';let browser,id;
try{const u=await auth.api.signUpEmail({body:{email,password,name:'QA POS'}});id=u.user.id;await pool.query("INSERT INTO obal_members(user_id,role,companies) VALUES($1,'Dirección',$2)",[id,JSON.stringify(['Obal','Villa Allende'])]);browser=await chromium.launch();const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://localhost:8787/login.html');await page.locator('#email').fill(email);await page.locator('#password').fill(password);await page.locator('#submit').click();await page.waitForFunction(()=>window.databaseReady?.());await page.evaluate(()=>{changeDocumentView('all');go('sales')});const p=page;p.setDefaultTimeout(6500);assert.equal(await p.evaluate(()=>typeof poSection),'function');

p.on('pageerror',e=>console.log(e.message));
const input=p.locator('[name=barcode]'),qty=p.locator('[name=qty]');
{
 const field=p.locator('[name=barcode]');
 await field.fill('vaso');
 for(const [digit,view] of [[1,'invoiced'],[2,'pending'],[3,'all']]){
  await field.press('Alt+Digit'+digit);
  assert.equal(await p.evaluate(()=>documentView),view);
  assert.equal(await field.inputValue(),'vaso');
  assert.equal(await p.evaluate(()=>document.activeElement.name),'barcode');
 }
 await field.fill('');
 assert.equal(await p.evaluate(()=>guard('pos')),true);
 await p.evaluate(()=>cashForm());
 await p.locator('#modal[open]').waitFor({timeout:5000});
 await p.evaluate(()=>closeModal());
}
await p.locator('.nav-toggle').click();
assert.equal(await p.locator('.sidebar').isVisible(),false);
await p.locator('.nav-toggle').click();
assert.equal(await p.locator('.sidebar').isVisible(),true);
await p.locator('select[aria-label=Empresa]').selectOption('Villa Allende');
assert.match(await p.locator('.heading').innerText(),/30-71758801-7/);
await p.evaluate(()=>go('fiscal'));
await p.locator('#pv-panel h3').first().waitFor();
assert.match(await p.locator('#pv-panel').innerText(),/Emisión real bloqueada/);
assert.equal(await p.locator('#pv-config').count(),0);
await p.evaluate(()=>go('sales'));
assert.equal(await p.locator('select[name=product]').count(),0);
await input.fill('azul vsaO');
assert.match(await p.locator('#pos-results [role=option]').first().innerText(),/Vaso/i);
await input.fill('Váso');
const options=p.locator('#pos-results [role=option]');
await options.first().waitFor();
await input.press('ArrowDown');
const selected=await p.locator('#pos-results [aria-selected=true] b').innerText();
await input.press('Enter');
assert.equal(await p.evaluate(()=>document.activeElement.name),'qty');
assert.equal(await p.evaluate(()=>pby(saleProduct).name),selected);
await qty.fill('3');await qty.press('Enter');
assert.equal(await p.evaluate(()=>cart[0].units),3);
assert.equal(await p.evaluate(()=>document.activeElement.name),'barcode');
await p.locator('select[aria-label=Empresa]').selectOption('Obal');
assert.equal(await p.evaluate(()=>co()),'Villa Allende');
await input.fill('vaso');await options.first().click();
assert.equal(await p.evaluate(()=>document.activeElement.name),'qty');
await p.evaluate(()=>{cart=[];changeCompany('Obal')});
assert.match(await p.locator('.heading').innerText(),/30-71520417-3/);
await p.evaluate(()=>{changeDocumentView('pending');customerOrderForm()});
await p.locator('#box-barcode').fill('vaso');
await p.locator('#box-barcode').press('Enter');
assert.equal(await p.evaluate(()=>document.activeElement.id),'order-qty');
await p.locator('#order-qty').fill('2');
await p.locator('#order-qty').press('Enter');
assert.equal(await p.evaluate(()=>customerDraft.lines[0].qty),2);
await p.evaluate(()=>closeModal());
await p.setViewportSize({width:390,height:844});
await p.locator('.nav-toggle').click();
await input.fill('vaso');
console.log('mobile',await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]));
await p.screenshot({path:'../../tmp/mobile.png'});
console.log('OK búsqueda, cantidad, carrito, bloqueo de cambio, emisor, menú');
 if(await p.evaluate(()=>typeof poSection==='function')){
  await p.evaluate(()=>{go('treasury');tpSetTab('panel')});
  console.log('Tesorería',await p.locator('#content').innerText().then(t=>[t.includes('Supervielle'),t.includes('Cash flow proyectado')]));
  await p.evaluate(()=>tpSetTab('proveedores'));
  await p.getByRole('heading',{name:'Órdenes de pago',exact:true}).waitFor();
 }
assert.deepEqual(errors,[]);
}finally{await browser?.close();if(id)await pool.query('UPDATE obal_members SET active=false WHERE user_id=$1',[id]);await pool.end()}
