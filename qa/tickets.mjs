// Offline fixtures only. No API calls or real fiscal identifiers.
import {chromium} from '@playwright/test';
import QRCode from 'qrcode';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch();
try{
 const p=await browser.newPage({viewport:{width:320,height:400}});
 await p.route('**/*',r=>r.abort());
 await p.addScriptTag({content:`const co=()=>'Obal',pby=()=>null,terminalLabel=t=>t,toast=()=>{};`+
  readFileSync('dist/app.js','utf8').match(/const moneyFormatter=.*?const esc=.*?;(?=const |\n)/)[0]});
 await p.addScriptTag({path:'dist/tickets.js'});
 const lines=[{name:'Detergente concentrado 500 ml',qty:1,price:2770,code:'78904554'},{name:'Esponja multiuso',qty:2,price:2250,code:'0012'},{name:'Bolsas de residuos reforzadas 80 × 110 cm',qty:4,price:3080,code:'ART-83446'}];
 const sale={id:'DEMO-01',date:'17/12/2026 09:57',company:'Obal',client:'Consumidor final',user:'Vendedor de prueba',payment:'QR',terminal:'Caja 1',total:19590,lines};
 const info={company:'Obal',name:'OBAL S.R.L.',issuer:'30715204173',label:'00006',address:'Padre Mariani 191, Villa Allende, Córdoba',iibb:'281657640'};
 const qr=await QRCode.toDataURL('MUESTRA SIN VALIDEZ FISCAL');
 const sample={status:'authorized',reference:'DEMO',cae:'DEMO SIN VALIDEZ',expires:'20261227',date:'20261217',number:0,customer:'Consumidor final',condition:'Consumidor final',start:'2016-04-01',qr,total:1959000,lines};
 for(const variant of ['B','A','operativo','NC']){
  const fiscal=variant==='operativo'?null:{...sample,letter:'B',type:6};
  if(variant==='A')Object.assign(fiscal,{letter:'A',type:1,customer:'Cliente de prueba',condition:'Monotributo'});
  if(variant==='NC')Object.assign(fiscal,{type:8,related:'DEMO-01',reason:'Prueba de impresión'});
  const html=await p.evaluate(data=>ticketHTML(data),{info,sale,fiscal});
  const t=await browser.newPage({viewport:{width:310,height:300}});
  await t.emulateMedia({media:'print'});await t.setContent(html);
  const text=await t.locator('body').innerText();
  assert.ok(text.includes('19.590,00')&&!text.includes('78904554')&&text.includes('Vendedor de prueba'));
  assert.deepEqual(await t.locator('tbody th span').allTextContents(),['04554','0012','83446']);
  assert.equal(await t.locator('svg[aria-label="OBAL Embalajes & Descartables"]').count(),1);
  assert.equal(await t.locator('.obal-ink').evaluate(el=>getComputedStyle(el).color),'rgb(0, 0, 0)');
  assert.equal(await t.locator('img').count(),fiscal?1:0);
  assert.equal(text.includes('CAE'),!!fiscal);
  assert.ok(text.includes(({A:'Neto gravado',B:'IVA contenido',NC:'Comprobante asociado',operativo:'NO VÁLIDA COMO FACTURA'})[variant]));
  assert.equal(await t.evaluate(()=>document.body.scrollWidth>document.body.clientWidth),false);
  if(process.env.TICKET_PREVIEW){
   if(fiscal)await t.locator('.notice').first().evaluate(e=>e.innerText='MUESTRA SIN VALIDEZ FISCAL');
   await t.screenshot({path:process.env.TICKET_PREVIEW+'/'+variant+'.png',fullPage:true});
  }
  await t.close();console.log('OK',variant);
 }
}finally{await browser.close()}
