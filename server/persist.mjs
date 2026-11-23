import {packHistory} from './history-storage.mjs';
import {detachEvidence} from './attachments.mjs';
/* Avoid uploading the entire 5,000-product catalogue for a one-line sale.
   SQL paths are parameters; all writes still commit atomically under the lock. */
export async function persistPayload(c,before,after,revision){
 await detachEvidence(c,after);
 const stored=await packHistory(c,after);
 if(after.__history||stored.__history){await c.query("INSERT INTO obal_snapshots(revision,payload) SELECT revision,payload FROM obal_state WHERE id='main' AND NOT EXISTS (SELECT 1 FROM obal_snapshots WHERE created_at>now()-interval '15 minutes') ON CONFLICT DO NOTHING");await c.query("UPDATE obal_state SET revision=$1,payload=$2,updated_at=now() WHERE id='main'",[revision,stored]);return;}
 const changes=[];for(const key of new Set([...Object.keys(before),...Object.keys(after)])){
  if(JSON.stringify(before[key])===JSON.stringify(after[key]))continue;
  if(key==='products'&&Array.isArray(before[key])&&before[key].length===after[key]?.length&&before[key].every((p,i)=>p.id===after[key][i].id)){for(let i=0;i<after[key].length;i++)if(JSON.stringify(before[key][i])!==JSON.stringify(after[key][i]))changes.push({path:[key,String(i)],value:after[key][i]});}
  else changes.push({path:[key],value:after[key]??null});
 }
 await c.query("INSERT INTO obal_snapshots(revision,payload) SELECT revision,payload FROM obal_state WHERE id='main' AND NOT EXISTS (SELECT 1 FROM obal_snapshots WHERE created_at>now()-interval '15 minutes') ON CONFLICT DO NOTHING");
 if(changes.length>80){await c.query("UPDATE obal_state SET revision=$1,payload=$2,updated_at=now() WHERE id='main'",[revision,after]);return;}
 let expression='payload';const args=[revision];for(const change of changes){args.push(change.path,JSON.stringify(change.value));expression=`jsonb_set(${expression},$${args.length-1}::text[],$${args.length}::jsonb,true)`;}
 await c.query(`UPDATE obal_state SET revision=$1,payload=${expression},updated_at=now() WHERE id='main'`,args);
}
