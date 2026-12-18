// Shared thermal layout. Only the authorized document supplies tax data and the ARCA QR.
function ticketHTML({sale,info,fiscal:d,simulation:sim,copy=false}){
 const company=info.company, lines=d?.lines||sale?.lines||[];
 const brand=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 214 120" width="218" role="img" aria-label="OBAL Embalajes &amp; Descartables">
<title>OBAL Embalajes &amp; Descartables</title>
<g class="obal-ink" color="#f58626" fill="currentColor" fill-rule="evenodd">
<path stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" fill="none" d="M26 19.5L34.7 23.4C43 8.5 48.5 1 56.4 1C67 1 76.6 16.1 86.6 32L73.7 39.2C67 28.3 61.4 15.8 56.8 15.8C53 15.8 49.8 22.1 46.1 30.5L55 35.4L31.6 41.8ZM18.5 60.8L30 67.4C23 78.4 14.6 89.4 17.5 92.6C19.5 95.3 28.4 95 35.5 95L35.8 84.7L52.8 101.4L35 116.7V107C14.6 107 1 107 1 95.4C1 86.5 10.5 73.8 18.5 60.8Z"/>
<path d="M45.5 69.4C45.5 56.8 54.3 47.9 67.8 47.9C81.3 47.9 90.1 56.8 90.1 69.4C90.1 82.3 81.3 90.9 67.8 90.9C54.3 90.9 45.5 82.3 45.5 69.4ZM55.9 69.4C55.9 78.1 60.7 83.2 67.8 83.2C75 83.2 79.8 78.1 79.8 69.4C79.8 61.1 75 55.8 67.8 55.8C60.7 55.8 55.9 61.1 55.9 69.4Z"/>
<path d="M98 49H116C125.6 49 130.8 52.6 130.8 59.5C130.8 63.6 128.6 66.4 125.2 68.1C130.1 69.4 133 73 133 78.3C133 85.8 127.3 90 117.4 90H98ZM108 56.6V65.1H115C123 65.1 123 56.6 115 56.6ZM108 72.4V82.4H116.2C125.1 82.4 125.1 72.4 116.2 72.4Z"/>
<path d="M135.2 90L151.8 49H161.4L178.8 90H168L164.7 81.1H148.2L145 90ZM151.1 73.7H161.9L156.4 59.5ZM184 49H194V82.2H212V90H184Z"/>
</g>
<g fill="#000" fill-rule="evenodd" transform="translate(61 95.5) scale(0.9500 1)">
<path transform="translate(0 0)" d="M0 0H5.5V1.55H1.95V2.7H5.2V4.1H1.95V5.45H5.6V7H0Z"/>
<path transform="translate(6.19 0)" d="M0 0H2.8L4 4.35L5.2 0H8V7H6.2V2.2L4.9 7H3.1L1.8 2.2V7H0Z"/>
<path transform="translate(14.78 0)" d="M0 0H3.7Q6 0 6 1.85Q6 3 4.95 3.3Q6.3 3.6 6.3 5Q6.3 7 3.9 7H0ZM2 1.45V2.75H3.25C4.35 2.75 4.35 1.45 3.25 1.45ZM2 4.1V5.55H3.4C4.6 5.55 4.6 4.1 3.4 4.1Z"/>
<path transform="translate(21.67 0)" d="M0 7L2.55 0H4.95L7.5 7H5.3L4.9 5.7H2.5L2.1 7ZM2.95 4.25H4.45L3.7 1.8Z"/>
<path transform="translate(29.76 0)" d="M0 0H2.1V5.3H5.45V7H0Z"/>
<path transform="translate(35.8 0)" d="M0 7L2.55 0H4.95L7.5 7H5.3L4.9 5.7H2.5L2.1 7ZM2.95 4.25H4.45L3.7 1.8Z"/>
<path transform="translate(43.89 0)" d="M2.9 0H5V4.4Q5 7.1 2.45 7.1Q0 7.1 0 4.6L1.8 4.35C1.8 6 2.9 6 2.9 4.5Z"/>
<path transform="translate(49.48 0)" d="M0 0H5.5V1.55H1.95V2.7H5.2V4.1H1.95V5.45H5.6V7H0Z"/>
<path transform="translate(55.67 0)" d="M5.95 2L4 2.1C3.9 1 2 1 2 1.8C2 2.75 6.15 2.1 6.15 4.9C6.15 7.8 .15 8.1 0 4.8L2 4.65C2.15 6.1 4 6 4 5.1C4 4.1 .12 4.7 .12 2C.12 -.7 5.7 -1 5.95 2Z"/>

<path transform="translate(65.01 0)" d="M6.8 3.6L6.1 5L7.3 5.9L6.05 7.2L4.95 6.4C1.55 8.5 -2.25 5.65 1.65 3.05C-1.45 -.85 8.35 -1.2 4.15 3.05L4.95 3.85L5.25 3.15ZM2.7 4C1.1 5 2.45 6.25 3.75 5.15ZM3 2.15C4.85 .7 1.35 .65 3 2.15Z"/>

<path transform="translate(75.5 0)" d="M0 0H3.05C7.6 0 7.6 7 3.05 7H0ZM2.1 1.6V5.4H2.8C4.85 5.4 4.85 1.6 2.8 1.6Z"/>
<path transform="translate(82.59 0)" d="M0 0H5.5V1.55H1.95V2.7H5.2V4.1H1.95V5.45H5.6V7H0Z"/>
<path transform="translate(88.78 0)" d="M5.95 2L4 2.1C3.9 1 2 1 2 1.8C2 2.75 6.15 2.1 6.15 4.9C6.15 7.8 .15 8.1 0 4.8L2 4.65C2.15 6.1 4 6 4 5.1C4 4.1 .12 4.7 .12 2C.12 -.7 5.7 -1 5.95 2Z"/>
<path transform="translate(95.52 0)" d="M6.7 2.2L4.8 2.7C4.4 1 2.1 1.1 2.1 3.5C2.1 6 4.5 6 4.85 4.15L6.8 4.7C6.2 8.3 0 8 0 3.5C0 -.9 6 -.95 6.7 2.2Z"/>
<path transform="translate(102.91 0)" d="M0 7L2.55 0H4.95L7.5 7H5.3L4.9 5.7H2.5L2.1 7ZM2.95 4.25H4.45L3.7 1.8Z"/>
<path transform="translate(111 0)" d="M0 0H3.8C6.8 0 6.9 3.4 4.75 3.95Q5.4 4.15 5.85 5.05L6.9 7H4.55L3.25 4.75Q3 4.3 2.1 4.3V7H0ZM2.1 1.45V2.9H3.25C4.55 2.9 4.55 1.45 3.25 1.45Z"/>
<path transform="translate(118.49 0)" d="M0 0H6.5V1.7H4.3V7H2.2V1.7H0Z"/>
<path transform="translate(125.58 0)" d="M0 7L2.55 0H4.95L7.5 7H5.3L4.9 5.7H2.5L2.1 7ZM2.95 4.25H4.45L3.7 1.8Z"/>
<path transform="translate(133.67 0)" d="M0 0H3.7Q6 0 6 1.85Q6 3 4.95 3.3Q6.3 3.6 6.3 5Q6.3 7 3.9 7H0ZM2 1.45V2.75H3.25C4.35 2.75 4.35 1.45 3.25 1.45ZM2 4.1V5.55H3.4C4.6 5.55 4.6 4.1 3.4 4.1Z"/>
<path transform="translate(140.56 0)" d="M0 0H2.1V5.3H5.45V7H0Z"/>
<path transform="translate(146.6 0)" d="M0 0H5.5V1.55H1.95V2.7H5.2V4.1H1.95V5.45H5.6V7H0Z"/>
<path transform="translate(152.79 0)" d="M5.95 2L4 2.1C3.9 1 2 1 2 1.8C2 2.75 6.15 2.1 6.15 4.9C6.15 7.8 .15 8.1 0 4.8L2 4.65C2.15 6.1 4 6 4 5.1C4 4.1 .12 4.7 .12 2C.12 -.7 5.7 -1 5.95 2Z"/>
</g></svg>`;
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
  const code=String(l.code??original?.code??(p&&(!d||p.name===l.name)?p.code:'')??'').trim().slice(-5);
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
 @page{margin:4mm}*{box-sizing:border-box}body{font:12px/1.48 Arial,sans-serif;color:#000;width:100%;max-width:71mm;margin:12px auto;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
 header,h1,footer,.warning,.notice{text-align:center}header svg{display:block;max-width:90%;margin:3mm auto 4mm}header strong{font-size:14px}
 h1{font-size:18px;text-transform:${sim?"none":"uppercase"};margin:6px 0 9px;line-height:1.25}.warning{margin:6px 0 10px;padding:6px;border:2px solid;font-weight:bold}
 section,footer,table{border-top:1px dashed;margin-top:12px;padding-top:10px}section,footer,tbody,header{break-inside:avoid}
 .row{display:flex;margin:3px 0;gap:10px;justify-content:space-between}.row b{text-align:right}.total{font-size:17px;border-top:1px solid;padding:7px 0;margin-top:10px;font-weight:bold}
 table{width:100%;border-collapse:collapse;font:inherit}td,th{padding:5px 0;text-align:right}th:first-child,td:first-child{text-align:left}
 tbody th{font-weight:bold;padding:9px 0 2px;text-transform:uppercase}tbody th span{font-weight:400;margin-right:5px}thead{border-bottom:1px solid}td{padding:3px 0 8px}tbody+tbody{border-top:1px dotted #777}.fine{margin-top:8px}footer{padding-bottom:4mm}
 footer img{width:39mm;display:block;margin:8px auto 0}small,.fine{font-size:11px}button{margin-top:14px;width:100%;padding:10px;font-weight:bold}
 @media print{.obal-ink{color:#000}body{margin:0 auto}button{display:none}}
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
