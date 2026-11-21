import {pool,root} from '../server/db.mjs';
import {decryptBackup,restoreBackup,digest} from '../server/backup.mjs';
import {readFile} from 'node:fs/promises';
try{const file=process.argv[2];if(!file)throw Error('Uso: node --env-file=.env.restore scripts/restore.mjs /ruta/respaldo.json.enc');const key=process.env.OBAL_BACKUP_KEY||(await readFile(root+'/private/backup-key.txt','utf8')).trim(),bytes=await readFile(file),checksum=await readFile(file+'.sha256','utf8').then(s=>s.trim()).catch(e=>{if(e.code==='ENOENT')return null;throw e});if(checksum&&digest(bytes)!==checksum)throw Error('Checksum incorrecto: respaldo alterado');const data=decryptBackup(bytes,key),client=await pool.connect();try{console.log(await restoreBackup(client,data))}finally{client.release()}}finally{await pool.end()}
