import {chromium} from '@playwright/test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {auth} from '../server/auth.mjs';import {pool} from '../server/db.mjs';
if(new URL(process.env.DATABASE_URL).pathname!=='/obal_qa')throw Error('Solo QA');const password='QA-'+randomUUID(),email='pos-'+randomUUID()+'@example.test';let browser,id;
const company=process.argv.includes('--villa')?'Villa Allende':'Obal';
const point=company==='Obal'?'00006':'00003';
try{const u=await auth.api.signUpEmail({body:{email,password,name:'QA POS'}});id=u.user.id;await pool.query("INSERT INTO obal_members(user_id,role,companies) VALUES($1,'Dirección',$2)",[id,JSON.stringify(['Obal','Villa Allende'])]);browser=await chromium.launch();const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://localhost:8787/login.html');await page.locator('#email').fill(email);await page.locator('#password').fill(password);await page.locator('#submit').click();await page.waitForFunction(()=>window.databaseReady?.());await page.locator('select[aria-label=Empresa]').selectOption(company);
await page.evaluate(()=>{changeDocumentView('pending');go('treasury')});
 await page.getByText('Medios de cobro',{exact:true}).click();
 await page.getByText('Agregar cuenta',{exact:true}).click();
 const account='Francés QA '+randomUUID().slice(0,8);
 await page.locator('#modal [name=name]').fill(account);
 await page.locator('#modal [name=method0]').check();
 await page.locator('#modal button.primary').click();
 await page.waitForFunction(name=>databaseReady()&&db.bankAccounts.some(b=>b.name===name),account);
 await page.evaluate(()=>go('sales'));
 await page.locator('input[name=barcode]').pressSequentially('0000000012345',{delay:4});await page.locator('input[name=barcode]').press('Enter');await page.locator('input[name=barcode]').pressSequentially('0000000012345',{delay:4});await page.locator('input[name=barcode]').press('Enter');assert.deepEqual(await page.evaluate(()=>cart.map(l=>({id:l.id,units:l.units}))),[{id:2,units:2}]);assert.equal(await page.evaluate(()=>document.activeElement.name),'barcode');await page.locator('input[name=barcode]').fill('UNKNOWN-CODE');await page.locator('input[name=barcode]').press('Enter');assert.equal(await page.evaluate(()=>cart[0].units),2);
 await page.evaluate(()=>cashForm());await page.locator('#modal select[name=terminal]').selectOption('__personal__');await page.getByRole('button',{name:'Abrir mi sesión',exact:true}).click();await page.waitForFunction(()=>databaseReady()&&myCashSession()?.state==='open');assert.equal(await page.locator('form[onsubmit="checkout(event)"] [name=terminal] option').count(),1);
page.setDefaultTimeout(15000);
page.on('pageerror',e=>console.log(e.message));
page.on('response',async r=>{if(r.url().includes('/api/fiscal/')||r.status()>=400)console.log(r.url(),r.status(),r.status()>=400?(await r.json()).message:'')});
const panel=await page.evaluate(()=>Boolean(OBAL_BOOT.pv6Panel));
if(process.env.VERCEL_ENV==='production')assert.ok(panel);
const byText=text=>page.getByText(text,{exact:true});
const detail=page.locator('#simulation-detail');
const print=async (button,kind)=>{
 const event=page.waitForEvent('popup');
 await button.click();
 const popup=await event;
 const text=await popup.locator('body').innerText();
 assert.ok(text.includes('SIN VALIDEZ FISCAL')&&text.includes(kind+' · PV '+point),text.slice(0,120));
 await popup.close();
};
for(const [condition,letter,partial] of [['Consumidor final','B',true],['Monotributo','A',true],['Responsable inscripto','A',false],['Exento','B',false]]){
 console.log('Probando',condition);
 if(condition!=='Consumidor final'){
  await page.evaluate(()=>{closeModal();go('sales')});
  await page.locator('input[name=barcode]').fill('0000000012345');
  await page.locator('input[name=barcode]').press('Enter');
  const choice=page.locator('[name=condition]');
  if(condition==='Monotributo')await choice.selectOption({label:condition});
  await page.locator('[name=cuit]').fill('30715204173');
  if(condition!=='Monotributo')await choice.selectOption({label:condition});
  assert.equal(await choice.inputValue(),condition);
 }else await page.locator('[name=voucher]').selectOption({label:'Factura B demo'});
 assert.equal(await page.locator('[name=voucher]').inputValue(),'Factura '+letter+' demo');
 const client=page.locator('#pos-client');
 assert.equal(await client.inputValue(),'');
 if(condition==='Consumidor final'){
  await client.fill('Prueba ticket QA');
  const method=page.locator('[name=collectionChoice]');
  await method.selectOption({label:account+' · QR'});
  assert.equal(await method.locator('option').filter({hasText:account}).count(),1);
  for(const digit of [1,2,3])await client.press('Alt+Digit'+digit);
  assert.equal(await client.inputValue(),'Prueba ticket QA');
  assert.equal(await page.evaluate(()=>documentView),'all');
  assert.equal(await client.isVisible(),false);
  await page.keyboard.press('Alt+Digit2');
  assert.equal(await client.inputValue(),'Prueba ticket QA');
 }
 await byText('Confirmar venta simulada').click();
 if(condition==='Consumidor final')await page.waitForFunction(name=>db.sales[0].bankName===name&&db.sales[0].payment==='QR',account);
 const printTicket=page.locator('#modal').getByRole('button',{name:'Imprimir ticket',exact:true});
 const [ticket]=await Promise.all([page.waitForEvent('popup'),printTicket.click()]);
 const receipt=await ticket.locator('body').innerText();
 assert.ok(receipt.includes('NO VÁLIDA COMO FACTURA'));
 if(condition==='Consumidor final')assert.ok(receipt.includes('Prueba ticket QA'));
 await ticket.evaluate(()=>window.print=()=>window.printed=true);
 await ticket.getByRole('button',{name:'Imprimir ticket'}).click();
 assert.ok(await ticket.evaluate(()=>window.printed));
 await ticket.close();
 assert.equal(await client.inputValue(),'');
 await page.locator('#modal').getByText('Comprobante',{exact:true}).click();
 await byText('Emitir / reintentar simulación').waitFor();
 assert.equal(await page.locator('#pv-send').count(),0);
 if(panel)assert.equal(await byText('Ticket no fiscal').count()>=1,true);
 await byText('Emitir / reintentar simulación').click();
 await byText('Nota de crédito total o parcial').waitFor();
 const snapshot=await page.evaluate(()=>({saleId:currentSimulation.sale.id,r:currentSimulation.receipt}));
 assert.equal(snapshot.r.condition,condition);assert.equal(snapshot.r.pointOfSale,point);assert.equal(snapshot.r.validFiscal,false);
 assert.equal(snapshot.r.letter,letter);
 await print(byText('Reimprimir copia'),'Factura '+letter);
 for(let i=0;i<(partial?2:1);i++){
  await byText('Nota de crédito total o parcial').click();
  if(partial&&!i)await detail.locator('[name=amount]').fill('1.25');
  await detail.locator('[name=reason]').fill('Prueba QA '+i);
  await byText('Simular nota de crédito').click();
  await detail.getByText(/Imprimir NC-SIM/).nth(i).waitFor();
  await print(detail.getByText(/Imprimir NC-SIM/).nth(i),'Nota de crédito '+letter);
 }
 const job=await page.evaluate(async ({company,saleId})=>(await obalApi('/api/fiscal/document','POST',{company,saleId})).job,{company,saleId:snapshot.saleId});
 assert.equal(job.response.notes.length,partial?2:1);
 assert.equal(job.response.notes.reduce((sum,n)=>sum+n.cents,0),Math.round(snapshot.r.amount*100));
 assert.ok(job.response.notes.every(n=>n.original===snapshot.r.reference&&n.validFiscal===false&&n.pointOfSale===point));
 assert.equal(await byText('Nota de crédito total o parcial').count(),0);
 console.log('PASS',condition,letter,'NC',job.response.notes.length,'impresión y saldo 0');
}
assert.deepEqual(errors,[]);
}finally{await browser?.close();if(id)await pool.query('UPDATE obal_members SET active=false WHERE user_id=$1',[id]);await pool.end()}
