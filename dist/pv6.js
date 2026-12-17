/* One immutable issuer per branch. Checkout records the sale. The fiscal action is always separate. */
(function(){
 if(!window.OBAL_BOOT?.pv6Panel)return;
 const admin=['Dirección','Administración'].includes(user.role);
 if(!admin&&user.role!=='Caja')return;
 const branch=company=>{
  const profile=OBAL_BOOT.issuers?.[company];
  if(!profile)return null;
  const api=(action,body={})=>{
   if(co()!==company)throw Error('Cambió la sucursal. Abrí nuevamente el comprobante.');
   return obalApi('/api/fiscal/pv6','POST',{company,action,...body});
  };
  return {...profile,company,api,label:profile.point?String(profile.point).padStart(5,'0'):'pendiente',cuit:profile.issuer.replace(/^(..)(........)(.)$/,'$1-$2-$3')};
 };
 const fmt=d=>d?d.slice(6,8)+'/'+d.slice(4,6)+'/'+d.slice(0,4):'';
 const oldForm=fiscalForm,sales=views.sales;
 const on=(id,fn)=>{const el=document.getElementById(id);if(el)el.onclick=fn};
 const tax=d=>{const net=Math.round(d.total/1.21);return [money(net/100),money((d.total-net)/100)]};
 let busy=false;
 views.sales=function(){
  sales();
  const info=branch(co());
  const consult=document.querySelector('[onclick="demoCuit(this)"]');
  if(consult)consult.disabled=!info?.registry;
  if(!info?.enabled)return;
  const v=document.querySelector('form[onsubmit="checkout(event)"] [name=voucher]');
  if(!v)return;
  const box=v.closest('label');if(box)box.style.display='none';
  v.style.display='none';
  const hint=v.form.querySelector('[data-registry]')?.nextElementSibling;
  if(hint?.matches('.muted'))hint.textContent='El cobro guarda la venta sin emitir. Para facturar, abrí Comprobante después del cobro y confirmá la emisión en ARCA. IVA 21 %.';
 };
 views.fiscal=async function(){
  const info=branch(co());
  if(!info)return set(heading('FACTURACIÓN','Seleccioná una sucursal','Cada local tiene su propio emisor.'));
  const {company,name,cuit,label,api}=info;
  set(heading(esc(name),'Facturación y conexión','Punto de venta '+label+' · Web Services')+'<section id="pv-panel" class="card">Cargando…</section>');
  const panel=document.querySelector('#pv-panel');
  try{
   const {config,mode,pending}=await api('settings');
   if(!panel.isConnected||company!==co())return;
   const enabled=mode==='live'&&config?.enabled;
   info.enabled=!!enabled;
   OBAL_BOOT.issuers[company].enabled=!!enabled;
   panel.innerHTML=`<h3>${enabled?'Emisión real habilitada':'Emisión real bloqueada'}</h3>
   <p>CUIT ${cuit} · Responsable inscripto · IIBB ${esc(config?.iibb||info.iibb||'pendiente')} · ${esc(config?.address||info.address||'Domicilio pendiente')}</p>
   <p>El POS conserva el cobro por separado. Antes de solicitar un CAE se consulta el último número del tipo elegido. El sistema anterior conserva su propia numeración. Verificá que la venta no esté facturada allí.</p>
   <p>${mode==='off'?'Falta completar la conexión de producción con certificado y punto de venta exclusivo.':mode==='read'?'Solo consultas.':'Facturas A y B comunes por productos al 21 %, sin percepciones ni regímenes especiales. Notas de crédito totales desde el comprobante.'}</p>
   <div class="actions">${admin&&mode!=='off'?'<button id="pv-check">Consultar ARCA sin emitir</button>':''}
   ${enabled&&user.role==='Dirección'?'<button id="pv-stop">Suspender emisión</button>':''}</div>
   <p id="pv-result" role="status"></p>
   ${user.role==='Dirección'&&mode==='live'&&!enabled?`<form id="pv-config"><h3>Habilitación de producción</h3>
   <label>Inicio de actividades de ${esc(name)} <input type="date" name="start" required></label>
   ${company==='Villa Allende'?'<label>Domicilio comercial <input name="address" required minlength="6" maxlength="200"></label><label>Ingresos Brutos <input name="iibb" required maxlength="24"></label>':''}
   <p><label><input type="checkbox"  required> Confirmo el domicilio, el régimen común sin leyendas especiales ni percepciones y el uso exclusivo del ${label} en este ERP. Autorizo usar el certificado de ${esc(name)} para solicitar CAE reales.</label></p>
   <button class="primary">Verificar ARCA y habilitar emisión real</button></form>`:''}
   <h3>Buscar una venta</h3><form id="pv-find"><label>Número de venta <input name="sale" required placeholder="V-000123"></label><button>Ver comprobante</button></form><h3>Comprobantes pendientes</h3>${pending.map((j,i)=>`<p>${esc(j.sale)} · Tipo ${esc(j.type)} · N° ${esc(j.number)} · ${j.status==='rejected'?'Rechazado':'Resultado pendiente'} <button id="pv-row-${i}">Revisar</button></p>`).join('')||'Sin solicitudes pendientes.'}`;
   panel.querySelector('#pv-find').onsubmit=e=>{e.preventDefault();const raw=e.target.elements.sale.value.trim().toUpperCase().replace(/^V-/,'');if(!/^\d{1,12}$/.test(raw))return toast('Ingresá el número de venta.');fiscalForm('V-'+raw.padStart(6,'0'))};
   pending.forEach((j,i)=>on('pv-row-'+i,()=>fiscalForm(j.sale)));
   const run=async(action,body)=>{
    const output=panel.querySelector('#pv-result');output.textContent='Consultando…';
    try{
     const r=await api(action,body);
     if(action==='check')output.textContent='ARCA confirmó el '+label+'. Últimos números autorizados · Factura A '+r.last[1]+' · Factura B '+r.last[6]+' · NC A '+r.last[3]+' · NC B '+r.last[8]+'.';
     else await views.fiscal();
    }catch(e){output.textContent=e.message}
   };
   on('pv-check',()=>run('check'));
   on('pv-stop',()=>{if(confirm('¿Suspender nuevos envíos reales? Los envíos en curso pueden completarse.'))run('configure',{enabled:false})});
   const form=panel.querySelector('#pv-config');
   if(form)form.onsubmit=e=>{e.preventDefault();if(confirm('¿Habilitar facturación real de '+name+' en el '+label+'? Esta acción no emite comprobantes.'))run('configure',{enabled:true,start:form.elements.start.value,confirm:label,address:form.elements.address?.value,iibb:form.elements.iibb?.value})};
  }catch(e){panel.textContent=e.message}
 };
 fiscalForm=async function(id){
  const info=branch(co());
  if(!info)return toast('Seleccioná la sucursal de la venta.');
  if(!/^V-\d+$/.test(id))return oldForm(id);
  const {company,api,label,name}=info;
  if(busy)return;
  let result;
  try{await flushDatabase();result=await api('status',{saleId:id})}catch(e){toast(e.message);return}
  if(co()!==company)return;
  const {docs,draft,problem,enabled}=result;
  // Only return to the sandbox when there is no live attempt to recover.
  if(!enabled&&company==='Villa Allende'&&!docs.length){
   modal(esc(name)+' · '+esc(id),'<p>Emisión pendiente de habilitación para el CUIT '+info.cuit+'. El cobro queda registrado sin emitir una factura.</p><button id="local-ticket">Ticket no fiscal</button>');
   on('local-ticket',()=>{if(co()===company)printOperationalTicket(id)});
   return;
  }
  if(!enabled&&!docs.length&&db.sales.some(s=>s.id===id&&s.company===company&&!s.invoiceReference)){
   await oldForm(id);
   const detail=document.querySelector('#simulation-detail');
   if(detail&&co()===company&&currentSimulation?.sale.id===id){
    const ticket=document.createElement('button');
    ticket.textContent='Ticket no fiscal';
    ticket.onclick=()=>printOperationalTicket(id);
    detail.after(ticket);
   }
   return;
  }
  const inv=docs.find(d=>d.type===1||d.type===6),note=docs.find(d=>d!==inv);
  const canInvoice=enabled&&draft&&(!inv||inv.status==='rejected');
  const canCredit=enabled&&admin&&inv?.status==='authorized'&&(!note||note.status==='rejected');
  const s=db.sales.find(x=>x.id===id&&x.company===company);
  if(inv?.status==='authorized'&&s){s.invoiceReference=inv.reference;s.documentStatus='invoiced';if(note?.status==='authorized')s.creditReference=note.reference}
  modal(esc(name)+' · '+esc(id)+' · '+label,`
  ${draft?`<h2>Factura ${draft.letter} · ${money(draft.total/100)}</h2><p>${esc(s?.fiscal?.registry?.name||s?.client)} · ${esc(draft.condition)} ${esc(draft.cuit)}</p><p>Neto ${tax(draft)[0]} · IVA 21 % ${tax(draft)[1]}</p>`:''}
  ${problem?'<p>'+esc(problem)+'</p>':''}
  ${docs.map((d,i)=>`<section class="card"><b>${esc(d.reference||('Tipo '+d.type+' · '+label+'-'+d.number))}</b> · ${money(d.total/100)}
  <p>${d.status==='authorized'?'Autorizado por ARCA · CAE '+esc(d.cae)+' · Vence '+fmt(d.expires):d.status==='rejected'?'Rechazado':'Resultado pendiente. No repitas la venta ni factures por otro sistema.'}</p>
  <p>${esc(d.message)}</p>
  ${d.status==='authorized'?`<button id="pv-print-${i}">Imprimir / PDF</button>`:d.status==='rejected'?'':`<button id="pv-query-${i}">Consultar sin reenviar</button>`}</section>`).join('')}
  ${!enabled?'<p class="notice">Emisión real deshabilitada. Dirección puede revisar Facturación y conexión.</p>':''}
  ${canInvoice?'<button class="primary" id="pv-send">Emitir factura real en ARCA</button>':''}
  ${canCredit?'<p>La nota de crédito anula el importe fiscal completo. La devolución de dinero y mercadería se registra por separado.</p><input maxlength="180" id="pv-reason" placeholder="Motivo de la nota de crédito"><button id="pv-credit">Emitir nota de crédito total</button>':''}
  <p id="pv-message" role="alert"></p><div class="actions"><button id="pv-refresh">Actualizar</button>${s?'<button id="pv-ticket">Ticket no fiscal</button>':''}</div>`);
  on('pv-ticket',()=>printOperationalTicket(id));on('pv-refresh',()=>fiscalForm(id));
  const send=async(action,body)=>{
   if(busy||co()!==company)return;
   const out=document.getElementById('pv-message');busy=true;
   out.textContent='Consultando ARCA. No cierres la ventana ni repitas la operación.';
   try{
    const r=await api(action,{saleId:id,...body});
    if(r.review){
     out.textContent='Coincidencia posible · '+r.reference+' · CAE '+r.cae+'. Verificá el origen en ambos sistemas.';
     if(admin&&confirm('¿Comprobaste en ambos sistemas que el CAE '+r.cae+' corresponde exactamente a '+id+' y no a otra venta? Al aceptar se vincula sin emitir.'))await api('query',{saleId:id,...body,verified:r.cae});
     else return;
    }
   }catch(e){out.textContent=e.message+' Actualizá el estado antes de volver a intentar.';return}
   finally{busy=false}
   if(out.isConnected)await fiscalForm(id);
  };
  const issue=(action,d,reason='')=>{
   if(action==='credit'&&reason.trim().length<5)return toast('Indicá el motivo de la nota de crédito.');
   if(!confirm('¿Emitir '+(action==='credit'?'NOTA DE CRÉDITO TOTAL':'FACTURA')+' '+d.letter+' REAL por '+money(d.total/100)+' en ARCA?\n'+name+' · '+label+' · '+id+'\n'+d.condition+' '+d.cuit+'\nConfirmá que esta operación no se facturó en el otro sistema.'))return;
   send(action,{confirm:'EMITIR '+label,total:d.total,cuit:d.cuit,condition:d.condition,letter:d.letter,reason,requestId:crypto.randomUUID()});
  };
  on('pv-send',()=>issue('invoice',draft));
  on('pv-credit',()=>issue('credit',inv,document.getElementById('pv-reason').value));
  docs.forEach((d,i)=>{on('pv-query-'+i,()=>send('query',{jobId:d.id}));on('pv-print-'+i,()=>print(d,info))});
 };
 function print(d,info){
  const win=window.open('','_blank');if(!win)return toast('Permití ventanas emergentes para imprimir.');
  const a=d.letter==='A',rate=a?1.21:1;
  win.opener=null;
  win.document.write(`<!doctype html><html lang="es"><meta charset="utf-8"><title>${esc(d.reference)}</title>
  <style>body{font:14px Arial;color:#162c3e;margin:3em}header,footer{display:flex;justify-content:space-between;gap:2em}table{border-collapse:collapse;width:100%;margin:25px 0}td,th{padding:9px;text-align:right;border-bottom:1px solid #ddd}th:first-child,td:first-child{text-align:left}footer{margin-top:30px;break-inside:avoid}img{width:38mm;height:38mm}h3{text-align:right}small{font-size:12px}</style>
  <center>ORIGINAL</center><header><div><h1>${esc(info.name)}</h1>${esc(d.location)}<p>IVA Responsable Inscripto</p>CUIT ${info.cuit} · IIBB ${esc(d.registration)}<p>Inicio de actividades ${esc(d.start.split('-').reverse().join('/'))}</p></div>
  <div><h2>${d.related?'Nota de crédito':'Factura'} ${d.letter}</h2>Código ${String(d.type).padStart(3,'0')}<h2>${info.label}-${String(d.number).padStart(8,'0')}</h2>Fecha ${fmt(d.date)}</div></header>
  <hr><p>Receptor · ${esc(d.customer)} ${d.cuit?' · CUIT '+esc(d.cuit):''} · ${esc(d.condition)}</p><p>${esc(d.address)} · Venta de contado en pesos argentinos</p>
  ${d.related?'<p>Comprobante asociado · '+esc(d.related)+' · '+esc(d.reason)+'</p>':''}
  <table><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio unitario</th><th>Subtotal</th></tr></thead><tbody>${d.lines.map(l=>`<tr><td>${esc(l.name)}</td><td>${num(l.qty)}</td><td>${money(l.price/rate)}</td><td>${money(l.qty*l.price/rate)}</td></tr>`).join('')}</tbody></table>
  ${a?'<h3>Neto gravado '+tax(d)[0]+' · IVA 21 % '+tax(d)[1]+'</h3>':'<p>Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)</p>IVA contenido '+tax(d)[1]+' · Otros impuestos nacionales indirectos $0,00'}
  <h3>Total ${money(d.total/100)}</h3>
  ${d.condition==='Monotributo'?'<small>El crédito fiscal discriminado en el presente comprobante sólo podrá ser computado a efectos del Régimen de Sostenimiento e Inclusión Fiscal para Pequeños Contribuyentes de la Ley N° 27.618.</small>':''}
  <footer><img src="${d.qr}" alt="QR ARCA"><div><h3>CAE ${esc(d.cae)}</h3>Vencimiento del CAE ${fmt(d.expires)}</div></footer></html>`);
  win.document.close();win.document.images[0].decode().then(()=>win.print()).catch(()=>toast('No se pudo cargar el QR.'));
 }
})();
