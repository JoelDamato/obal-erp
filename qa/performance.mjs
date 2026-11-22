import {performance} from 'node:perf_hooks';
import {randomUUID} from 'node:crypto';
import {auth} from '../server/auth.mjs';
import {pool} from '../server/db.mjs';
if(process.env.OBAL_ENVIRONMENT!=='test'||new URL(process.env.DATABASE_URL).pathname!=='/obal_qa')throw Error('Solo QA');
const base='http://localhost:8787',password='QA-'+randomUUID(),email='perf-'+randomUUID()+'@example.test';let id;
try{
 const created=await auth.api.signUpEmail({body:{email,password,name:'QA performance'}});id=created.user.id;
 await pool.query("INSERT INTO obal_members(user_id,role,companies) VALUES($1,'Dirección',$2)",[id,JSON.stringify(['Obal','Villa Allende'])]);
 const login=await fetch(base+'/api/auth/sign-in/email',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email,password})});if(!login.ok)throw Error('Login '+login.status);
 const cookie=login.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
 const state=await(await fetch(base+'/api/state',{headers:{Cookie:cookie}})).json();
 for(const path of ['/api/session','/api/state?since='+state.revision,'/api/state','/pos-tools.js']){
  const timings=[];let bytes=0;
  for(let i=0;i<15;i++){const start=performance.now();const r=await fetch(base+path,{headers:{Cookie:cookie}});bytes=(await r.arrayBuffer()).byteLength;if(!r.ok)throw Error(path+' '+r.status);timings.push(performance.now()-start)}
  timings.sort((a,b)=>a-b);console.log(JSON.stringify({path,samples:15,p50ms:Math.round(timings[7]),p95ms:Math.round(timings[14]),bytes}));
 }
}finally{if(id)await pool.query('UPDATE obal_members SET active=false WHERE user_id=$1',[id]);await pool.end()}
