import pg from 'pg';
import {pool,root} from '../server/db.mjs';
import {writeFile,readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
try {
 const source=(await pool.query("SELECT payload FROM obal_state WHERE id='main'")).rows[0]?.payload;
 for(const [name,file,port] of [['obal_qa','.env.qa',8787],['obal_dev','.env.development',8765],['obal_restore_qa','.env.restore',8788]]){
  if(!(await pool.query('SELECT 1 FROM pg_database WHERE datname=$1',[name])).rowCount)await pool.query('CREATE DATABASE "'+name+'"');
  const url=new URL(process.env.DATABASE_URL);url.pathname='/'+name;
  await writeFile(root+'/'+file,`# OBAL exclusivamente: ${name}. Mismo proyecto Neon, base separada de neondb publicada.\n# Nunca apuntar pruebas a neondb. No compartir este archivo.\nDATABASE_URL=${url}\nOBAL_PROJECT=obal-${name}\nOBAL_ENVIRONMENT=${name==='obal_dev'?'development':'test'}\nOBAL_APP_URL=http://localhost:${port}\nPORT=${port}\nBETTER_AUTH_SECRET=${randomBytes(48).toString('base64url')}\nOBAL_IA_TOKEN=${randomBytes(32).toString('hex')}\nCRON_SECRET=${randomBytes(32).toString('hex')}\nFISCAL_MODE=simulation\nFISCAL_LIVE_ENABLED=false\n`,{mode:0o600,flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e});
  for(const k of ['sslmode','sslcert','sslkey','sslrootcert','channel_binding'])url.searchParams.delete(k);
  const target=new pg.Pool({connectionString:url.toString(),ssl:{rejectUnauthorized:true}});
  try {for(const f of ['001-core.sql','002-access.sql','003-hardening.sql','004-stations.sql','005-operations.sql','006-deposit-role.sql','007-invite-expiry.sql'])await target.query(await readFile(root+'/db/'+f,'utf8'));if(source)await target.query("INSERT INTO obal_state(id,payload) VALUES('main',$1) ON CONFLICT DO NOTHING",[source]);}finally{await target.end()}
  console.log('Base aislada preparada:',name,'· configuración:',file);
 }
}finally{await pool.end()}
