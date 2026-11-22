import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {pool} from '../server/db.mjs';import {auth} from '../server/auth.mjs';
if(process.env.OBAL_ENVIRONMENT!=='test'||new URL(process.env.DATABASE_URL).pathname!=='/obal_qa')throw Error('Solo QA');
const base='http://localhost:8787',password='QA-'+randomUUID(),email='http-'+randomUUID()+'@example.test';let id;
try{
 for(const path of ['/%E0%A4%A','/%00'])assert.equal((await fetch(base+path)).status,400,path);
 const font=await fetch(base+'/fonts/Inter.ttf');assert.equal(font.status,200);assert.equal(font.headers.get('content-type'),'font/ttf');
 assert.equal((await fetch(base+'/login.html')).headers.get('x-frame-options'),'DENY');
 for(const path of ['/api/session','/api/state','/api/access/users'])assert.equal((await fetch(base+path)).status,401,path);
 for(const path of ['/.env','/server/auth.mjs','/private/ACCESO-SCALO.txt'])assert.equal((await fetch(base+path)).status,404,path);
 assert.equal((await fetch(base+'/api/auth/sign-up/email',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);
 const created=await auth.api.signUpEmail({body:{email,password,name:'QA HTTP'}});id=created.user.id;await pool.query("INSERT INTO obal_members(user_id,role,companies) VALUES($1,'Caja',$2)",[id,JSON.stringify(['Obal'])]);
 const login=await fetch(base+'/api/auth/sign-in/email',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email,password,role:'Dirección'})});assert.equal(login.status,200);assert.ok(login.headers.getSetCookie().some(c=>c.includes('HttpOnly')));const cookie=login.headers.getSetCookie().map(s=>s.split(';')[0]).join('; '),headers={'Content-Type':'application/json',Cookie:cookie,Origin:base,'X-OBAL-Request':'1'};
 const get=async path=>fetch(base+path,{headers}),post=async(path,body,h=headers)=>fetch(base+path,{method:'POST',headers:h,body:JSON.stringify(body)});
 assert.equal((await get('/api/cash/suspended?company=Obal')).status,403);const session=await(await get('/api/session')).json();assert.equal(session.user.role,'Caja');const state=await(await get('/api/state')).json();assert.equal(state.payload.products[0].cost,undefined);assert.equal(state.payload.products[0].stock['Villa Allende'],undefined);assert.deepEqual(state.payload.receipts,[]);assert.ok((await(await get('/api/state?since='+state.revision)).json()).unchanged);
 assert.equal((await post('/api/commands',null)).status,400);assert.equal((await post('/api/commands',{action:'checkout',company:'Obal',requestId:'bad',revision:0,args:[]})).status,422);assert.equal((await post('/api/commands',{action:'checkout',company:'Villa Allende'})).status,403);
 assert.equal((await post('/api/commands',{}, {...headers,Origin:'https://attacker.example'})).status,403);const noCsrf={...headers};delete noCsrf['X-OBAL-Request'];assert.equal((await post('/api/commands',{},noCsrf)).status,403);
 for(const path of ['/api/access/invite','/api/access/update','/api/access/recovery','/api/access/revoke','/api/suggestions/review'])assert.equal((await post(path,{})).status,403,path);
 const ia={'Content-Type':'application/json',Authorization:'Bearer '+process.env.OBAL_IA_TOKEN};assert.equal((await post('/api/catalog/suggestions?company=Obal',{rows:[null]},ia)).status,422);assert.equal((await post('/api/commands',{},ia)).status,404);assert.equal((await fetch(base+'/api/cron/maintenance')).status,401);assert.equal((await fetch(base+'/api/cron/maintenance',{headers:{Authorization:'Bearer '+process.env.CRON_SECRET}})).status,200);
 await pool.query('UPDATE obal_members SET active=false WHERE user_id=$1',[id]);assert.equal((await get('/api/state')).status,401);
 console.log('PASS HTTP: login, HttpOnly, roles, data isolation, CSRF, malformed input, IA limits, cron authorization, delta polling and immediate revocation');
}finally{if(id)await pool.query('UPDATE obal_members SET active=false WHERE user_id=$1',[id]);await pool.end()}
