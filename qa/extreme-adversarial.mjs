import assert from 'node:assert/strict';
import {readState,validateState} from '../server/store.mjs';
import {execute} from '../server/command-engine.mjs';
import {pool} from '../server/db.mjs';
if(process.env.OBAL_ENVIRONMENT!=='test'||new URL(process.env.DATABASE_URL).pathname!=='/obal_qa')throw Error('Solo QA');
try{
 const {payload}=await readState(),actor={id:'qa-extreme-vm',name:'QA Extreme',role:'Dirección',companies:['Obal']};
 const p=payload.products[0];
 for(const percent of [-200,1e308]){
  const cmd={company:'Obal',action:'applyMass',args:[],context:{massDraft:{ids:[p.id],percent,company:'Obal',user:actor.name,before:JSON.stringify([p.prices])}}};
  await assert.rejects(async()=>{const result=await execute(payload,actor,cmd);validateState(result.payload)},'Invalid mass percent must fail: '+percent);
  console.log('PASS invalid mass percent rejected',percent);
 }
}finally{await pool.end()}
// Exercise the exact browser recovery function with a transient proxy response.
const {readFileSync}=await import('node:fs');const vm=await import('node:vm');
const source=readFileSync(new URL('../dist/backend.js',import.meta.url),'utf8');
const send=source.slice(source.indexOf(' async function sendLocked('),source.indexOf('\n const mutations='));
for(const status of [400,401,403,404,408,409,422,429]){
 const removed=[],stored=new Map();const command={requestId:'persisted-sale',action:'checkout'};
 const ctx={fetch:async()=>{throw Error('Telemetry unavailable')},pending:command,busy:false,recoveryBlocked:false,boot:{user:{id:'qa'}},pendingKey:'key',draftKey:'draft',document:{querySelectorAll:()=>[]},notice(){},request:async path=>{if(path.startsWith('/api/commands/'))throw Object.assign(Error('Temporary proxy failure'),{status});return {}},accept(){},outbox:{remove:id=>removed.push(id),list:()=>[]},localStorage:{setItem:(k,v)=>stored.set(k,v)},sessionStorage:{removeItem(){}},toast(){},repriceCart(){},render(){},JSON,console};vm.createContext(ctx);vm.runInContext(send,ctx);await vm.runInContext('sendLocked()',ctx);assert.equal(ctx.pending,command);assert.equal(removed.length,0);console.log('PASS recovery GET',status,'retains original command');
}

for(const status of [408,429,503,422]){
 const removed=[],command={requestId:'persisted-sale',action:'checkout'};
 const ctx={fetch:async()=>{throw Error('Telemetry unavailable')},pending:command,busy:false,recoveryBlocked:false,boot:{user:{id:'qa'}},pendingKey:'key',draftKey:'draft',document:{querySelectorAll:()=>[]},notice(){},request:async(path,method)=>{if(path.startsWith('/api/commands/'))return {confirmed:false};if(method==='POST')throw Object.assign(Error('Write response'),{status});return {}},accept(){},outbox:{remove:id=>removed.push(id),list:()=>[]},localStorage:{setItem(){}},sessionStorage:{removeItem(){}},toast(){},repriceCart(){},render(){},JSON,console};vm.createContext(ctx);vm.runInContext(send,ctx);await vm.runInContext('sendLocked()',ctx);if(status===422){assert.equal(ctx.pending,null);assert.equal(removed.length,1)}else{assert.equal(ctx.pending,command);assert.equal(removed.length,0)}console.log('PASS write status',status,status===422?'records definitive rejection':'retains pending command');
}
