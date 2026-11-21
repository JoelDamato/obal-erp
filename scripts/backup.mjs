import {pool,root} from '../server/db.mjs';
import {collectBackup,encryptBackup,digest} from '../server/backup.mjs';
import {mkdir,writeFile,rename,readFile,stat,chmod} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
try{
 const keyFile=resolve(root,'private/backup-key.txt');await mkdir(root+'/private',{recursive:true,mode:0o700});let key=process.env.OBAL_BACKUP_KEY;
 if(!key){try{key=(await readFile(keyFile,'utf8')).trim()}catch(e){if(e.code!=='ENOENT')throw e;key=randomBytes(32).toString('hex');await writeFile(keyFile,key+'\n',{mode:0o600,flag:'wx'})}}
 const client=await pool.connect();let data;try{data=await collectBackup(client)}finally{client.release()}
 const dir=process.env.OBAL_BACKUP_DIR||resolve(root,'../backups-encrypted');await mkdir(dir,{recursive:true,mode:0o700});const name=resolve(dir,'obal-'+new URL(process.env.DATABASE_URL).pathname.slice(1)+'-'+Date.now()+'.json.enc'),bytes=encryptBackup(data,key);await writeFile(name+'.tmp',bytes,{mode:0o600});await rename(name+'.tmp',name);await writeFile(name+'.sha256',digest(bytes)+'\n',{mode:0o600});console.log('Respaldo cifrado guardado:',name,'· revisión',data.tables.obal_state[0].revision);
}finally{await pool.end()}
