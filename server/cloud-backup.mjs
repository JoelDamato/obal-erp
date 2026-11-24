import {put,get,list,del} from '@vercel/blob';
import {pool} from './db.mjs';
import {collectBackup,encryptBackup,decryptBackup,digest} from './backup.mjs';
export async function cloudBackup({storage={put,get,list,del},force=false,oidcToken}={}){
 if(!process.env.BLOB_STORE_ID||!process.env.OBAL_BACKUP_KEY)throw Error('Backup cloud no configurado');
 const previous=(await pool.query("SELECT at,detail FROM obal_maintenance WHERE id='cloud-backup'")).rows[0];if(!force&&previous?.detail?.status==='ok'&&previous.detail.schemaVersion===2&&Date.now()-Date.parse(previous.at)<20*3600000)return {skipped:true};
 const credentials=typeof oidcToken==='string'&&oidcToken.trim()?{oidcToken,storeId:process.env.BLOB_STORE_ID}:{};
 let client,stage='collect';try{
  client=await pool.connect();const data=await collectBackup(client);client.release();client=null;
  stage='encrypt';const bytes=encryptBackup(data,process.env.OBAL_BACKUP_KEY),path='obal-backups/'+Date.now()+'.json.enc';
  stage='upload';const saved=await storage.put(path,bytes,{...credentials,access:'private',addRandomSuffix:true,contentType:'application/octet-stream'});
  stage='verify-download';const downloaded=await storage.get(saved.url,{...credentials,access:'private',useCache:false});if(downloaded?.statusCode!==200)throw Error('No se pudo verificar el respaldo guardado');stage='verify-integrity';const recovered=Buffer.from(await new Response(downloaded.stream).arrayBuffer());if(digest(recovered)!==digest(bytes))throw Error('Integridad de respaldo incorrecta');stage='verify-restore';const restored=decryptBackup(recovered,process.env.OBAL_BACKUP_KEY);if(restored.tables.obal_state[0].revision!==data.tables.obal_state[0].revision)throw Error('Revisión de respaldo incorrecta');
  stage='record';const detail={status:'ok',schemaVersion:2,pathname:saved.pathname,revision:data.tables.obal_state[0].revision,bytes:bytes.length,sha256:digest(bytes)};await pool.query("INSERT INTO obal_maintenance(id,detail) VALUES('cloud-backup',$1) ON CONFLICT(id) DO UPDATE SET at=now(),detail=excluded.detail",[detail]);
  // Only prune our own prefix after the new encrypted copy has been read back.
  stage='retention';let cursor;do{const page=await storage.list({...credentials,prefix:'obal-backups/',limit:100,cursor});const expired=page.blobs.filter(b=>Date.parse(b.uploadedAt)<Date.now()-35*86400000&&b.pathname!==saved.pathname);if(expired.length)await storage.del(expired.map(b=>b.url),credentials);cursor=page.hasMore?page.cursor:undefined;}while(cursor);
  return {saved:true,verified:true,revision:detail.revision,bytes:detail.bytes};
 }catch(e){const code=/^[A-Za-z0-9_]{1,80}$/.test(e.code||e.name||'')?(e.code||e.name):'BACKUP_FAILED';const reason=String(e.message||'').replace(/https?:\/\/\S+|[A-Za-z0-9_./+=:-]{24,}/g,'[redactado]').slice(0,400);console.error('OBAL_BACKUP_FAILED',JSON.stringify({stage,code,reason}));await pool.query("INSERT INTO obal_maintenance(id,detail) VALUES('cloud-backup-error',$1) ON CONFLICT(id) DO UPDATE SET at=now(),detail=excluded.detail",[{status:'failed',stage,code,reason}]).catch(()=>{});throw e}finally{client?.release()}
}
