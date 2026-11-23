import {createHash} from 'node:crypto';
// Immutable bounded history blocks avoid rewriting years of sales on every checkout.
// References live in the same state transaction; old blocks remain for snapshots/backups.
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const historyCollections=['sales','movements','audit'];
export async function packHistory(c,payload){
 const out={...payload},prior=payload.__history||{},meta={version:1,maxSale:prior.maxSale||0,chunks:{...prior.chunks}};
 const put=async(collection,rows)=>{const encoded=JSON.stringify(canonical(rows)),key=createHash('sha256').update(collection+'\n'+encoded).digest('hex');if(!(prior.chunks?.[collection]||[]).some(x=>x.key===key))await c.query('INSERT INTO obal_history_chunks(key,collection,rows) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[key,collection,encoded]);return {key,count:rows.length}};
 for(const collection of historyCollections){
  const all=payload[collection]||[],old=prior.chunks?.[collection]||[],archived=old.reduce((n,x)=>n+x.count,0);let hot=all,chunks=[...old];
  if(prior.hydrated&&old.length){if(all.length<archived)throw Error('No se permite eliminar historial archivado');let start=all.length-archived;hot=all.slice(0,start);chunks=[];for(const block of old){chunks.push(await put(collection,all.slice(start,start+block.count)));start+=block.count}}
  if(collection==='sales')meta.maxSale=hot.reduce((n,s)=>/^V-\d{1,12}$/.test(s.id)?Math.max(n,Number(s.id.slice(2))):n,meta.maxSale);
  if(hot.length>1000){const extra=[];for(let i=500;i<hot.length;i+=250)extra.push(await put(collection,hot.slice(i,i+250)));chunks=[...extra,...chunks];hot=hot.slice(0,500)}
  out[collection]=hot;meta.chunks[collection]=chunks;
 }
 if(Object.values(meta.chunks).some(x=>x.length))out.__history=meta;else delete out.__history;
 return out;
}
export async function hydrateHistory(c,state,actor){
 if(!state?.payload?.__history)return state;
 const meta=state.payload.__history,collections=actor?.role==='Caja'?['sales','movements']:historyCollections;
 const keys=collections.flatMap(k=>(meta.chunks[k]||[]).map(b=>b.key));
 if(!keys.length)return state;
 const rows=(await c.query(actor?.role==='Caja'?`SELECT key,collection,COALESCE((SELECT jsonb_agg(v ORDER BY ord) FROM jsonb_array_elements(rows) WITH ORDINALITY a(v,ord) WHERE (collection='sales' AND v->>'userId'=$2) OR (collection='movements' AND v->>'company'=ANY($3::text[]))),'[]'::jsonb) AS rows FROM obal_history_chunks WHERE key=ANY($1::text[])`:'SELECT key,collection,rows FROM obal_history_chunks WHERE key=ANY($1::text[])',actor?.role==='Caja'?[keys,actor.id,actor.companies]:[keys])).rows;
 const map=new Map(rows.map(r=>[r.key,r]));for(const collection of collections){const data=[...(state.payload[collection]||[])];for(const block of meta.chunks[collection]||[]){const row=map.get(block.key);if(!row||row.collection!==collection||(!actor&&row.rows.length!==block.count))throw Error('Historial incompleto: '+collection);data.push(...row.rows)}state.payload[collection]=data}
 state.payload.__history={...meta,hydrated:true};return state;
}
export async function readFullState(c,lock=false){const state=(await c.query("SELECT revision,payload FROM obal_state WHERE id='main'"+(lock?' FOR UPDATE':''))).rows[0];return hydrateHistory(c,state)}
