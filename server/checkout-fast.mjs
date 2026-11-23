import {persistPayload} from './persist.mjs';
import {packHistory,readFullState} from './history-storage.mjs';
/* Checkout uses the same business rules, but transfers only cart products.
   The global writer lock is intentionally retained. No speculative stock/cash. */
import {checkoutProjection,compactAcknowledgement,historyWriteExpression} from './checkout-history.mjs';
import {tx,AppError} from './db.mjs';
import {execute} from './command-engine.mjs';
import {prepareStation} from './stations.mjs';
import {validateState} from './store.mjs';
export async function checkoutFast(actor,cmd,hash){
 const compact=cmd.historyMode==='compact';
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
   ) SELECT s.revision,${compact?'('+checkoutProjection()+')':"(s.payload-'products')"}||jsonb_build_object('products',COALESCE((SELECT jsonb_agg(p ORDER BY idx) FROM selected),'[]'::jsonb)) AS payload,
   (SELECT jsonb_object_agg(p->>'id',idx) FROM selected) AS positions,
   jsonb_build_object('sales',jsonb_array_length(s.payload->'sales'),'movements',jsonb_array_length(s.payload->'movements'),'audit',jsonb_array_length(s.payload->'audit')) AS history_sizes,
   ${compact?"(SELECT GREATEST(COALESCE(max(substring(j->>'id' from '^V-([0-9]{1,12})$')::bigint),0),COALESCE((s.payload#>>'{__history,maxSale}')::bigint,0))+1 FROM jsonb_array_elements(s.payload->'sales') j) AS next_sale_number,":''}
   (SELECT to_jsonb(m) FROM m) AS member,
   (SELECT to_jsonb(r) FROM obal_commands r WHERE request_id=$3) AS replay
   FROM s`,[actor.id,productIds,cmd.requestId,JSON.stringify(hints),...(compact?[cmd.context?.activeOrder||null,cmd.company]:[])])).rows[0];
  mark('read');if(!row)throw new AppError(409,'NOT_INITIALIZED','Base operativa pendiente');
  const m=row.member;if(!m?.active||m.role!==actor.role||!m.companies.includes(cmd.company))throw new AppError(403,'ACCESS_CHANGED','El acceso cambió. Volvé a iniciar sesión.');
  if(row.replay){if(row.replay.actor_id!==actor.id||row.replay.payload_hash!==hash)throw new AppError(409,'KEY_REUSED','La clave pertenece a otra operación');if(!compact&&row.payload.__history){const full=await readFullState(c);row.payload={...full.payload,products:row.payload.products};}if(compact){const sale=(await c.query("SELECT v FROM obal_state,jsonb_array_elements(payload->'sales') v WHERE id='main' AND v->>'id'=$1 UNION ALL SELECT v FROM obal_state s, jsonb_array_elements(COALESCE(s.payload#>'{__history,chunks,sales}','[]'::jsonb)) ref JOIN obal_history_chunks h ON h.key=ref->>'key',jsonb_array_elements(h.rows) v WHERE s.id='main' AND v->>'id'=$1",[row.replay.result.saleId])).rows[0]?.v;row.payload.sales=sale?[sale]:[];}return {...row.replay.result,replayed:true,revision:row.revision,payload:compact?compactAcknowledgement(row.payload):row.payload,partialProducts:true,...(compact?{partialState:true}:{})};}
  if(!compact&&row.payload.__history){const full=await readFullState(c);row.payload={...full.payload,products:row.payload.products};}
  const working=structuredClone(row.payload);prepareStation(actor,m,working,cmd);
  let result;try{result=await execute(working,actor,cmd,compact?{saleNumber:Number(row.next_sale_number)}:{})}catch(e){if(e.status)throw e;throw new AppError(422,'INVALID_OPERATION','Revisá los datos de la operación. No se aplicaron cambios.');}
  validateState(result.payload);mark('engine');
  if(result.payload.products.length!==row.payload.products.length||result.payload.products.some((p,i)=>p.id!==row.payload.products[i].id||p.code!==row.payload.products[i].code))throw new AppError(422,'INVALID_CHECKOUT','La venta no puede modificar el catálogo');
  const changes={};for(const [key,value] of Object.entries(result.payload)){if(key==='products')continue;if(JSON.stringify(value)!==JSON.stringify(row.payload[key]))changes[key]=value;}
  // Explicit mutation surface. Defaults must not accidentally rewrite unrelated ledgers.
  const allowed=new Set(['sales','movements','audit','alerts','customerOrders','customerPayments','locationMoves']);
  if(Object.keys(changes).some(k=>!allowed.has(k)))throw new AppError(422,'INVALID_CHECKOUT','Datos operativos requieren actualización antes de vender');
  for(const [key,rows] of Object.entries(row.payload)){if(!Array.isArray(rows)||!changes[key])continue;for(const r of rows.filter(r=>r?.company&&!actor.companies.includes(r.company)))if(!changes[key].some(n=>JSON.stringify(n)===JSON.stringify(r)))throw new AppError(403,'COMPANY_FORBIDDEN','No se permiten cambios en otra empresa');}
  const productMap=Object.fromEntries(result.payload.products.map(p=>[String(p.id),p]));
  const revision=row.revision+1,receipt={saved:true,revision,message:result.message,saleId:result.sale.id};
  if(!compact&&row.payload.__history){
   const full=await readFullState(c);const changed=new Map(result.payload.products.map(p=>[String(p.id),p]));const allProducts=full.payload.products.map(p=>changed.get(String(p.id))||p);await persistPayload(c,full.payload,{...result.payload,products:allProducts},revision);
   await c.query('INSERT INTO obal_commands(request_id,actor_id,payload_hash,result) VALUES($1,$2,$3,$4)',[cmd.requestId,actor.id,hash,receipt]);
   await c.query("INSERT INTO obal_access_audit(actor_id,action,detail) VALUES($1,'checkout',$2)",[actor.id,{requestId:cmd.requestId,company:cmd.company,revision}]);
   return {...receipt,payload:result.payload,partialProducts:true,baseRevision:row.revision};
  }
  // Snapshot, stock+sale+cash, receipt and audit either all commit or all roll back.
  const args=[revision,JSON.stringify(changes),JSON.stringify(productMap),cmd.requestId,actor.id,hash,JSON.stringify(receipt),JSON.stringify({requestId:cmd.requestId,company:cmd.company,revision})];
  const patch=compact?historyWriteExpression(changes,args):'$2::jsonb';
  let products="(SELECT jsonb_agg(COALESCE($3::jsonb->(p->>'id'),p) ORDER BY ord) FROM jsonb_array_elements(s.payload->'products') WITH ORDINALITY a(p,ord))";
  if(result.payload.products.length<=40){products="s.payload->'products'";for(const p of result.payload.products){args.push([String(row.positions[String(p.id)])],JSON.stringify(p));products=`jsonb_set(${products},$${args.length-1}::text[],$${args.length}::jsonb,true)`;}}
  const expression=`${patch} || jsonb_build_object('products',${products})`;
  // $3 remains typed even on the indexed path (parameter positions are stable).
  await c.query(`WITH typed AS (SELECT $2::jsonb,$3::jsonb), patch AS MATERIALIZED (SELECT ${expression} AS value FROM obal_state s WHERE id='main'), snapshot AS (
    INSERT INTO obal_snapshots(revision,payload) SELECT revision,payload FROM obal_state WHERE id='main' AND NOT EXISTS (SELECT 1 FROM obal_snapshots WHERE created_at>now()-interval '15 minutes') ON CONFLICT DO NOTHING
   ), updated AS (
    UPDATE obal_state s SET revision=$1,payload=s.payload||patch.value,updated_at=now() FROM patch WHERE s.id='main'
   ), receipt AS (
    INSERT INTO obal_commands(request_id,actor_id,payload_hash,result) VALUES($4,$5,$6,$7)
   ) INSERT INTO obal_access_audit(actor_id,action,detail) VALUES($5,'checkout',$8)`,args);
  mark('written');const requiresPacking=Object.entries(row.history_sizes).some(([k,n])=>compact?n+(changes[k]?.length||0)>1000:(changes[k]?.length||n)>1000);const hot=requiresPacking?(await c.query("SELECT payload FROM obal_state WHERE id='main' AND (jsonb_array_length(payload->'sales')>1000 OR jsonb_array_length(payload->'movements')>1000 OR jsonb_array_length(payload->'audit')>1000)")).rows[0]:null;if(hot){const packed=await packHistory(c,hot.payload);await c.query("UPDATE obal_state SET payload=$1 WHERE id='main'",[packed]);}return {...receipt,payload:compact?compactAcknowledgement(result.payload):result.payload,partialProducts:true,baseRevision:row.revision,...(compact?{partialState:true}:{})};
 }).catch(e=>{if(process.env.OBAL_PROFILE_CHECKOUT==='1'&&process.env.OBAL_ENVIRONMENT==='test')console.error(JSON.stringify({timings,code:e.code,message:e.message,detail:e.detail}));throw e});mark('committed');if(process.env.OBAL_PROFILE_CHECKOUT==='1'&&process.env.OBAL_ENVIRONMENT==='test')console.error(JSON.stringify({checkoutTimings:timings}));return out;
}
