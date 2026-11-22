/* Checkout uses the same business rules, but transfers only cart products.
   The global writer lock is intentionally retained. No speculative stock/cash. */
import {tx,AppError} from './db.mjs';
import {execute} from './command-engine.mjs';
import {prepareStation} from './stations.mjs';
import {validateState} from './store.mjs';
export async function checkoutFast(actor,cmd,hash){
 const cart=cmd.context?.cart;
 if(!Array.isArray(cart)||!cart.length||cart.length>500||cart.some(l=>!l||!['string','number'].includes(typeof l.id)))throw new AppError(422,'INVALID_OPERATION','Carrito inválido');
 const productIds=cart.map(l=>String(l.id));if(new Set(productIds).size!==productIds.length)throw new AppError(422,'INVALID_OPERATION','Artículos repetidos');
 const timings=[],started=performance.now();const mark=label=>timings.push([label,Math.round(performance.now()-started)]);
 const positions=cmd.context?.productPositions;if(positions!==undefined&&(!Array.isArray(positions)||positions.length>500))throw new AppError(422,'INVALID_OPERATION','Referencias de catálogo inválidas');
 const hints=(positions||[]).filter(h=>h&&productIds.includes(String(h.id))&&Number.isInteger(h.index)&&h.index>=0).map(h=>({id:String(h.id),index:h.index}));
 const out=await tx(async c=>{
  await c.query('SELECT pg_advisory_xact_lock(7311801)');mark('locked');
  const row=(await c.query(`WITH s AS MATERIALIZED (SELECT revision,payload FROM obal_state WHERE id='main' FOR UPDATE),
   m AS MATERIALIZED (SELECT active,role,companies,stations FROM obal_members WHERE user_id=$1 FOR SHARE),
   hints AS MATERIALIZED (SELECT DISTINCT ON (h.id) s.payload->'products'->h.index AS p,h.index AS idx FROM s,jsonb_to_recordset($4::jsonb) h(id text,index integer) WHERE (s.payload->'products'->h.index)->>'id'=h.id),
   selected AS MATERIALIZED (
    SELECT p,idx FROM hints WHERE (SELECT count(*) FROM hints)=cardinality($2::text[])
    UNION ALL SELECT p,(ord-1)::int FROM s,jsonb_array_elements(s.payload->'products') WITH ORDINALITY a(p,ord) WHERE (SELECT count(*) FROM hints)<>cardinality($2::text[]) AND p->>'id'=ANY($2::text[])
   ) SELECT s.revision,(s.payload-'products')||jsonb_build_object('products',COALESCE((SELECT jsonb_agg(p ORDER BY idx) FROM selected),'[]'::jsonb)) AS payload,
   (SELECT jsonb_object_agg(p->>'id',idx) FROM selected) AS positions,
   (SELECT to_jsonb(m) FROM m) AS member,
   (SELECT to_jsonb(r) FROM obal_commands r WHERE request_id=$3) AS replay
   FROM s`,[actor.id,productIds,cmd.requestId,JSON.stringify(hints)])).rows[0];
  mark('read');if(!row)throw new AppError(409,'NOT_INITIALIZED','Base operativa pendiente');
  const m=row.member;if(!m?.active||m.role!==actor.role||!m.companies.includes(cmd.company))throw new AppError(403,'ACCESS_CHANGED','El acceso cambió. Volvé a iniciar sesión.');
  if(row.replay){if(row.replay.actor_id!==actor.id||row.replay.payload_hash!==hash)throw new AppError(409,'KEY_REUSED','La clave pertenece a otra operación');return {...row.replay.result,replayed:true,revision:row.revision,payload:row.payload,partialProducts:true};}
  const working=structuredClone(row.payload);prepareStation(actor,m,working,cmd);
  let result;try{result=await execute(working,actor,cmd)}catch(e){if(e.status)throw e;throw new AppError(422,'INVALID_OPERATION','Revisá los datos de la operación. No se aplicaron cambios.');}
  validateState(result.payload);mark('engine');
  if(result.payload.products.length!==row.payload.products.length||result.payload.products.some((p,i)=>p.id!==row.payload.products[i].id||p.code!==row.payload.products[i].code))throw new AppError(422,'INVALID_CHECKOUT','La venta no puede modificar el catálogo');
  const changes={};for(const [key,value] of Object.entries(result.payload)){if(key==='products')continue;if(JSON.stringify(value)!==JSON.stringify(row.payload[key]))changes[key]=value;}
  // Explicit mutation surface. Defaults must not accidentally rewrite unrelated ledgers.
  const allowed=new Set(['sales','movements','audit','alerts','customerOrders','customerPayments','locationMoves']);
  if(Object.keys(changes).some(k=>!allowed.has(k)))throw new AppError(422,'INVALID_CHECKOUT','Datos operativos requieren actualización antes de vender');
  for(const [key,rows] of Object.entries(row.payload)){if(!Array.isArray(rows)||!changes[key])continue;for(const r of rows.filter(r=>r?.company&&!actor.companies.includes(r.company)))if(!changes[key].some(n=>JSON.stringify(n)===JSON.stringify(r)))throw new AppError(403,'COMPANY_FORBIDDEN','No se permiten cambios en otra empresa');}
  const productMap=Object.fromEntries(result.payload.products.map(p=>[String(p.id),p]));
  const revision=row.revision+1,receipt={saved:true,revision,message:result.message,saleId:result.sale.id};
  // Snapshot, stock+sale+cash, receipt and audit either all commit or all roll back.
  const args=[revision,JSON.stringify(changes),JSON.stringify(productMap),cmd.requestId,actor.id,hash,JSON.stringify(receipt),JSON.stringify({requestId:cmd.requestId,company:cmd.company,revision})];
  let expression="jsonb_set(s.payload||$2::jsonb,'{products}',(SELECT jsonb_agg(COALESCE($3::jsonb->(p->>'id'),p) ORDER BY ord) FROM jsonb_array_elements(s.payload->'products') WITH ORDINALITY a(p,ord)))";
  if(result.payload.products.length<=40){expression='s.payload||$2::jsonb';for(const p of result.payload.products){args.push(['products',String(row.positions[String(p.id)])],JSON.stringify(p));expression=`jsonb_set(${expression},$${args.length-1}::text[],$${args.length}::jsonb,true)`;}}
  // $3 remains typed even on the indexed path (parameter positions are stable).
  await c.query(`WITH typed AS (SELECT $3::jsonb), snapshot AS (
    INSERT INTO obal_snapshots(revision,payload) SELECT revision,payload FROM obal_state WHERE id='main' AND NOT EXISTS (SELECT 1 FROM obal_snapshots WHERE created_at>now()-interval '15 minutes') ON CONFLICT DO NOTHING
   ), updated AS (
    UPDATE obal_state s SET revision=$1,payload=${expression},updated_at=now() WHERE id='main'
   ), receipt AS (
    INSERT INTO obal_commands(request_id,actor_id,payload_hash,result) VALUES($4,$5,$6,$7)
   ) INSERT INTO obal_access_audit(actor_id,action,detail) VALUES($5,'checkout',$8)`,args);
  mark('written');return {...receipt,payload:result.payload,partialProducts:true,baseRevision:row.revision};
 });mark('committed');if(process.env.OBAL_PROFILE_CHECKOUT==='1'&&process.env.OBAL_ENVIRONMENT==='test')console.error(JSON.stringify({checkoutTimings:timings}));return out;
}
