import '../dist/list-math.js';
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const ars=new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'});
export function listPage(list,products){
 const rows=products.flatMap(p=>{
  const price=globalThis.obalListPrice(p,list.markup);
  return price===null?[]:[`<tr><td>${escape(p.name)}<small>${escape(p.variant)} · ${escape(p.code)}</small></td><td>${escape(p.unit)}</td><td>${ars.format(price)}</td></tr>`];
 });
 return `<!doctype html><html lang="es-AR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <title>OBAL · ${escape(list.name)}</title>
 <style>*{box-sizing:border-box}body{margin:0;background:#f6f5f1;color:#222;font:16px system-ui}main{margin:auto;max-width:900px;border-top:6px solid #ed692b;padding:4vw 3vw}b{letter-spacing:.1em}h1{margin-bottom:6px}table{width:100%;border-collapse:collapse;background:white}th,td{padding:14px 8px;border-bottom:1px solid #ddd;text-align:left}td:first-child{overflow-wrap:anywhere}th,small,p{color:#555}small{display:block;margin-top:5px}td:last-child,th:last-child{text-align:right;white-space:nowrap;font-weight:bold}th{font-size:13px}@media(max-width:500px){body{font-size:14px}td{padding:12px 4px}}</style>
 <main><b>OBAL · ${escape(list.company)}</b><h1>${escape(list.name)}</h1><p>Precios finales en pesos argentinos · IVA incluido</p>
 <table><thead><tr><th>Producto</th><th>Unidad</th><th>Precio</th></tr></thead><tbody>${rows.join('')}</tbody></table>${rows.length?'':'<p>Sin productos disponibles.</p>'}</main></html>`;
}
export async function publicList(pool,res,token){
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
 const row=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(token)&&
  (await pool.query(`SELECT l AS list,s.payload->'products' AS products
   FROM obal_state s CROSS JOIN LATERAL jsonb_array_elements(s.payload->'priceLists') l
   WHERE s.id='main' AND l->>'token'=$1 AND l->>'automatic'='false' LIMIT 1`,[token])).rows[0];
 if(!row){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});return res.end('Lista no disponible');}
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
 res.end(listPage(row.list,row.products));
}
