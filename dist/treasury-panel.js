// Panel mensual de tesorería (pedido de Javier, 09/12/2026).
// Proyectado vs real por cuenta (caja OBAL, caja DEMO, Bancor, Santander, Supervielle, Mercado Pago),
// saldo inicial arrastrado del mes anterior y vencimientos. Sólo Dirección y Administración.
// Las acciones se ejecutan también en el servidor (command-engine): sin DOM obligatorio.
const TP_ACCOUNTS=[
 {key:'OBAL|Efectivo',unit:'OBAL',account:'Efectivo',label:'Caja OBAL'},
 {key:'DEMO|Efectivo',unit:'DEMO',account:'Efectivo',label:'Caja DEMO'},
 {key:'OBAL|Bancor',unit:'OBAL',account:'Bancor',label:'Bancor'},
 {key:'OBAL|Santander',unit:'OBAL',account:'Santander',label:'Santander'},
 {key:'OBAL|Supervielle',unit:'OBAL',account:'Supervielle',label:'Supervielle'},
 {key:'OBAL|Mercado Pago',unit:'OBAL',account:'Mercado Pago',label:'Mercado Pago'}
];
const TP_METHODS=['Transferencia','QR','Tarjeta de débito','Tarjeta de crédito','Efectivo'];
const TP_DEDUCTIONS=[['discounts','Descuentos'],['commissions','Comisiones'],['taxes','Impuestos'],['vat','IVA']];
const TP_CATEGORIES={Ingreso:['Ventas','Cobros de clientes','Otros ingresos'],Egreso:['Cheques','Impuestos','Servicios','Sueldos y cargas sociales','Proveedores','Alquiler','Gastos varios']};
let tpTab=(()=>{try{return sessionStorage.getItem('obal-treasury-tab')||'panel'}catch{return 'panel'}})();
let tpMonth=null,tpUnit='Todas',tpCategory='Todas',tpViewBy='caja',tpFlowMode='ambos';

function tpRole(){return !!user&&['Dirección','Administración'].includes(user.role)}
function tpCurrentMonth(){return tpMonth||opToday().slice(0,7)}
function tpValidMonth(m){return /^\d{4}-(0[1-9]|1[0-2])$/.test(m||'')}
function tpValidDate(d){return /^\d{4}-\d{2}-\d{2}$/.test(d||'')&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d}
function tpShiftMonth(m,delta){const [y,mo]=m.split('-').map(Number);const d=new Date(Date.UTC(y,mo-1+delta,1));return d.toISOString().slice(0,7)}
function tpMonthLabel(m){const [y,mo]=m.split('-').map(Number);return new Date(Date.UTC(y,mo-1,15)).toLocaleDateString('es-AR',{month:'long',year:'numeric',timeZone:'UTC'})}
function tpAccount(unit,account){return TP_ACCOUNTS.find(a=>a.unit===unit&&a.account===account)}
function tpEntries(){return (db.treasuryEntries||[]).filter(x=>x.company===co())}
function tpOpening(month){return (db.treasuryOpenings||[]).find(x=>x.company===co()&&x.month===month)}
function tpAmount(n){return Math.round(Number(n)*100)/100}
// Fecha del día en Argentina para un instante ISO (debitedAt se guarda en UTC: un débito a las 22 h no es del día siguiente).
const tpArgentinaDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'});
function tpLocalDate(iso){const d=new Date(iso||'');return Number.isFinite(d.getTime())?tpArgentinaDate.format(d):null}
const TP_OTHER_KEY='OBAL|Sin cuenta';
// Extraordinarios (aguinaldo, etc.): no se replican al copiar el mes.
function tpExtraordinary(r){return !!r.extraordinary||/aguinaldo|\bsac\b/i.test(r.concept||'')}

// Cheques emitidos desde «Pagar proveedor» entran solos: no se cargan dos veces.
function tpChequeRows(month){return tpAllChequeRows().filter(r=>r.month===month)}
function tpAllChequeRows(){
 return (db.cheques||[]).filter(c=>c.company===co()&&!c.exampleBatch&&!String(c.id).startsWith('CH-EJ-')&&['Pendiente','Debitado'].includes(c.state)).map(c=>{
  const bankName=(db.bankAccounts||[]).find(b=>b.id===c.bank)?.name||'';
  const account=/santander/i.test(bankName)?'Santander':/supervielle/i.test(bankName)?'Supervielle':/mercado/i.test(bankName)?'Mercado Pago':/bancor|córdoba|cordoba/i.test(bankName)?'Bancor':null;
  const realDate=c.state==='Debitado'?(tpLocalDate(c.debitedAt)||c.due):null;
  return {id:c.id,fromCheque:true,company:c.company,month:(realDate||c.due).slice(0,7),date:c.due,kind:'Egreso',unit:'OBAL',account:account||'Sin cuenta',category:'Cheques',concept:'Cheque '+(c.reference||'')+' · '+(c.supplier||''),projected:c.amount,real:c.state==='Debitado'?c.amount:null,realDate,state:c.state==='Debitado'?'Realizado':'Proyectado',opMonth:c.due.slice(0,7)};
 });
}
// Mes de la operación (pedido de Javier, 10/12): la compra del 30 pagada el 2, la venta del 31 acreditada el 1, el sueldo pagado al mes siguiente.
// Los saldos siguen por mes de caja; esto sólo cambia qué movimientos se listan.
function tpOpMonth(r){return r.opMonth||r.date.slice(0,7)}
function tpOpRows(month){return [...tpEntries().filter(x=>x.state!=='Anulado'&&tpOpMonth(x)===month),...tpAllChequeRows().filter(r=>tpOpMonth(r)===month)]}
function tpRows(month){return [...tpEntries().filter(x=>x.month===month&&x.state!=='Anulado'),...tpChequeRows(month)]}
function tpKey(r){return r.unit+'|'+r.account}
// Cobros: se guarda el bruto y aparte descuentos, comisiones, impuestos e IVA (pedido de Javier y Andre, 09/12).
// En el panel el bruto cuenta como ingreso y lo descontado como egreso de la misma cuenta.
function tpDeducted(r){return r.kind==='Ingreso'&&r.state==='Realizado'&&r.deductions?tpAmount(TP_DEDUCTIONS.reduce((n,[k])=>n+(Number(r.deductions[k])||0),0)):0}
function tpExpectedNet(r){return tpAmount((r.real||0)-tpDeducted(r))}
// Pedido de Javier (cuestionario, P9): el saldo del banco muestra sólo lo acreditado de verdad.
// Un cobro en banco/billetera sin acreditación registrada queda «por acreditar» (no suma al saldo hoy, sí al estimado).
function tpIsBankCollection(r){return r.kind==='Ingreso'&&r.state==='Realizado'&&r.account!=='Efectivo'&&!r.fromCheque}
function tpCashEffect(r){if(r.kind!=='Ingreso')return -(r.real||0);if(tpIsBankCollection(r))return r.accreditation?tpAmount(r.accreditation.amount):0;return tpAmount((r.real||0)-tpDeducted(r))}

// Saldo inicial: el guardado del mes o, si no hay, el cierre real del mes anterior (arrastre).
// El arrastre recorre mes a mes desde el primer dato: un mes sin movimientos no corta la cadena.
function tpFirstDataMonth(){
 // El primer dato es el primer saldo inicial o movimiento del panel; los cheques viejos solos no arrancan la cadena.
 const months=[...(db.treasuryOpenings||[]).filter(x=>x.company===co()).map(x=>x.month),...tpEntries().map(x=>x.month)].filter(tpValidMonth).sort();
 return months[0]||null;
}
function tpOpeningBalances(month){
 const saved=tpOpening(month);if(saved)return {balances:saved.balances,source:'saved',record:saved};
 const first=tpFirstDataMonth(),zero=Object.fromEntries(TP_ACCOUNTS.map(a=>[a.key,0]));
 if(!first||first>=month)return {balances:zero,source:'empty'};
 let m=first<tpShiftMonth(month,-120)?tpShiftMonth(month,-120):first,bal=zero,from='empty';
 // One transient index per calculation. Preserve entries before cheques and round each row.
 const byMonth=new Map();
 for(const row of [...tpEntries(),...tpAllChequeRows()]){
  if(row.state!=='Realizado'||row.month<m||row.month>=month)continue;
  if(!byMonth.has(row.month))byMonth.set(row.month,[]);
  byMonth.get(row.month).push(row);
 }
 for(;m<month;m=tpShiftMonth(m,1)){const o=tpOpening(m);if(o){bal=o.balances;from='saved'}bal=tpClose(m,bal,byMonth.get(m)||[])}
 return {balances:bal,source:'carried',from};
}
function tpClose(month,opening,rows=tpRows(month)){const out={...opening};for(const r of rows){if(r.state!=='Realizado')continue;const k=tpKey(r);out[k]=tpAmount((out[k]||0)+tpCashEffect(r))}return out}

function tpSummary(month){
 const opening=tpOpeningBalances(month),rows=tpRows(month).filter(r=>tpUnit==='Todas'||r.unit===tpUnit);
 const accounts=TP_ACCOUNTS.filter(a=>tpUnit==='Todas'||a.unit===tpUnit);
 const per=Object.fromEntries(accounts.map(a=>[a.key,{opening:opening.balances[a.key]||0,inReal:0,outReal:0,inPending:0,outPending:0}]));
 const known=new Set(TP_ACCOUNTS.map(a=>a.key));
 const other={opening:tpAmount(Object.entries(opening.balances||{}).filter(([k])=>!known.has(k)&&(tpUnit==='Todas'||k.startsWith(tpUnit+'|'))).reduce((n,[,v])=>n+(Number(v)||0),0)),inReal:0,outReal:0,inPending:0,outPending:0};
 let inProjected=0,outProjected=0;
 for(const r of rows){
  if(r.kind==='Ingreso')inProjected+=r.projected;else outProjected+=r.projected;
  const p=per[tpKey(r)]||other;
  if(r.state==='Realizado'){if(tpIsBankCollection(r)){if(r.accreditation)p.inReal+=tpAmount(r.accreditation.amount);else p.inPending+=tpExpectedNet(r)}else if(r.kind==='Ingreso'){p.inReal+=r.real;p.outReal+=tpDeducted(r)}else p.outReal+=r.real}
  else{if(r.kind==='Ingreso')p.inPending+=r.projected;else p.outPending+=r.projected}
 }
 const all=[...Object.values(per),other],sum=k=>tpAmount(all.reduce((n,p)=>n+p[k],0));
 const openingTotal=sum('opening'),real=tpAmount(sum('inReal')-sum('outReal')),pending=tpAmount(sum('inPending')-sum('outPending'));
 return {opening,accounts,per,other,inProjected:tpAmount(inProjected),outProjected:tpAmount(outProjected),netProjected:tpAmount(inProjected-outProjected),openingTotal,today:tpAmount(openingTotal+real),close:tpAmount(openingTotal+real+pending),rows};
}
function tpDueLabel(d){const today=opToday();if(d<today)return 'Vencido';if(d===today)return 'Hoy';return (Date.parse(d+'T12:00:00Z')-Date.parse(today+'T12:00:00Z'))<=7*86400000?'Próximos 7 días':'Programado'}

function tpPanel(){
 const month=tpCurrentMonth(),s=tpSummary(month);
 const accountName=r=>tpAccount(r.unit,r.account)?.label||r.account;
 const pending=s.rows.filter(r=>r.state==='Proyectado'&&r.kind==='Egreso').sort((a,b)=>a.date.localeCompare(b.date));
 const pendingIn=s.rows.filter(r=>r.state==='Proyectado'&&r.kind==='Ingreso').sort((a,b)=>a.date.localeCompare(b.date));
 const byOp=tpViewBy==='operacion',listed=(byOp?tpOpRows(month):s.rows).filter(r=>(tpUnit==='Todas'||r.unit===tpUnit)&&(tpCategory==='Todas'||r.category===tpCategory)).sort((a,b)=>a.date.localeCompare(b.date)||a.kind.localeCompare(b.kind));
 const actions=r=>r.fromCheque?'<small>Desde cheques de proveedores</small>':r.state==='Proyectado'?`<button onclick="tpConfirmForm('${r.id}')">${r.kind==='Ingreso'?'Marcar cobrado':'Marcar pagado'}</button><button onclick="tpEntryForm('${r.id}')">Editar</button><button onclick="tpChangeForm('${r.id}','annul')">Anular</button>`:`<button onclick="tpChangeForm('${r.id}','reopen')">Deshacer</button>`;
 const sourceNote={saved:'Saldo inicial cargado para este mes.',carried:'Arrastre automático: cierre real del mes anterior. Confirmalo o corregilo con «Saldo inicial».',empty:'Falta cargar el saldo inicial de este mes.'}[s.opening.source];
 return `<section class="card"><div class="actions" style="flex-wrap:wrap;gap:8px;align-items:end">
  <label class="field">Mes<input type="month" value="${month}" onchange="if(tpValidMonth(this.value)){tpMonth=this.value;views.treasury()}"></label>
  <label class="field">Unidad<select onchange="tpUnit=this.value;views.treasury()">${options(['Todas','OBAL','DEMO'],tpUnit)}</select></label>
  <label class="field">Ver movimientos por<select onchange="tpViewBy=this.value==='Mes de operación'?'operacion':'caja';views.treasury()">${options(['Mes de caja','Mes de operación'],tpViewBy==='operacion'?'Mes de operación':'Mes de caja')}</select></label>
  <button onclick="tpOpeningForm()">Saldo inicial</button><button onclick="tpCopyForm()">Copiar mes anterior</button>
 </div></section>
 <div class="grid tp-stats" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${stat('Saldo inicial · caja + bancos',money(s.openingTotal),sourceNote)}${stat('Flujo neto proyectado',money(s.netProjected),'Ingresos menos egresos proyectados')}${stat('Disponibilidad estimada al cierre',money(s.close),'Lo real a hoy más lo que falta cobrar y pagar')}</div>
 <div class="grid tp-stats" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${stat('Ingresos proyectados',money(s.inProjected),'Del mes, cobrados y por cobrar')}${stat('Egresos proyectados',money(s.outProjected),'Del mes, pagados y por pagar')}${stat('Saldo real hoy',money(s.today),'Saldo inicial más lo acreditado y pagado (lo cobrado en banco o billetera cuenta cuando entra de verdad)')}</div>
 <section class="card"><h3>Saldos por cuenta · ${esc(tpMonthLabel(month))}</h3>${table(['CUENTA','SALDO INICIAL','ACREDITADO / COBRADO','PAGADO','SALDO HOY','POR COBRAR / ACREDITAR','POR PAGAR','ESTIMADO AL CIERRE'],[...s.accounts.map(a=>[a.label,s.per[a.key]]),...((s.other.opening||s.other.inReal||s.other.outReal||s.other.inPending||s.other.outPending)?[['Sin cuenta asignada',s.other]]:[])].map(([label,p])=>`<tr><td>${esc(label)}</td><td>${money(p.opening)}</td><td>${money(p.inReal)}</td><td>${money(p.outReal)}</td><td><b>${money(tpAmount(p.opening+p.inReal-p.outReal))}</b></td><td>${money(p.inPending)}</td><td>${money(p.outPending)}</td><td>${money(tpAmount(p.opening+p.inReal-p.outReal+p.inPending-p.outPending))}</td></tr>`))}</section>
 ${tpFlow(month,s.openingTotal)}
 <section class="card"><h3>Próximos vencimientos (por pagar)</h3>${pending.length?table(['FECHA','CONCEPTO','RUBRO','UNIDAD','CUENTA','IMPORTE','ESTADO',''],pending.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.concept)}</td><td>${esc(r.category)}</td><td>${esc(r.unit)}</td><td>${esc(accountName(r))}</td><td>${money(r.projected)}</td><td>${tpDueLabel(r.date)}</td><td>${actions(r)}</td></tr>`)):'<p class="muted">No hay pagos pendientes en este mes.</p>'}</section>
 ${pendingIn.length?`<section class="card"><h3>Cobros esperados</h3>${table(['FECHA','CONCEPTO','RUBRO','UNIDAD','CUENTA','IMPORTE',''],pendingIn.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.concept)}</td><td>${esc(r.category)}</td><td>${esc(r.unit)}</td><td>${esc(accountName(r))}</td><td>${money(r.projected)}</td><td>${actions(r)}</td></tr>`))}</section>`:''}
 ${tpCollections(s.rows,accountName)}
 <section class="card"><h3>${byOp?'Movimientos que corresponden a '+esc(tpMonthLabel(month)):'Movimientos del mes'}</h3>${byOp?`<p class="muted">Incluye lo pagado o cobrado en otros meses. Ingresos: ${money(tpAmount(listed.filter(r=>r.kind==='Ingreso').reduce((n,r)=>n+(r.real??r.projected),0)))} · Egresos: ${money(tpAmount(listed.filter(r=>r.kind==='Egreso').reduce((n,r)=>n+(r.real??r.projected),0)))}. Los saldos por cuenta de arriba siguen por mes de caja.</p>`:''}<label class="field">Rubro<select onchange="tpCategory=this.value;views.treasury()">${options(['Todas',...TP_CATEGORIES.Ingreso,...TP_CATEGORIES.Egreso],tpCategory)}</select></label>${table(['FECHA','CORRESPONDE A','TIPO','CONCEPTO','RUBRO','UNIDAD','CUENTA','PROYECTADO','REAL','ESTADO',''],listed.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(tpMonthLabel(tpOpMonth(r)))}${r.month!==tpOpMonth(r)?'<small>Caja: '+esc(tpMonthLabel(r.month))+'</small>':''}</td><td>${esc(r.kind)}</td><td>${esc(r.concept)}</td><td>${esc(r.category)}</td><td>${esc(r.unit)}</td><td>${esc(accountName(r))}</td><td>${money(r.projected)}</td><td>${r.real==null?'—':money(r.real)}<small>${esc(r.realDate||'')}</small></td><td>${esc(r.state==='Realizado'?(r.kind==='Ingreso'?'Cobrado':'Pagado'):'Pendiente')}</td><td>${actions(r)}</td></tr>`))}<p class="muted">Una obligación se agenda primero y el pago real se confirma después, sobre el mismo renglón: nunca se duplica el movimiento. Los cheques emitidos desde «Pagar proveedor» aparecen solos.</p></section>`;
}

// Cash flow proyectado (cuestionario, P12): por semana, por mes o los dos. Ingresos por cuenta/medio y egresos blanco (OBAL) y negro (DEMO).
function tpFlowAmount(r){return r.state==='Realizado'?(r.real??r.projected):r.projected}
function tpFlowBuckets(month,mode){
 const all=[...tpEntries().filter(x=>x.state!=='Anulado'),...tpAllChequeRows()].filter(r=>r.date&&(tpUnit==='Todas'||r.unit===tpUnit));
 const mk=(label,from,to)=>({label,from,to,inc:Object.fromEntries(TP_ACCOUNTS.map(a=>[a.key,0])),outW:0,outB:0});
 const out=[];
 if(mode==='semana'){
  const [y,m]=month.split('-').map(Number),last=new Date(Date.UTC(y,m,0)).getUTCDate();let d=1;
  while(d<=last){const dt=new Date(Date.UTC(y,m-1,d)),dow=(dt.getUTCDay()+6)%7,end=Math.min(last,d+(6-dow));
   const f=month+'-'+String(d).padStart(2,'0'),t=month+'-'+String(end).padStart(2,'0');out.push(mk('Del '+d+' al '+end,f,t));d=end+1}
 }else for(let i=0;i<6;i++){const mm=tpShiftMonth(month,i);out.push(mk(tpMonthLabel(mm),mm+'-01',mm+'-31'))}
 for(const r of all){const b=out.find(x=>r.date>=x.from&&r.date<=x.to);if(!b)continue;const v=tpAmount(tpFlowAmount(r));
  if(r.kind==='Ingreso'){const k=tpKey(r);b.inc[k]=tpAmount((b.inc[k]||0)+v)}else if(r.unit==='DEMO')b.outB=tpAmount(b.outB+v);else b.outW=tpAmount(b.outW+v)}
 return out;
}
function tpFlowTable(month,mode,startBalance){
 const buckets=tpFlowBuckets(month,mode),accs=TP_ACCOUNTS.filter(a=>tpUnit==='Todas'||a.unit===tpUnit);let bal=startBalance;
 const rows=buckets.map(b=>{const inc=tpAmount(accs.reduce((n,a)=>n+(b.inc[a.key]||0),0)),out=tpAmount(b.outW+b.outB);bal=tpAmount(bal+inc-out);return `<tr><td>${esc(b.label)}</td>${accs.map(a=>`<td>${money(b.inc[a.key]||0)}</td>`).join('')}<td><b>${money(inc)}</b></td><td>${money(b.outW)}</td><td>${money(b.outB)}</td><td><b>${money(out)}</b></td><td>${money(tpAmount(inc-out))}</td><td><b>${money(bal)}</b></td></tr>`});
 return table([mode==='semana'?'SEMANA':'MES',...accs.map(a=>'INGRESO '+a.label.toUpperCase()),'INGRESOS','EGRESOS BLANCO','EGRESOS NEGRO','EGRESOS','NETO','SALDO PROYECTADO'],rows);
}
function tpFlow(month,startBalance){
 const modes=tpFlowMode==='ambos'?['semana','mes']:[tpFlowMode];
 return `<section class="card"><div class="actions" style="justify-content:space-between;align-items:center"><h3>Cash flow proyectado</h3><label class="field">Ver<select onchange="tpFlowMode=this.value;views.treasury()">${[['ambos','Semanas y meses'],['semana','Por semana'],['mes','Por mes']].map(([v,l])=>`<option value="${v}" ${tpFlowMode===v?'selected':''}>${l}</option>`).join('')}</select></label></div>${modes.map(m=>`<h4>${m==='semana'?'Semana a semana · '+esc(tpMonthLabel(month)):'Próximos 6 meses'}</h4>${tpFlowTable(month,m,startBalance)}`).join('')}<p class="muted">Cobrado o pagado: importe real; pendiente: el proyectado. Egresos separados en blanco (OBAL) y negro (DEMO). El saldo proyectado arranca con el saldo inicial del mes y suma ingresos y resta egresos de cada período (lo cobrado en banco se muestra completo por fecha de cobro).</p></section>`;
}

function tpCollections(rows,accountName){
 const list=rows.filter(r=>r.kind==='Ingreso'&&r.state==='Realizado'&&!r.fromCheque).sort((a,b)=>a.realDate.localeCompare(b.realDate));if(!list.length)return '';
 const pendingAcc=list.filter(r=>!r.accreditation&&r.account!=='Efectivo').length;
 return `<section class="card"><h3>Cobros y acreditaciones</h3>${table(['COBRO','MEDIO / CUENTA','BRUTO','DESCONTADO','NETO ESPERADO','ACREDITADO','DIFERENCIA'],list.map(r=>{const net=tpExpectedNet(r),acc=r.accreditation,diff=acc?tpAmount(acc.amount-net):null,bank=r.account!=='Efectivo';return `<tr><td>${esc(r.realDate)}<small>${esc(r.concept)}</small></td><td>${esc(r.method||'Sin informar')}<small>${esc(accountName(r))}${r.terminal?' · '+esc(r.terminal):''}</small></td><td>${money(r.real)}</td><td>${money(tpDeducted(r))}<small>Desc., com., imp. e IVA</small></td><td>${money(net)}</td><td>${acc?money(acc.amount)+'<small>'+esc(acc.date)+'</small>':bank?'Pendiente':'<small>Efectivo</small>'}${bank?`<button onclick="tpAccreditationForm('${r.id}')">${acc?'Corregir':'Registrar acreditación'}</button>`:''}</td><td>${diff==null?'—':diff===0?'Sin diferencia':'<b>'+money(diff)+'</b>'}</td></tr>`}))}<p class="muted">El cobro se registra con el bruto; descuentos, comisiones, impuestos e IVA se restan como egreso de la misma cuenta. La acreditación se carga al día siguiente mirando el banco y se compara con el neto esperado.${pendingAcc?(pendingAcc===1?' Falta registrar 1 acreditación.':' Faltan registrar '+pendingAcc+' acreditaciones.'):''}</p></section>`;
}
function tpEntryForm(id){if(!operationalPermission('admin'))return;const r=id?tpEntries().find(x=>x.id===id):null;if(id&&(!r||r.state!=='Proyectado'))return toast('Sólo se editan movimientos pendientes');const kind=r?.kind||'Egreso';
 modal(r?'Editar movimiento':'Cargar movimiento',`<form onsubmit="saveTreasuryEntry(event,'${r?.id||''}')"><input type="hidden" name="requestId" value="${opId('REQ')}"><div class="form-grid">
 ${field('Tipo',`<select name="kind" onchange="this.form.category.innerHTML=(TP_CATEGORIES[this.value]||[]).map(c=>'<option>'+c+'</option>').join('')">${options(['Egreso','Ingreso'],kind)}</select>`)}
 ${field('Rubro',`<select name="category">${options(TP_CATEGORIES[kind],r?.category)}</select>`)}
 ${field('Concepto',inp('concept',r?.concept||'','text','required maxlength="120"'),true)}
 ${field('Fecha prevista',inp('date',r?.date||opToday(),'date','required'))}
 ${field('Corresponde al mes',inp('opMonth',r?tpOpMonth(r):'','month','')+'<small>Vacío: el mes de la fecha prevista. Ej.: sueldo de noviembre pagado en diciembre.</small>')}
 ${field('Importe proyectado',inp('projected',r?.projected??'','number','min="0.01" step=".01" required'))}
 ${field('Cuenta',`<select name="account">${TP_ACCOUNTS.map(a=>`<option value="${a.key}" ${r&&tpKey(r)===a.key?'selected':''}>${esc(a.label)}</option>`).join('')}</select>`)}
 ${field('Extraordinario',`<select name="extraordinary">${options(['No','Sí'],r?.extraordinary?'Sí':'No')}</select><small>Aguinaldo y gastos que no son todos los meses. Al copiar el mes se copian igual y después se borran los que no corresponden.</small>`)}
 ${field('Se repite sólo en los meses',inp('repeatMonths',(r?.repeatMonths||[]).join(', '),'text','maxlength="40" placeholder="Ej. 6, 12 para el aguinaldo"')+'<small>Vacío: se copia todos los meses. Con meses (1 a 12): al copiar ese mes se programa solo.</small>')}
 </div><p class="muted">DEMO opera sólo en efectivo (Caja DEMO). Cheques: los emitidos desde «Pagar proveedor» ya aparecen solos; cargá acá sólo los que no estén en el sistema.</p><button class="primary">Guardar</button></form>`)}
function saveTreasuryEntry(e,id){const f=values(e);if(!operationalPermission('admin'))return;
 const acc=TP_ACCOUNTS.find(a=>a.key===f.account),amount=tpAmount(f.projected);
 if(!['Ingreso','Egreso'].includes(f.kind)||!TP_CATEGORIES[f.kind].includes(f.category)||!acc||!f.concept?.trim()||f.concept.length>120||!tpValidDate(f.date)||!Number.isFinite(amount)||amount<=0||amount>1e12||f.opMonth&&!tpValidMonth(f.opMonth))return toast('Revisá tipo, rubro, cuenta, fecha, mes de operación e importe');
 const list=db.treasuryEntries||(db.treasuryEntries=[]);
 const data={kind:f.kind,category:f.category,concept:f.concept.trim(),date:f.date,month:f.date.slice(0,7),unit:acc.unit,account:acc.account,projected:amount,extraordinary:f.extraordinary==='Sí',repeatMonths:tpRepeatMonths(f.repeatMonths),opMonth:f.opMonth||f.date.slice(0,7)};
 if(id){const r=list.find(x=>x.id===id&&x.company===co());if(!r||r.state!=='Proyectado')return toast('Sólo se editan movimientos pendientes');Object.assign(r,data);r.history.push({at:opNow(),by:user.name,event:'Editado'});log('Tesorería · movimiento editado',r.id);return finish('Movimiento actualizado')}
 if(f.requestId&&list.some(x=>x.requestId===f.requestId))return toast('Este movimiento ya fue cargado');
 const row={id:opId('TES'),requestId:f.requestId||null,company:co(),...data,real:null,realDate:null,state:'Proyectado',origin:'manual',by:user.name,at:opNow(),history:[{at:opNow(),by:user.name,event:'Cargado'}]};
 list.push(row);log('Tesorería · movimiento cargado',row.id+' · '+row.kind);tpMonth=row.month;finish('Movimiento cargado')}

function tpConfirmForm(id){if(!operationalPermission('admin'))return;const r=tpEntries().find(x=>x.id===id);if(!r||r.state!=='Proyectado')return toast('El movimiento ya fue procesado');
 modal(r.kind==='Ingreso'?'Confirmar cobro':'Confirmar pago',`<form onsubmit="confirmTreasuryEntry(event,'${id}')"><p>${esc(r.concept)} · proyectado ${money(r.projected)}</p><div class="form-grid">${field(r.kind==='Ingreso'?'Importe bruto cobrado':'Importe real',inp('real',r.projected,'number','min="0.01" step=".01" required'))}${field('Fecha real',inp('realDate',opToday(),'date','required'))}${r.kind==='Ingreso'?field('Medio de pago',`<select name="method">${options(TP_METHODS,r.method)}</select>`)+field('Terminal de cobro',inp('terminal',r.terminal||'','text','maxlength="60" placeholder="Ej. Posnet Bancor caja 1"'))+TP_DEDUCTIONS.map(([k,l])=>field(l,inp('d_'+k,0,'number','min="0" step=".01" required'))).join(''):''}${field('Cuenta',`<select name="account">${TP_ACCOUNTS.filter(a=>a.unit===r.unit).map(a=>`<option value="${a.key}" ${tpKey(r)===a.key?'selected':''}>${esc(a.label)}</option>`).join('')}</select>`)}</div><p class="muted">Se confirma sobre el mismo renglón; no se crea otro movimiento. Cuenta en el mes de la fecha real.</p><button class="primary">Confirmar</button></form>`)}
function confirmTreasuryEntry(e,id){const f=values(e);if(!operationalPermission('admin'))return;
 const r=(db.treasuryEntries||[]).find(x=>x.id===id&&x.company===co());if(!r||r.state!=='Proyectado')return toast('El movimiento ya fue procesado');
 const acc=TP_ACCOUNTS.find(a=>a.key===f.account),amount=tpAmount(f.real);
 if(!acc||!Number.isFinite(amount)||amount<=0||amount>1e12||!tpValidDate(f.realDate)||f.realDate>opToday())return toast('Revisá importe, cuenta y fecha (no puede ser futura)');
 if(acc.unit!==r.unit)return toast('La cuenta tiene que ser de '+r.unit+': para cambiar de unidad, editá el movimiento antes de confirmarlo');
 let extra={};if(r.kind==='Ingreso'){const deductions={};for(const [k,l] of TP_DEDUCTIONS){const v=tpAmount(f['d_'+k]||0);if(!Number.isFinite(v)||v<0)return toast('Revisá '+l.toLowerCase());deductions[k]=v}
  if(TP_DEDUCTIONS.reduce((n,[k])=>n+deductions[k],0)>amount)return toast('Lo descontado no puede superar el bruto');if(!TP_METHODS.includes(f.method))return toast('Elegí el medio de pago');if((f.terminal||'').length>60)return toast('Terminal demasiado larga');
  extra={method:f.method,terminal:(f.terminal||'').trim(),deductions}}
 Object.assign(r,{real:amount,realDate:f.realDate,month:f.realDate.slice(0,7),account:acc.account,state:'Realizado',...extra});r.history.push({at:opNow(),by:user.name,event:r.kind==='Ingreso'?'Cobrado':'Pagado',amount});
 log('Tesorería · '+(r.kind==='Ingreso'?'cobro':'pago')+' confirmado',r.id);finish(r.kind==='Ingreso'?'Cobro confirmado':'Pago confirmado')}

function tpChangeForm(id,action){if(!operationalPermission('admin'))return;const r=tpEntries().find(x=>x.id===id);if(!r)return;
 modal(action==='annul'?'Anular movimiento':'Deshacer confirmación',`<form onsubmit="changeTreasuryEntry(event,'${id}','${action}')"><p>${esc(r.concept)} · ${money(r.real??r.projected)}</p>${field('Motivo',inp('reason','','text','required maxlength="160"'))}<p class="muted">${action==='annul'?'El movimiento deja de contar en el mes; queda en el historial.':'Vuelve a quedar pendiente con su importe proyectado.'}</p><button class="primary">Confirmar</button></form>`)}
function changeTreasuryEntry(e,id,action){const f=values(e);if(!operationalPermission('admin'))return;
 const r=(db.treasuryEntries||[]).find(x=>x.id===id&&x.company===co());if(!r||!f.reason?.trim()||f.reason.length>160)return toast('Indicá el motivo');
 if(action==='annul'){if(r.state!=='Proyectado')return toast('Primero deshacé la confirmación');r.state='Anulado'}
 else if(action==='reopen'){if(r.state!=='Realizado')return toast('El movimiento no está confirmado');var undone={real:r.real,realDate:r.realDate,method:r.method||null,terminal:r.terminal||null,deductions:r.deductions||null,accreditation:r.accreditation||null};Object.assign(r,{state:'Proyectado',month:r.date.slice(0,7),real:null,realDate:null,deductions:null,accreditation:null})}
 else return;
 r.history.push({at:opNow(),by:user.name,event:action==='annul'?'Anulado':'Confirmación deshecha',reason:f.reason.trim(),...(action==='reopen'?{undone}:{})});log('Tesorería · '+(action==='annul'?'anulado':'confirmación deshecha'),r.id+' · '+f.reason.trim());finish('Movimiento actualizado')}

function tpAccreditationForm(id){if(!operationalPermission('admin'))return;const r=tpEntries().find(x=>x.id===id);if(!r||r.kind!=='Ingreso'||r.state!=='Realizado')return toast('Primero confirmá el cobro');
 modal('Acreditación en '+esc(tpAccount(r.unit,r.account)?.label||r.account),`<form onsubmit="saveTreasuryAccreditation(event,'${id}')"><p>${esc(r.concept)} · bruto ${money(r.real)} · neto esperado ${money(tpExpectedNet(r))}</p><div class="form-grid">${field('Importe acreditado',inp('amount',r.accreditation?.amount??tpExpectedNet(r),'number','min="0" step=".01" required'))}${field('Fecha de acreditación',inp('date',r.accreditation?.date||opToday(),'date','required'))}</div><p class="muted">Lo que entró al banco. La diferencia con el neto esperado se muestra en el panel.</p><button class="primary">Guardar acreditación</button></form>`)}
function saveTreasuryAccreditation(e,id){const f=values(e);if(!operationalPermission('admin'))return;
 const r=(db.treasuryEntries||[]).find(x=>x.id===id&&x.company===co());if(!r||r.kind!=='Ingreso'||r.state!=='Realizado'||r.account==='Efectivo')return toast('Primero confirmá el cobro en un banco');
 const amount=tpAmount(f.amount);if(!Number.isFinite(amount)||amount<0||amount>1e12||!tpValidDate(f.date)||f.date>opToday()||f.date<r.realDate)return toast('Revisá importe y fecha (entre el cobro y hoy)');
 const prev=r.accreditation;if(prev&&prev.amount===amount&&prev.date===f.date)return toast('Sin cambios');
 r.accreditation={amount,date:f.date,by:user.name,at:opNow()};r.history.push({at:opNow(),by:user.name,event:prev?'Acreditación corregida':'Acreditación registrada',amount,before:prev?.amount??null});
 log('Tesorería · acreditación',r.id);finish('Acreditación guardada')}

function tpOpeningForm(){if(!operationalPermission('admin'))return;const month=tpCurrentMonth(),o=tpOpeningBalances(month);
 const other=o.balances[TP_OTHER_KEY]||0;
 modal('Saldo inicial · '+esc(tpMonthLabel(month)),`<form onsubmit="saveTreasuryOpening(event)"><input type="hidden" name="month" value="${month}"><div class="form-grid">${TP_ACCOUNTS.map(a=>field(a.label,inp('b_'+a.key,o.balances[a.key]||0,'number','step=".01" required'))).join('')}${other?field('Sin cuenta asignada (cheques de un banco no reconocido)',inp('b_'+TP_OTHER_KEY,other,'number','step=".01" required')):''}</div><p class="muted">${o.source==='carried'?'Propuesto con el cierre real del mes anterior. ':''}Es el saldo con que arranca el mes en cada caja y banco.</p><button class="primary">Guardar saldo inicial</button></form>`)}
function saveTreasuryOpening(e){const f=values(e);if(!operationalPermission('admin'))return;if(!tpValidMonth(f.month))return toast('Mes inválido');
 const balances={};for(const a of TP_ACCOUNTS){const v=tpAmount(f['b_'+a.key]??0);if(!Number.isFinite(v)||Math.abs(v)>1e12)return toast('Revisá el saldo de '+a.label);balances[a.key]=v}
 if(f['b_'+TP_OTHER_KEY]!=null&&f['b_'+TP_OTHER_KEY]!==''){const v=tpAmount(f['b_'+TP_OTHER_KEY]);if(!Number.isFinite(v)||Math.abs(v)>1e12)return toast('Revisá el saldo sin cuenta');if(v)balances[TP_OTHER_KEY]=v}
 const list=db.treasuryOpenings||(db.treasuryOpenings=[]);const prev=list.find(x=>x.company===co()&&x.month===f.month);
 if(prev){if(JSON.stringify(prev.balances)===JSON.stringify(balances))return toast('Sin cambios');prev.history.push({at:opNow(),by:user.name,event:'Corregido',before:prev.balances});prev.balances=balances}
 else list.push({id:opId('SALDO'),company:co(),month:f.month,balances,by:user.name,at:opNow(),history:[{at:opNow(),by:user.name,event:'Cargado'}]});
 log('Tesorería · saldo inicial',f.month);finish('Saldo inicial guardado')}

function tpCopyForm(){if(!operationalPermission('admin'))return;const month=tpCurrentMonth(),from=tpShiftMonth(month,-1);
 const prev=tpEntries().filter(x=>x.month===from&&x.category!=='Cheques');const sched=tpScheduledFor(month).length,n=prev.filter(tpCopyable).length,open=prev.filter(x=>x.state==='Proyectado').length,extra=prev.filter(x=>x.state==='Realizado'&&tpExtraordinary(x)).length;
 if(!n&&!sched)return toast('No hay movimientos en '+tpMonthLabel(from)+' para copiar');
 modal('Copiar '+esc(tpMonthLabel(from))+' a '+esc(tpMonthLabel(month)),`<form onsubmit="copyTreasuryMonth(event)"><input type="hidden" name="month" value="${month}">${field('Ajuste por inflación (%)',inp('adjust',0,'number','min="-50" max="100" step=".1" required'))}<p class="muted">Se copian ${n} movimientos cobrados o pagados como proyectados, con el mismo día del mes y el importe real más el ajuste${extra?' (incluye '+extra+' extraordinarios: borrá después los que no correspondan)':''}. No se copian los cheques (se cargan con su fecha) ni lo que quedó pendiente${open?' ('+open+' sin confirmar: si sigue vigente, editá su fecha)':''}, para no duplicar deuda.${sched?' Además se programan '+sched+' gastos que se repiten en este mes (ej. aguinaldo).':''}</p><button class="primary">Copiar</button></form>`)}
function tpCopyable(x){return x.state==='Realizado'&&x.category!=='Cheques'}
function tpRepeatMonths(v){return [...new Set(String(v||'').split(/[^0-9]+/).filter(Boolean).map(Number).filter(n=>n>=1&&n<=12))].sort((a,b)=>a-b)}
// Gastos que se repiten sólo en ciertos meses (aguinaldo en 6 y 12): el movimiento más reciente de cada concepto con ese mes en su lista.
function tpScheduledFor(month){const mo=Number(month.slice(5,7)),best=new Map();
 for(const x of tpEntries()){if(x.state==='Anulado'||x.category==='Cheques'||x.month>=month||!(x.repeatMonths||[]).includes(mo))continue;const k=x.kind+'|'+x.concept+'|'+tpKey(x);const b=best.get(k);if(!b||x.month>b.month)best.set(k,x)}
 return [...best.values()]}
function copyTreasuryMonth(e){const f=values(e);if(!operationalPermission('admin'))return;const adjust=Number(f.adjust);
 if(!tpValidMonth(f.month)||!Number.isFinite(adjust)||adjust<-50||adjust>100)return toast('Revisá el ajuste');
 const list=db.treasuryEntries||(db.treasuryEntries=[]),from=tpShiftMonth(f.month,-1);
 if(list.some(x=>x.company===co()&&x.month===f.month&&x.origin==='copia'&&x.state!=='Anulado'))return toast('Este mes ya tiene una copia del anterior');
 const [y,m]=f.month.split('-').map(Number),last=new Date(Date.UTC(y,m,0)).getUTCDate();
 const mo=Number(f.month.slice(5,7)),source=list.filter(x=>x.company===co()&&x.month===from&&tpCopyable(x)&&(!(x.repeatMonths||[]).length||x.repeatMonths.includes(mo))),scheduled=tpScheduledFor(f.month).filter(x=>!source.some(y=>y.id===x.id));if(!source.length&&!scheduled.length)return toast('No hay movimientos para copiar');
 for(const x of [...source,...scheduled]){const day=Math.min(Number(x.date.slice(8,10)),last),date=f.month+'-'+String(day).padStart(2,'0');
  list.push({id:opId('TES'),requestId:null,company:co(),kind:x.kind,category:x.category,concept:x.concept,date,month:f.month,unit:x.unit,account:x.account,projected:tpAmount((x.real??x.projected)*(1+adjust/100)),opMonth:x.month===from?tpShiftMonth(tpOpMonth(x),1):f.month,repeatMonths:x.repeatMonths||[],extraordinary:!!x.extraordinary,real:null,realDate:null,state:'Proyectado',origin:'copia',copiedFrom:x.id,by:user.name,at:opNow(),history:[{at:opNow(),by:user.name,event:'Copiado de '+from+(adjust?' con ajuste '+adjust+'%':'')}]})}
 log('Tesorería · mes copiado',from+' → '+f.month+' · '+(source.length+scheduled.length)+' movimientos');finish((source.length+scheduled.length)+' movimientos copiados como proyectados')}

// Vista: pestañas sobre la Tesorería existente (no se duplica la de proveedores y cheques).
const tpTreasuryBase=views.treasury;
views.treasury=function(){
 if(!tpRole()){tpTab='proveedores';return tpTreasuryBase()}
 if(tpTab==='cobros')set(collectionSettings());else if(tpTab!=='panel')tpTreasuryBase();
 const content=document.querySelector('#content');if(!content)return;
 const tabs=`<div class="actions tp-tabs" style="margin:0 0 14px;gap:8px"><button class="${tpTab==='panel'?'primary':''}" onclick="tpSetTab('panel')">Panel mensual</button><button class="${tpTab==='proveedores'?'primary':''}" onclick="tpSetTab('proveedores')">Proveedores y cheques</button><button class="${tpTab==='cobros'?'primary':''}" onclick="tpSetTab('cobros')">Medios de cobro</button></div>`;
 const head=content.querySelector('.heading');
 if(tpTab==='panel'){
  content.innerHTML=heading('ADMINISTRACIÓN','Tesorería','Resumen mensual de caja y bancos, proyectado contra real.','<button class="primary" onclick="tpEntryForm()">Cargar movimiento</button>')+tabs+tpPanel();
 }else if(head)head.insertAdjacentHTML('afterend',tabs);else content.insertAdjacentHTML('afterbegin',tabs);
};
function tpSetTab(t){tpTab=['panel','cobros'].includes(t)?t:'proveedores';try{sessionStorage.setItem('obal-treasury-tab',tpTab)}catch{}views.treasury()}
