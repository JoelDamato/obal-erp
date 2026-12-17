// Shared thermal layout. Only the authorized document supplies tax data and the ARCA QR.
function ticketHTML({sale,info,fiscal:d,simulation:sim,copy=false}){
 const company=info.company, lines=d?.lines||sale?.lines||[];
 const brand=`<svg viewBox="0 0 300 79" width="218" role="img" aria-label="OBAL Descartables">
 <g fill="black"><path d="M114 4C56 17 -12 65 72 56C12 56 62 22 114 4M47 22L4 63L51 65L15 60Z"/>
 <g transform="translate(72 0) skewX(-11)"><text x="0" y="53" textLength="223" lengthAdjust="spacingAndGlyphs" font-family="Arial,sans-serif" font-weight="1000" stroke="black" stroke-width="2" font-size="52">OBAL</text></g>
 <text x="73" y="73" font-size="16" font-family="Arial,sans-serif" font-weight="bold" textLength="211" lengthAdjust="spacingAndGlyphs">DESCARTABLES</text></g></svg>`;
 const date=v=>/^\d{8}$/.test(v)?v.slice(6)+'/'+v.slice(4,6)+'/'+v.slice(0,4):v;
 const join=(...values)=>values.filter(Boolean).map(esc).join(' · ');
 const row=(name,value)=>`<div class="row"><span>${esc(name)}</span><b>${esc(value)}</b></div>`;
 const issuer=String(info.issuer||'').replace(/^(..)(........)(.)$/,'$1-$2-$3');
 const title=d?(d.related?'Nota de crédito ':'Factura ')+d.letter:sim?sim.kind+(sim.pointOfSale?' · PV '+sim.pointOfSale:''):copy?'Copia de ensayo':'Ticket no fiscal';
 const ref=d?info.label+'-'+String(d.number).padStart(8,'0'):sim?.reference||sale.id;
 const a=d?.letter==='A', rate=a?1.21:1;
 const net=d?Math.round(d.total/1.21):0;
 const total=d?d.total/100:sim?sim.amount:sale.total;
 const items=lines.map((l,i)=>{
  const original=sale?.lines?.[i],p=original&&pby(original.id);
  const code=l.code||original?.code||(p&&(!d||p.name===l.name)?p.code:'');
  const qty=l.qty??l.units;
  return `<tbody><tr><th colspan="3">${code?'<span>'+esc(code)+'</span> ':''}${esc(l.name||p?.name||l.id)}</th></tr>
   <tr><td>${num(qty)}</td><td>${money(l.price/rate)}</td><td>${money(qty*l.price/rate)}</td></tr></tbody>`;
 }).join('');
 const client=d||sim||{customer:sale.client,condition:sale.fiscal?.condition,cuit:sale.fiscal?.cuit};
 const related=d?.related||sim?.original;
 const address=d?.location||info.address;
 const registration=d?.registration||info.iibb;
 return `<!doctype html><html lang="es"><meta charset="utf-8"><title>${join(title,ref)}</title>
 <style>
 @page{margin:4mm}*{box-sizing:border-box}body{font:12px/1.32 Arial,sans-serif;color:#000;width:100%;max-width:71mm;margin:12px auto;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
 header,h1,footer,.warning,.notice{text-align:center}header svg{display:block;max-width:90%;margin:0 auto 6px}header strong{font-size:14px}
 h1{font-size:18px;text-transform:${sim?"none":"uppercase"};margin:0;line-height:1.2}.warning{padding:4px;border:2px solid;font-weight:bold}
 section,footer,table{border-top:1px dashed;margin-top:6px;padding-top:5px}section,footer,tbody,header{break-inside:avoid}
 .row{display:flex;gap:5px;justify-content:space-between}.row b{text-align:right}.total{font-size:17px;border-top:1px solid;padding-top:4px;margin-top:4px;font-weight:bold}
 table{width:100%;border-collapse:collapse;font:inherit}td,th{padding:2px 0;text-align:right}th:first-child,td:first-child{text-align:left}
 tbody th{font-weight:bold;padding-top:5px;text-transform:uppercase}tbody th span{font-weight:400;margin-right:5px}thead{border-bottom:1px solid}td{padding-bottom:3px}
 footer img{width:39mm;display:block;margin:auto}small,.fine{font-size:11px}button{margin-top:14px;width:100%;padding:10px;font-weight:bold}
 @media print{body{margin:0 auto}button{display:none}}
 </style><header>${brand}<strong>${esc(info.name||company)}</strong><br>${issuer?'CUIT '+esc(issuer):''}
 ${address?'<br>'+esc(address):''}<br>Tel. 351-6616650
 ${registration?'<br>IIBB '+esc(registration):''}
 ${d?.start?'<br>Inicio de actividades '+esc(d.start.split('-').reverse().join('/')):''}
 <br>IVA Responsable Inscripto</header>
 <section>${d?'<div class="notice">ORIGINAL · Cód. '+esc(String(d.type).padStart(3,'0'))+'</div>':''}
 <h1>${esc(title)}</h1>
 ${d?'':sim||copy?'<div class="warning">SIMULACIÓN SIN VALIDEZ FISCAL · SIN CAE</div>':'<div class="warning">NO VÁLIDA COMO FACTURA</div>'}
 ${row(ref,d?date(d.date):sim?.at||sale.date||'')}
 ${d&&sale?.date?row('Venta',sale.date):''}
 ${sale?.user?row('Vendedor',sale.user):''}
 ${sale?.terminal?row('Caja',terminalLabel(sale.terminal)):''}</section>
 <section><b>${esc(client.customer||sale?.client||'Consumidor final')}</b>
 ${client.cuit?'<br>CUIT '+esc(client.cuit):''}
 ${client.condition&&client.condition!==client.customer?'<br>'+esc(client.condition):''}
 ${client.address?'<br>'+esc(client.address):''}<br>${join('Contado',sale?.payment,'Pesos argentinos')}
 ${related?'<br>Comprobante asociado '+join(related,client.reason):''}</section>
 ${sim?.original?'':`<table><thead><tr><th>Cant.</th><th>P. unitario</th><th>Importe</th></tr></thead>${items}</table>`}
 <section>${a?row('Neto gravado',money(net/100))+row('IVA 21%',money((d.total-net)/100)):''}
 ${sim?.tax?.complete?sim.tax.groups.map(g=>row('Neto',money(g.net))+row('IVA de referencia '+num(g.rate)+'%',money(g.vat))).join(''):''}
 <div class="total">${row(related?'TOTAL CRÉDITO':'TOTAL',money(total))}</div>
 ${sale?.advanceApplied&&!related?row('Seña aplicada',money(sale.advanceApplied))+row('Cobrado ahora',money(sale.collectedNow??sale.total-sale.advanceApplied)):''}
 ${d&&!a?'<div class="fine">Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)'+row('IVA contenido',money((d.total-net)/100))+row('Otros impuestos nacionales indirectos',money(0))+'</div>':''}
 ${d?.condition==='Monotributo'?'<small>El crédito fiscal discriminado en el presente comprobante sólo podrá ser computado a efectos del Régimen de Sostenimiento e Inclusión Fiscal para Pequeños Contribuyentes de la Ley N° 27.618.</small>':''}</section>
 ${d?`<footer><b>CAE ${esc(d.cae)}</b><br>Vencimiento del CAE ${esc(date(d.expires))}<img src="${esc(d.qr)}" alt="QR ARCA"></footer>`:
 `<footer>${join(sim?sale.id:'',sale.invoiceReference)}<div>${sim||copy?'SIN VALIDEZ FISCAL':'NO VÁLIDA COMO FACTURA'}</div></footer>`}
 <button ${d?'disabled':''} onclick="window.print()">${sim||d?'Imprimir / guardar PDF':'Imprimir ticket'}</button></html>`;
}
function openTicket({sale,info,fiscal,simulation,copy}){
 const company=info?.company||sale?.company;
 if(!company||company!==co()||sale&&sale.company!==company)return toast('Seleccioná la sucursal del comprobante.');
 if(fiscal&&(fiscal.status!=='authorized'||!fiscal.cae||!fiscal.qr))return toast('Falta la autorización o el QR de ARCA.');
 const html=ticketHTML({sale,info:info||{...window.OBAL_BOOT?.issuers?.[company],company},fiscal,simulation,copy});
 const win=window.open('','_blank');
 if(!win)return toast('Habilitá las ventanas de impresión. No vuelvas a cobrar.');
 win.opener=null;win.document.write(html);win.document.close();
 if(fiscal)win.document.images[0].decode().then(()=>{
  win.document.querySelector('button').disabled=false;win.print();
 }).catch(()=>toast('No se pudo cargar el QR. Volvé a abrir el comprobante.'));
}
