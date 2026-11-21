import pg from 'pg';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
export const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
try{process.loadEnvFile(resolve(root,process.env.OBAL_ENV_FILE||'.env'))}catch(e){if(e.code!=='ENOENT')throw e}
if(!process.env.DATABASE_URL)throw Error('Falta DATABASE_URL en demo-obal/.env (OBAL)');
const connection=new URL(process.env.DATABASE_URL);
if(process.env.NODE_TEST_CONTEXT && (!['obal_qa','obal_restore_qa'].includes(connection.pathname.slice(1)) || process.env.OBAL_ENVIRONMENT!=='test'))throw Error('Pruebas bloqueadas: usar npm run test:server con .env.qa; nunca la base publicada');
if(!connection.hostname.endsWith('.neon.tech'))throw Error('La conexión debe apuntar a la base Neon exclusiva de OBAL');
// Strip libpq parameters so they cannot override certificate verification.
for(const key of ['sslmode','sslcert','sslkey','sslrootcert','channel_binding'])connection.searchParams.delete(key);
export const pool=new pg.Pool({connectionString:connection.toString(),ssl:{rejectUnauthorized:true},max:5,connectionTimeoutMillis:10000,idleTimeoutMillis:10000,statement_timeout:10000});
pool.on('error',()=>console.error('Conexión DB interrumpida; el próximo intento abrirá otra conexión.'));
export async function tx(fn){const c=await pool.connect();try{await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='5s'");const result=await fn(c);await c.query('COMMIT');return result}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}}
export class AppError extends Error{constructor(status,code,message){super(message);Object.assign(this,{status,code})}}
