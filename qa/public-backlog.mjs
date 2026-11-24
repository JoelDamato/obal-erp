import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

// Read-only checks against the published OBAL build. Only login/logout mutate sessions.
const origin='https://obal.scalo.tech';
let cookie='';
async function request(path,body){
 const response=await fetch(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','X-OBAL-Request':'1',...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
 const cookies=response.headers.getSetCookie();if(cookies.length)cookie=cookies.map(v=>v.split(';')[0]).join('; ');
 return {status:response.status,text:await response.text()};
}
try{
 assert.equal((await request('/api/state')).status,401);
 const access=await readFile('private/ACCESO-SCALO.txt','utf8');
 assert.equal((await request('/api/auth/sign-in/email',{email:'scalo@obal.local',password:access.match(/Contraseña: (.+)/)[1]})).status,200);
 const state=JSON.parse((await request('/api/state')).text);
 assert.equal(state.payload.products.length,8);assert.equal(state.payload.sales.length,4);
 assert.ok(state.payload.products.every(p=>p.exampleAttributes));
 const snapshot=JSON.parse((await request('/api/prices/snapshot?company=Obal')).text);
 assert.equal(snapshot.products.length,8);assert.ok(snapshot.products.every(p=>p.cost===undefined&&p.stock===undefined));
 for(const path of ['/','/backlog-rules.js','/backlog-ui.js','/offline-prices.js','/backlog-24nov.html','/pruebas-local.html','/prompt-carga-ia.txt']){
  const result=await request(path);assert.equal(result.status,200,path);if(path==='/')assert.ok(result.text.includes('20261124-01'));
 }
 const status=await request('/api/operations/status');assert.equal(status.status,200);
 const health=JSON.parse(status.text);console.log('Published operations status:',JSON.stringify(health));
 console.log('PASS: public build, protected state, Scalo login, preserved 8 products / 4 sales, price-only export and published guides.');
}finally{if(cookie)assert.equal((await request('/api/auth/sign-out',{})).status,200);}
