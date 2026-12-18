import {publicList} from './public-list.mjs';
import {publicProfile} from './issuers.mjs';
import {pv6,fiscalService,mode as pvMode} from './pv6.mjs';
import {previewMigration,applyMigration} from './migration.mjs';
import {operationalStatus,resolveOperationalEvent,recordOperation,reportPending} from './monitoring.mjs';
import {readEvidence} from './attachments.mjs';
import {suspendedCashSessions} from './cash-exceptional.mjs';
import {assignStation} from './stations.mjs';
import http from 'node:http';
import {gzipSync} from 'node:zlib';
import {readFile,stat,realpath,appendFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {root,pool,AppError} from './db.mjs';
import {readState} from './store.mjs';
import {lookup} from './registry.mjs';
import {credit,issue,reconcile,listJobs,fiscalCatalog,validCuit} from './fiscal.mjs';
import {preflight} from './arca.mjs';
import {authHandler,principal,permit,createInvite} from './auth.mjs';
import {command,projectFreshState,commandRoles} from './commands.mjs';
import {activate,rateLimit,updateMember,recoveryLink,revokeInvite} from './access.mjs';
import {maintain} from './maintenance.mjs';
import {cloudBackup} from './cloud-backup.mjs';
import {reviewSuggestion} from './suggestions.mjs';
const port=Number(process.env.PORT||8765),host=process.env.HOST||'127.0.0.1';
if(!process.env.VERCEL&&host!=='127.0.0.1')throw Error('Servidor de desarrollo: solo loopback hasta implementar autenticación productiva.');
if(process.env.VERCEL&&!process.env.OBAL_IA_TOKEN)throw Error('Falta OBAL_IA_TOKEN');
if(!process.env.OBAL_IA_TOKEN){process.env.OBAL_IA_TOKEN=randomBytes(32).toString('hex');await appendFile(root+'/.env','\n# OBAL: token privado para API IA local (solo lectura y propuestas; no confirma movimientos)\nOBAL_IA_TOKEN='+process.env.OBAL_IA_TOKEN+'\n',{mode:0o600});}
const safeEqual=(a,b)=>typeof a==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
function json(res,status,data){const raw=Buffer.from(JSON.stringify(data)),compressed=res.obalAcceptGzip&&raw.length>65536;const bytes=compressed?gzipSync(raw,{level:1}):raw;res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Accept-Encoding',...(compressed?{'Content-Encoding':'gzip'}:{})});res.end(bytes);}
async function body(req){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>4*1024*1024)throw new AppError(413,'TOO_LARGE','Carga máxima de 4 MB');chunks.push(chunk)}try{const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();return parsed}catch{throw new AppError(400,'BAD_JSON','JSON inválido')}}
const appURL=process.env.OBAL_APP_URL||'http://localhost:'+port;
const allowedOrigins=process.env.VERCEL?[new URL(appURL).origin]:['http://localhost:'+port,'http://127.0.0.1:'+port];
const allowedHosts=allowedOrigins.map(x=>new URL(x).host);
if(process.env.VERCEL_URL)allowedHosts.push(process.env.VERCEL_URL);
export default async function handler(req,res){let event;const started=performance.now();try{
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Referrer-Policy','same-origin');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.obalAcceptGzip=/\bgzip\b/.test(req.headers['accept-encoding']||'');
 if(!allowedHosts.includes(req.headers.host))throw new AppError(403,'HOST_DENIED','Host no autorizado');
 const url=new URL(req.url,appURL),path=url.pathname;
 if(req.headers.origin&&!allowedOrigins.includes(req.headers.origin))throw new AppError(403,'ORIGIN_DENIED','Origen no autorizado');
 if(path.startsWith('/api/auth/')){req.headers['x-obal-client-ip']=(process.env.VERCEL?req.headers['x-vercel-forwarded-for']:req.socket?.remoteAddress)||'unknown';if(!['/api/auth/sign-in/email','/api/auth/sign-out','/api/auth/get-session','/api/auth/change-password'].includes(path))throw new AppError(403,'DISABLED','Alta pública deshabilitada');return await authHandler(req,res);}
 if(path==='/api/access/activate'&&req.method==='POST'){await rateLimit('activate:'+((process.env.VERCEL?req.headers['x-vercel-forwarded-for']:req.socket?.remoteAddress)||'unknown'));return json(res,200,await activate(await body(req)));}
 if(path==='/api/cron/maintenance'&&req.method==='GET'){if(!process.env.CRON_SECRET||!safeEqual(req.headers.authorization,'Bearer '+process.env.CRON_SECRET))throw new AppError(401,'AUTH_REQUIRED','Acceso no autorizado');const maintenance=await maintain({force:true});const backup=process.env.BLOB_STORE_ID?await cloudBackup({oidcToken:process.env.VERCEL?req.headers['x-vercel-oidc-token']:undefined}):{configured:false};return json(res,200,{...maintenance,backup});}
 if(req.method==='GET'&&path.startsWith('/api/listas/'))return await publicList(pool,res,path.slice('/api/listas/'.length));
 const actor=path.startsWith('/api/')?await principal(req):null;
 if(path==='/api/session'&&req.method==='GET'){
  permit(actor);
  const initial=url.searchParams.get('initial')==='1';
  const [issuers,state]=await Promise.all([
   Promise.all(actor.companies.filter(c=>['Obal','Villa Allende'].includes(c)).map(async c=>[c,{...publicProfile(c),enabled:await fiscalService(c).pv6Enabled()}])).then(Object.fromEntries),
   initial?maintain().then(()=>readState(actor)).then(state=>projectFreshState(state,actor)):undefined
  ]);
  return json(res,200,{user:actor,initial:state,commands:Object.keys(commandRoles).filter(k=>commandRoles[k].includes(actor.role)),mode:'development',project:process.env.OBAL_PROJECT,database:'Neon Postgres · São Paulo',fiscal:'simulation',issuers,pv6Enabled:!!issuers.Obal?.enabled,pv6Panel:process.env.VERCEL_ENV==='production',wsfePv6:pvMode()});}
 if(path.startsWith('/api/')){
  if(actor?.role==='Depósito'&&!['/api/state','/api/stock','/api/commands','/api/operations/pending'].includes(path)&&!path.startsWith('/api/commands/'))throw new AppError(403,'FORBIDDEN','Acceso de depósito: stock y observaciones');
  const ui=!!actor,ia=safeEqual(req.headers.authorization,'Bearer '+process.env.OBAL_IA_TOKEN);
  if(!ui&&!ia)throw new AppError(401,'AUTH_REQUIRED','Sesión local o token requerido');
  if(!['GET','HEAD'].includes(req.method)&&ui&&req.headers['x-obal-request']!=='1')throw new AppError(403,'CSRF','Solicitud no autorizada');
  if(path.startsWith('/api/commands/')&&req.method==='GET'&&ui){const id=path.slice('/api/commands/'.length);if(!/^[0-9a-f-]{36}$/i.test(id))throw new AppError(422,'INVALID_ID','Identificador inválido');const receipt=(await pool.query('SELECT result FROM obal_commands WHERE request_id=$1 AND actor_id=$2',[id,actor.id])).rows[0];return json(res,200,receipt?{...receipt.result,confirmed:true,...projectFreshState(await readState(actor),actor)}:{confirmed:false});}
  if(path==='/api/cash/suspended'&&req.method==='GET'&&ui)return json(res,200,await suspendedCashSessions(actor,url.searchParams.get('company')));
  if(path==='/api/prices/snapshot'&&req.method==='GET'&&ui){const company=url.searchParams.get('company');if(!['Obal','Villa Allende'].includes(company))throw new AppError(422,'COMPANY_REQUIRED','Elegí una empresa');permit(actor,['Dirección','Compras y stock','Caja'],company);const row=(await pool.query("SELECT revision,payload->'products' AS products FROM obal_state WHERE id='main'")).rows[0];const fields=['code','name','variant','brand','color','unit','pack','pack2','bulk','prices','barcodes'];return json(res,200,{company,revision:row.revision,capturedAt:new Date().toISOString(),products:row.products.map(p=>Object.fromEntries(fields.filter(k=>k in p).map(k=>[k,p[k]])))});}
  if(path==='/api/operations/pending'&&req.method==='POST'&&ui)return json(res,200,await reportPending(actor,await body(req)));
  if(path==='/api/operations/status'&&req.method==='GET'&&ui)return json(res,200,await operationalStatus(actor,url.searchParams.get('summary')==='1'));
  if(path==='/api/operations/resolve'&&req.method==='POST'&&ui)return json(res,200,await resolveOperationalEvent(actor,await body(req)));
  if(path==='/api/migration/preview'&&req.method==='POST'&&ui)return json(res,200,await previewMigration(actor,await body(req)));
  if(path==='/api/migration/apply'&&req.method==='POST'&&ui)return json(res,200,await applyMigration(actor,await body(req)));
  if(path.startsWith('/api/attachments/')&&req.method==='GET'&&ui){const a=await readEvidence(actor,path.split('/').pop());res.writeHead(200,{'Content-Type':a.mime,'Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'",'X-Content-Type-Options':'nosniff'});return res.end(a.data);}
  if(path==='/api/access/station'&&req.method==='POST'&&ui)return json(res,200,await assignStation(actor,await body(req)));
  if(path==='/api/access/update'&&req.method==='POST'&&ui)return json(res,200,await updateMember(actor,await body(req)));
  if(path==='/api/access/recovery'&&req.method==='POST'&&ui)return json(res,200,await recoveryLink(actor,await body(req)));
  if(path==='/api/access/revoke'&&req.method==='POST'&&ui)return json(res,200,await revokeInvite(actor,await body(req)));
  if(path==='/api/access/invites'&&req.method==='GET'&&ui){permit(actor,['Dirección']);const rows=(await pool.query("SELECT token_hash AS id,email,role,companies,state,expires_at,kind FROM obal_invites WHERE state IN ('pending','activating') AND (expires_at>now() OR (kind='activate' AND expires_at IS NULL)) ORDER BY created_at DESC")).rows.filter(r=>r.companies.every(x=>actor.companies.includes(x)));return json(res,200,{invites:rows});}
  if(path==='/api/commands'&&req.method==='POST'&&ui){const input=await body(req);event={actor,company:input.company,requestId:input.requestId};await maintain();return json(res,200,await command(actor,input));}
  if(path==='/api/access/invite'&&req.method==='POST'){permit(actor,['Dirección']);return json(res,201,await createInvite(actor,await body(req)));}
  if(path==='/api/access/users'&&req.method==='GET'){permit(actor,['Dirección']);return json(res,200,{users:(await pool.query('SELECT m.user_id,m.role,m.companies,m.stations,m.active,u.name,u.email FROM obal_members m JOIN "user" u ON u.id=m.user_id ORDER BY u.name')).rows.filter(u=>u.companies.every(c=>actor.companies.includes(c)))});}
  if(path==='/api/health'&&req.method==='GET'){await pool.query('SELECT 1');return json(res,200,{ok:true,project:process.env.OBAL_PROJECT,database:'Neon',environment:'development',fiscal:'simulation',pv6Panel:process.env.VERCEL_ENV==='production',wsfePv6:pvMode()})}
  if(path==='/api/state'&&ui){if(req.method==='GET'){await maintain();if(url.searchParams.has('since')){const r=(await pool.query("SELECT revision FROM obal_state WHERE id='main'")).rows[0];if(String(r?.revision)===url.searchParams.get('since'))return json(res,200,{revision:r.revision,unchanged:true});}return json(res,200,projectFreshState(await readState(actor),actor));}throw new AppError(405,'SNAPSHOT_DISABLED','El guardado completo fue reemplazado por operaciones transaccionales');}
  if(path==='/api/fiscal/pv6'&&req.method==='POST'&&ui){
   const b=await body(req);
   permit(actor,['Dirección','Administración','Caja'],b.company);
   if(['invoice','credit','configure','check','query'].includes(b.action))await rateLimit('pv6:'+actor.id);
   return json(res,200,await pv6(b,actor));
  }
  if(path==='/api/fiscal/preflight'&&req.method==='POST'&&ui){const b=await body(req);permit(actor,['Dirección','Administración'],b.company);return json(res,200,await preflight(b.company));}
  if(path==='/api/fiscal/catalogs'&&req.method==='GET'&&ui)return json(res,200,{...fiscalCatalog,mode:'simulation'});
  if(path==='/api/fiscal/jobs'&&req.method==='GET'&&ui){const own=actor.role==='Caja'?(await readState()).payload.sales.filter(s=>s.userId===actor.id).map(s=>s.id):null;return json(res,200,{jobs:(await listJobs()).filter(j=>actor.companies.includes(j.company)&&(!own||own.includes(j.sale_id)))});}
  if(path==='/api/fiscal/issue'&&req.method==='POST'&&ui){const b=await body(req);permit(actor,['Dirección','Administración','Caja'],b.company);if(actor.role==='Caja'){const state=await readState();if(!state.payload.sales.some(s=>s.company===b.company&&s.id===b.saleId&&s.userId===actor.id))throw new AppError(403,'FORBIDDEN','Comprobante de otra caja');}const result=await issue(b);return json(res,200,result);}
  if(path==='/api/fiscal/reconcile'&&req.method==='POST'&&ui){const b=await body(req);permit(actor,['Dirección','Administración','Caja'],b.company);if(actor.role==='Caja'){const state=await readState();if(!state.payload.sales.some(s=>s.company===b.company&&s.id===b.saleId&&s.userId===actor.id))throw new AppError(403,'FORBIDDEN','Comprobante de otra caja');}const result=await reconcile(b);return json(res,200,result);}
  if(['/api/fiscal/taxpayer','/api/fiscal/credit','/api/fiscal/document'].includes(path)&&req.method==='POST'&&ui){
   const b=await body(req);
   permit(actor,['Dirección','Administración','Caja'],b.company);
   if(!path.endsWith('/taxpayer')&&b.company!=='Obal')throw new AppError(422,'COMPANY','Seleccioná OBAL.');
   if(path.endsWith('/taxpayer')){
    await rateLimit('registry:'+actor.id);
    return json(res,200,await lookup(b.company,b.cuit));
   }
   if(actor.role==='Caja'&&!(await readState()).payload.sales.some(s=>s.company===b.company&&s.company===b.company&&s.id===b.saleId&&s.userId===actor.id))throw new AppError(403,'FORBIDDEN','Venta de otra caja.');
   if(path.endsWith('/credit'))return json(res,200,await credit(b,actor.id));
   const job=(await pool.query("SELECT id,status,sale_id,company,response,attempts FROM obal_fiscal_jobs WHERE company=$1 AND sale_id=$2 AND environment='simulation'",[b.company,b.saleId])).rows[0];
   return json(res,200,{job:job||null});
  }
  if(['/api/products','/api/stock','/api/catalog/suggestions'].includes(path)){
   const company=url.searchParams.get('company');if(!['Obal','Villa Allende'].includes(company))throw new AppError(422,'COMPANY_REQUIRED','Informá empresa: Obal o Villa Allende');
   if(ui)permit(actor,null,company);const state=await readState();if(!state.payload)throw new AppError(409,'NOT_INITIALIZED','Importación inicial pendiente');
   if(req.method==='GET'&&path!=='/api/catalog/suggestions'){const offset=Math.max(0,Number(url.searchParams.get('offset'))||0),limit=Math.min(500,Math.max(1,Number(url.searchParams.get('limit'))||100));return json(res,200,{company,revision:state.revision,total:state.payload.products.length,offset,items:state.payload.products.slice(offset,offset+limit).map(p=>({id:p.id,code:p.code,name:p.name,variant:p.variant,unit:p.unit,stock:p.stock[company]||0,reserved:p.reserved?.[company]||0,...(path==='/api/products'?{supplier:p.supplier,prices:p.prices}: {})}))})}
   if(req.method==='POST'&&path==='/api/catalog/suggestions'){if(ui)permit(actor,['Dirección','Administración','Compras y stock'],company);const b=await body(req);if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>500)throw new AppError(422,'INVALID_ROWS','Enviar entre 1 y 500 filas');for(const row of b.rows){if(!row||typeof row!=='object'||typeof row.code!=='string'||!row.code.trim()||row.code.length>100)throw new AppError(422,'INVALID_CODE','Cada fila requiere código válido');}const id=randomUUID();await pool.query('INSERT INTO obal_catalog_suggestions(id,company,payload) VALUES($1,$2,$3)',[id,company,b]);return json(res,201,{id,status:'pending',message:'Propuesta guardada para revisión. No modificó stock ni precios.'})}
  }
  if(path==='/api/suggestions/review'&&req.method==='POST'&&ui)return json(res,200,await reviewSuggestion(actor,await body(req)));
  if(path==='/api/suggestions'&&req.method==='GET'&&ui){permit(actor,['Dirección','Administración','Compras y stock']);return json(res,200,{items:(await pool.query("SELECT * FROM obal_catalog_suggestions WHERE status='pending' ORDER BY created_at DESC LIMIT 100")).rows.filter(r=>actor.companies.includes(r.company))});}
  throw new AppError(404,'NOT_FOUND','Operación no disponible');
 }
 if(!['GET','HEAD'].includes(req.method))throw new AppError(405,'METHOD','Método no permitido');
 let decoded;try{decoded=decodeURIComponent(path==='/'?'/index.html':path)}catch{throw new AppError(400,'INVALID_PATH','Dirección inválida')}
 if(decoded.includes('\0'))throw new AppError(400,'INVALID_PATH','Dirección inválida');
 const base=resolve(root,'dist'),file=resolve(base,'.'+decoded);
 if(!file.startsWith(base+sep)||path.split('/').some(s=>s.startsWith('.')))throw new AppError(404,'NOT_FOUND','Archivo no disponible');
 const resolved=await realpath(file);if(!resolved.startsWith(base+sep))throw new AppError(404,'NOT_FOUND','Archivo no disponible');
 const types={'.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.ttf':'font/ttf','.woff2':'font/woff2'};
 if(!types[extname(file)])throw new AppError(404,'NOT_FOUND','Archivo no disponible');
 const data=await readFile(resolved);res.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'});res.end(req.method==='HEAD'?undefined:data);
 }catch(e){if(event)event={...event,kind:e.status&&e.status<500?'validation':'failure',code:e.code||'UNAVAILABLE'};const status=e.status||(e.code==='ENOENT'?404:503);json(res,status,{code:e.code||'UNAVAILABLE',message:e.status?e.message:status===404?'Archivo no encontrado':'No se pudo confirmar con el servidor. Conservá el borrador y reintentá la misma operación.'});if(status===503)console.error('OBAL solicitud no completada:',e.code||e.name)}finally{if(event&&event.kind!=='validation')await recordOperation({...event,duration:performance.now()-started}).catch(()=>console.error('OBAL_MONITOR_WRITE_FAILED'));}
}
if(!process.env.VERCEL){
const server=http.createServer(handler);
server.listen(port,host,()=>console.log(`OBAL servidor local http://localhost:${port} · Neon ${process.env.OBAL_PROJECT} · fiscal simulado`));
process.on('SIGTERM',()=>server.close(()=>pool.end()));

}
