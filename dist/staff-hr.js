/* RRHH: ficha completa por empleado, carpeta de archivos propia y pagos de haberes.
   Sólo Dirección. Obal y Villa Allende (Demo) usan lo mismo, cada empresa con su personal.
   Los comandos (saveStaff, saveStaffFile, deleteStaffFile, saveStaffPayment) se ejecutan en el servidor;
   los archivos se guardan como adjuntos privados (server/attachments.mjs) y no los ve nadie más que Dirección. */
const STAFF_CONTRACTS=['Relación de dependencia','Monotributo','Eventual / por temporada','Pasantía','Otro'];
const STAFF_CIVIL=['','Soltero/a','Casado/a','Unión convivencial','Divorciado/a','Viudo/a'];
const STAFF_FILE_CATEGORIES=['DNI (frente y dorso)','Contrato / alta laboral','Sanción o llamado de atención','Apto médico / certificado','Recibo de sueldo','Constancia de CUIL / AFIP','CV / estudios','Otro documento'];
const STAFF_CONCEPTS=['Sueldo liquidado','Aguinaldo','Vacaciones','Bono / premio','Adelanto','Otro concepto'];
const STAFF_LIQ=[['c_base','Sueldo base actualizado'],['c_presentismo','Presentismo'],['c_puesto','Puesto / bono'],['c_voucher','Voucher'],['c_comision','Comisión'],['c_premio','Premio laboral'],['c_obj1','Objetivo 1'],['c_obj2','Objetivo 2'],['c_feriados','Feriados']];
const STAFF_METHODS=['Transferencia','Efectivo','Cheque','Otro'];
const STAFF_TEXT={name:100,document:30,cuil:20,address:200,contact:150,email:120,emergencyName:100,emergencyPhone:60,healthInsurance:100,bank:150,area:80,schedule:150,position:100,notes:1000,initialAgreement:1000,endReason:300};
const STAFF_ACCOUNTS={'Obal':[['OBAL|Efectivo','Caja OBAL','OBAL','Efectivo'],['OBAL|Bancor','Bancor','OBAL','Bancor'],['OBAL|Santander','Santander','OBAL','Santander'],['OBAL|Supervielle','Supervielle','OBAL','Supervielle'],['OBAL|Mercado Pago','Mercado Pago','OBAL','Mercado Pago']],'Villa Allende':[['DEMO|Efectivo','Caja DEMO','DEMO','Efectivo']]};
const STAFF_PAYMENT_TYPES=['image/png','image/jpeg','image/webp','application/pdf'];
let staffSel=null;
function staffDate(v){return /^\d{4}-\d{2}-\d{2}$/.test(v||'')&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v}
function staffFilesOf(id){return companyRecords(db.staffFiles||[]).filter(f=>f.staffId===id)}
function amount2(n){return Math.round(Number(n)*100)/100}
function staffPaymentsOf(id){return companyRecords(db.staffPayments||[]).filter(p=>p.staffId===id)}
function staffCheckFile(file){if(!file||!file.size)return null;if(file.size>1e6||!STAFF_PAYMENT_TYPES.includes(file.type))throw Error('Archivo de hasta 1 MB: PNG, JPG, WebP o PDF');if(!String(file.dataURL||'').startsWith('data:'+file.type+';base64,'))throw Error('Archivo inválido');return file}
function saveStaff(e,id){
 const f=values(e);if(user.role!=='Dirección'||!guard())return;
 const salary=f.salary==null||f.salary===''?null:Number(f.salary);
 for(const [k,max] of Object.entries(STAFF_TEXT))if(String(f[k]||'').length>max)return toast('Revisá los datos de la ficha');
 if(!f.name?.trim()||!f.position?.trim()||!staffDate(f.start)||f.birth&&!staffDate(f.birth)||f.endDate&&!staffDate(f.endDate)||salary!==null&&(!Number.isFinite(salary)||salary<0||salary>1e12))return toast('Revisá los datos de la ficha');
 if(f.contract&&!STAFF_CONTRACTS.includes(f.contract)||f.civil&&!STAFF_CIVIL.includes(f.civil)||f.status&&!['Activo','Baja'].includes(f.status))return toast('Revisá los datos de la ficha');
 const p=db.staff.find(x=>x.id===id&&x.company===co());if(id&&!p)return toast('Persona no disponible');
 const data={name:f.name.trim(),position:f.position.trim(),start:f.start,document:(f.document||'').trim(),cuil:(f.cuil||'').trim(),birth:f.birth||'',civil:f.civil||'',address:(f.address||'').trim(),contact:(f.contact||'').trim(),email:(f.email||'').trim(),emergencyName:(f.emergencyName||'').trim(),emergencyPhone:(f.emergencyPhone||'').trim(),healthInsurance:(f.healthInsurance||'').trim(),bank:(f.bank||'').trim(),contract:f.contract||'',area:(f.area||'').trim(),schedule:(f.schedule||'').trim(),salary,notes:f.notes||'',initialAgreement:(f.initialAgreement||'').trim(),status:f.status==='Baja'?'Baja':'Activo',endDate:f.status==='Baja'?(f.endDate||''):'',endReason:f.status==='Baja'?(f.endReason||''):''};
 if(p){Object.assign(p,data);log('Ficha de personal actualizada',data.name)}else{const np={id:opId('PER'),company:co(),...data};db.staff.push(np);log('Ficha de personal',data.name)}
 finish('Ficha guardada');
}
function saveStaffFile(e,id){
 const f=values(e);if(user.role!=='Dirección'||!guard())return;
 const p=db.staff.find(x=>x.id===id&&x.company===co());if(!p)return toast('Persona no disponible');
 let file;try{file=staffCheckFile(f.file)}catch(err){return toast(err.message)}
 if(!file)return toast('Elegí un archivo');
 if(!STAFF_FILE_CATEGORIES.includes(f.category)||String(f.note||'').length>300||f.docDate&&!staffDate(f.docDate))return toast('Revisá los datos del archivo');
 db.staffFiles=db.staffFiles||[];
 db.staffFiles.unshift({id:opId('ARC'),company:co(),staffId:id,category:f.category,note:(f.note||'').trim(),docDate:f.docDate||'',photo:file.dataURL,mime:file.type,size:file.size,at:opNow(),by:user.name});
 log('Archivo de personal',p.name+' · '+f.category);finish('Archivo guardado en la carpeta de '+p.name);
}
function deleteStaffFile(id){
 if(user.role!=='Dirección'||!guard())return;db.staffFiles=db.staffFiles||[];
 const i=db.staffFiles.findIndex(x=>x.id===id&&x.company===co());if(i<0)return toast('Archivo no disponible');
 const x=db.staffFiles[i],p=db.staff.find(s=>s.id===x.staffId);db.staffFiles.splice(i,1);log('Archivo de personal quitado',(p?.name||'')+' · '+x.category);finish('Archivo quitado');
}
function staffLiquidation(f){
 const num=k=>{const v=String(f[k]??'').trim();if(v==='')return 0;const n=+v;if(!Number.isFinite(n)||n<0||n>1e12)throw Error('Revisá los importes');return amount2(n)};
 const items=STAFF_LIQ.map(([k,l])=>({concept:l,amount:num(k)})).filter(x=>x.amount>0),adv=num('c_adelantos');
 if(!items.length&&!adv)return null;
 const gross=amount2(items.reduce((a,x)=>a+x.amount,0));if(adv>gross)throw Error('Los adelantos superan el subtotal');
 return {items,advances:adv,gross,net:amount2(gross-adv)};
}
function saveStaffPayment(e,id){
 const f=values(e);if(user.role!=='Dirección'||!guard())return;
 const p=db.staff.find(x=>x.id===id&&x.company===co());
 let liq;try{liq=staffLiquidation(f)}catch(err){return toast(err.message)}
 const total=liq?liq.net:+f.amount;
 if(!p||!Number.isFinite(total)||total<=0||total>1e12||!String(f.reference||'').trim()||!/^\d{4}-\d{2}$/.test(f.period||'')||!STAFF_CONCEPTS.includes(f.concept)||!STAFF_METHODS.includes(f.method||'Transferencia')||!staffDate(f.paidOn)||String(f.reference).length>100||String(f.note||'').length>300)return toast('Revisá datos');
 if(db.staffPayments.some(x=>x.company===co()&&x.reference===String(f.reference).trim()))return toast('Pago ya registrado');
 if(f.paidOn>opToday())return toast('La fecha de pago no puede ser futura');
 const own=STAFF_ACCOUNTS[co()]||[],otherCo=co()==='Obal'?'Villa Allende':'Obal',other=(STAFF_ACCOUNTS[otherCo]||[]).find(a=>/Efectivo$/.test(a[0]));
 let parts;
 if(liq){
  // Reparto: banco/efectivo de esta empresa y, si corresponde, efectivo que pone la otra empresa. Debe sumar el neto.
  const m=k=>{const v=String(f[k]??'').trim();if(v==='')return 0;const n=+v;return Number.isFinite(n)&&n>=0&&n<=1e12?amount2(n):NaN};
  const bank=own.find(a=>a[0]===f.bankAccount),cash=own.find(a=>/Efectivo$/.test(a[0]));
  const rows=[[bank,m('r_banco'),'Transferencia',co()],[cash,m('r_efectivo'),'Efectivo',co()],[other,m('r_otra'),'Efectivo',otherCo]];
  if(rows.some(r=>Number.isNaN(r[1])))return toast('Revisá el reparto');
  if(rows[0][1]>0&&!bank)return toast('Elegí el banco del que salió la parte por transferencia');
  parts=rows.filter(r=>r[1]>0).map(r=>({company:r[3],account:r[0][1],unit:r[0][2],ledger:r[0][3],method:r[2],amount:r[1]}));
  if(amount2(parts.reduce((a,x)=>a+x.amount,0))!==liq.net)return toast('El reparto (banco, efectivo, otra empresa) tiene que sumar el total a pagar: '+liq.net);
 }else{
  const acc=own.find(a=>a[0]===f.account);if(!acc)return toast('Elegí de qué cuenta salió el pago');
  parts=[{company:co(),account:acc[1],unit:acc[2],ledger:acc[3],method:f.method||'Transferencia',amount:amount2(total)}];
 }
 let file;try{file=staffCheckFile(f.file)}catch(err){return toast(err.message)}
 const pay={id:opId('SUELDO'),company:co(),staffId:id,concept:f.concept,period:f.period,amount:amount2(total),method:liq?(parts.length>1?'Mixto':parts[0].method):(f.method||'Transferencia'),paidOn:f.paidOn,reference:String(f.reference).trim(),note:(f.note||'').trim(),at:opNow(),by:user.name,parts:parts.map(x=>({company:x.company,account:x.account,method:x.method,amount:x.amount}))};
 pay.account=parts.map(x=>x.account).join(' + ');
 if(liq)pay.liquidation=liq;
 db.staffPayments.push(pay);
 // Se carga una sola vez: cada parte del pago queda como egreso realizado en Tesorería de la empresa que lo pagó (rubro Sueldos), enlazado a la ficha.
 db.treasuryEntries=db.treasuryEntries||[];
 for(const x of parts)db.treasuryEntries.push({id:opId('TES'),requestId:'RRHH-'+pay.id,company:x.company,kind:'Egreso',category:'Sueldos y cargas sociales',concept:'Personal · '+f.concept+' · '+f.period,date:f.paidOn,month:f.paidOn.slice(0,7),unit:x.unit,account:x.ledger,projected:x.amount,real:x.amount,realDate:f.paidOn,state:'Realizado',opMonth:f.period,extraordinary:f.concept==='Aguinaldo',repeatMonths:[],origin:'rrhh',staffPaymentId:pay.id,by:user.name,at:opNow(),history:[{at:opNow(),by:user.name,event:'Pagado desde la ficha de RRHH',amount:x.amount}]});
 if(file){db.staffFiles=db.staffFiles||[];db.staffFiles.unshift({id:opId('ARC'),company:co(),staffId:id,category:'Recibo de sueldo',note:f.concept+' '+f.period,docDate:f.paidOn,paymentId:pay.id,photo:file.dataURL,mime:file.type,size:file.size,at:opNow(),by:user.name})}
 log('Egreso de personal',p.name+' · '+pay.id);finish('Pago de haberes registrado');
}
/* ——— Pantallas (sólo navegador; el servidor las reemplaza por funciones vacías) ——— */
function staffPickSelect(name,list,current,blank){return `<select name="${name}">${blank?'<option value=""></option>':''}${list.filter(Boolean).map(o=>`<option ${o===current?'selected':''}>${esc(o)}</option>`).join('')}</select>`}
function staffKb(n){return n>=1e6?(n/1e6).toFixed(1)+' MB':Math.max(1,Math.round(n/1e3))+' KB'}
async function staffShrinkInput(input){
 const file=input.files?.[0];if(!file||!file.type.startsWith('image/')||file.size<=9e5)return;
 try{const bmp=await createImageBitmap(file),scale=Math.min(1,1800/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*scale);c.height=Math.round(bmp.height*scale);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  let q=.85,blob;do{blob=await new Promise(r=>c.toBlob(r,'image/jpeg',q));q-=.1}while(blob.size>9e5&&q>.3);
  const dt=new DataTransfer();dt.items.add(new File([blob],file.name.replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'}));input.files=dt.files;
 }catch{}
}
function staffForm(id){
 if(user.role!=='Dirección'||!guard())return;
 const p=db.staff.find(x=>x.id===id&&x.company===co())||{status:'Activo'};
 const t=(label,name,type='text',extra='')=>field(label,inp(name,p[name]??'',type,extra));
 modal(id?'Ficha de '+esc(p.name):'Nueva ficha de personal',`<form onsubmit="saveStaff(event,'${esc(p.id||'')}')">
 <h3>Datos personales</h3><div class="form-grid">${t('Apellido y nombre','name','text','required maxlength="100"')}${t('DNI','document','text','maxlength="30"')}${t('CUIL','cuil','text','maxlength="20"')}${t('Fecha de nacimiento','birth','date')}${field('Estado civil',staffPickSelect('civil',STAFF_CIVIL,p.civil,true))}${t('Domicilio','address','text','maxlength="200"')}${t('Teléfono','contact','text','maxlength="150"')}${t('Email','email','email','maxlength="120"')}${t('Contacto de emergencia (nombre)','emergencyName','text','maxlength="100"')}${t('Contacto de emergencia (teléfono)','emergencyPhone','text','maxlength="60"')}${t('Obra social','healthInsurance','text','maxlength="100"')}${t('Banco / CBU / alias para el pago','bank','text','maxlength="150"')}</div>
 <h3>Trabajo</h3><div class="form-grid">${t('Fecha de ingreso','start','date','required')}${t('Puesto','position','text','required maxlength="100"')}${t('Sector / sucursal','area','text','maxlength="80"')}${field('Tipo de contratación',staffPickSelect('contract',STAFF_CONTRACTS,p.contract,true))}${t('Horario / jornada','schedule','text','maxlength="150"')}${field('Sueldo de referencia',inp('salary',p.salary??'','number','min="0" step=".01"'))}${field('Estado',staffPickSelect('status',['Activo','Baja'],p.status||'Activo'))}${t('Fecha de baja (si corresponde)','endDate','date')}${t('Motivo de la baja','endReason','text','maxlength="300"')}</div>
 ${field('Acuerdo inicial de contratación (qué se pactó al ingresar)','<textarea name="initialAgreement" maxlength="1000">'+esc(p.initialAgreement||'')+'</textarea>')}
 ${field('Premios, bonos y condiciones acordadas','<textarea name="notes" maxlength="1000">'+esc(p.notes||'')+'</textarea>')}
 <p class="muted">Ficha privada de Dirección. Los archivos (DNI, sanciones, etc.) se suben desde la carpeta de la persona, una vez guardada la ficha. Guardar no registra ningún pago.</p><button class="primary">Guardar ficha</button></form>`);
}
function staffFileForm(id){
 if(user.role!=='Dirección'||!guard())return;const p=db.staff.find(x=>x.id===id&&x.company===co());if(!p)return;
 modal('Subir archivo · '+esc(p.name),`<form onsubmit="saveStaffFile(event,'${esc(id)}')">${field('Tipo de documento',staffPickSelect('category',STAFF_FILE_CATEGORIES,''))}${field('Archivo (foto o PDF)','<input type="file" name="file" accept="image/png,image/jpeg,image/webp,application/pdf" capture="environment" required onchange="staffShrinkInput(this)">')}${field('Fecha del documento (opcional)',inp('docDate','','date',''))}${field('Detalle (opcional)',inp('note','','text','maxlength="300"'))}<p class="muted">Fotos y PDF de hasta 1 MB (las fotos grandes se achican solas). Sólo lo ve Dirección.</p><button class="primary">Guardar en la carpeta</button></form>`);
}
function staffPaymentForm(id){
 if(user.role!=='Dirección'||!guard())return;const p=db.staff.find(x=>x.id===id&&x.company===co());if(!p)return;
 const own=STAFF_ACCOUNTS[co()]||[],banks=own.filter(a=>!/Efectivo$/.test(a[0])),otherName=co()==='Obal'?'Demo (Villa Allende)':'Obal';
 modal('Registrar pago · '+esc(p.name),`<form onsubmit="saveStaffPayment(event,'${esc(id)}')"><div class="form-grid">${field('Concepto',staffPickSelect('concept',STAFF_CONCEPTS,''))}${field('Corresponde al mes',inp('period',opToday().slice(0,7),'month','required'))}${field('Fecha de pago',inp('paidOn',opToday(),'date','required'))}${field('Referencia única del pago',inp('reference','','text','required maxlength="100"'))}</div>
 <h4>Liquidación (opcional): detallá los conceptos y el total se calcula solo</h4><div class="form-grid">${STAFF_LIQ.map(([k,l])=>field(l,inp(k,'','number','min="0" step=".01"'))).join('')}${field('Adelantos (se restan)',inp('c_adelantos','','number','min="0" step=".01"'))}</div>
 <h4>Reparto del pago (si cargaste conceptos, tiene que sumar el total)</h4><div class="form-grid">${field('Por banco / transferencia',inp('r_banco','','number','min="0" step=".01"'))}${field('Banco del que salió',`<select name="bankAccount"><option value="">—</option>${banks.map(a=>`<option value="${a[0]}">${esc(a[1])}</option>`).join('')}</select>`)}${field('En efectivo desde la caja de '+esc(co()),inp('r_efectivo','','number','min="0" step=".01"'))}${field('En efectivo que paga '+otherName,inp('r_otra','','number','min="0" step=".01"'))}</div>
 <h4>Pago simple (sin conceptos)</h4><div class="form-grid">${field('Importe',inp('amount','','number','min=".01" step=".01"'))}${field('Forma de pago',staffPickSelect('method',STAFF_METHODS,''))}${field('Cuenta de la que salió',`<select name="account">${own.map(a=>`<option value="${a[0]}">${esc(a[1])}</option>`).join('')}</select>`)}</div>
 ${field('Recibo o comprobante (opcional)','<input type="file" name="file" accept="image/png,image/jpeg,image/webp,application/pdf" onchange="staffShrinkInput(this)">')}${field('Observación (opcional)',inp('note','','text','maxlength="300"'))}<p class="muted">Se carga una sola vez: queda en la ficha de la persona y como egreso en Tesorería de cada empresa que pagó (rubro Sueldos).</p><button class="primary">Registrar pago</button></form>`);
}
function staffOpen(id){staffSel=id;render()}
function staffClose(){staffSel=null;render()}
function staffRemoveFile(id){if(confirm('¿Quitar este archivo de la carpeta?'))deleteStaffFile(id)}
function staffDetail(p){
 const files=staffFilesOf(p.id),pays=staffPaymentsOf(p.id).sort((a,b)=>String(b.paidOn||b.period).localeCompare(String(a.paidOn||a.period)));
 const row=(l,v)=>`<tr><th style="width:38%;text-align:left">${l}</th><td>${v?esc(v):'<span class="muted">Sin informar</span>'}</td></tr>`;
 const byCat=STAFF_FILE_CATEGORIES.map(c=>[c,files.filter(f=>f.category===c)]).filter(([,l])=>l.length);
 const folder=byCat.length?byCat.map(([c,l])=>`<h4>${esc(c)} <span class="pill">${l.length}</span></h4>${table(['ARCHIVO','FECHA','DETALLE','SUBIDO',''],l.map(f=>`<tr><td><a target="_blank" rel="noopener" href="${esc(f.photo)}">Abrir ${f.mime==='application/pdf'?'PDF':'foto'} · ${staffKb(f.size||0)}</a></td><td>${esc(f.docDate||'')}</td><td>${esc(f.note||'')}</td><td>${esc(String(f.at||'').slice(0,10))} · ${esc(f.by||'')}</td><td><button data-id="${esc(f.id)}" onclick="staffRemoveFile(this.dataset.id)">Quitar</button></td></tr>`))}`).join(''):empty('Todavía no hay archivos en esta carpeta.');
 const total=pays.reduce((a,x)=>a+x.amount,0);
 return heading('PERSONAL · '+esc(co().toUpperCase()),esc(p.name),esc([p.position,p.area,p.status==='Baja'?'Baja':'Activo'].filter(Boolean).join(' · ')),`<button onclick="staffClose()">← Volver al personal</button><button data-id="${esc(p.id)}" onclick="staffForm(this.dataset.id)">Editar ficha</button>`)
 +`<div class="two" style="margin-top:0"><section class="card"><h3>Datos personales</h3><table>${row('DNI',p.document)}${row('CUIL',p.cuil)}${row('Nacimiento',p.birth)}${row('Estado civil',p.civil)}${row('Domicilio',p.address)}${row('Teléfono',p.contact)}${row('Email',p.email)}${row('Emergencia',[p.emergencyName,p.emergencyPhone].filter(Boolean).join(' · '))}${row('Obra social',p.healthInsurance)}${row('Banco / CBU / alias',p.bank)}</table></section>
 <section class="card"><h3>Trabajo</h3><table>${row('Ingreso',p.start)}${row('Puesto',p.position)}${row('Sector / sucursal',p.area)}${row('Contratación',p.contract)}${row('Horario',p.schedule)}${row('Sueldo de referencia',p.salary==null?'':money(p.salary))}${p.status==='Baja'?row('Baja',[p.endDate,p.endReason].filter(Boolean).join(' · ')):''}${row('Acuerdo inicial de contratación',p.initialAgreement)}${row('Condiciones acordadas',p.notes)}</table></section></div>
 <section class="card"><div class="heading" style="margin:0"><h3>Carpeta de archivos</h3><div class="actions"><button class="primary" data-id="${esc(p.id)}" onclick="staffFileForm(this.dataset.id)">Subir archivo</button></div></div>${folder}</section>
 <section class="card"><div class="heading" style="margin:0"><h3>Pagos de haberes</h3><div class="actions"><button class="primary" data-id="${esc(p.id)}" onclick="staffPaymentForm(this.dataset.id)">Registrar pago</button></div></div>${table(['MES','CONCEPTO','FECHA DE PAGO','FORMA','REFERENCIA','IMPORTE'],pays.map(x=>`<tr><td>${esc(x.period)}</td><td>${esc(x.concept)}${x.liquidation?`<small>${x.liquidation.items.map(i=>esc(i.concept)+' '+money(i.amount)).join(' · ')}${x.liquidation.advances?' · Adelantos −'+money(x.liquidation.advances):''}</small>`:''}${x.note?`<small>${esc(x.note)}</small>`:''}</td><td>${esc(x.paidOn||'')}</td><td>${esc(x.method||'')}${x.parts&&x.parts.length>1?`<small>${x.parts.map(q=>esc(q.company)+' · '+esc(q.account)+' '+money(q.amount)).join(' · ')}</small>`:''}</td><td>${esc(x.reference)}</td><td>${money(x.amount)}</td></tr>`))}${pays.length?`<p class="muted">Total registrado: <b>${money(total)}</b></p>`:''}</section>`;
}
views.staff=function(){
 if(user.role!=='Dirección')return set(empty('Acceso reservado a Dirección'));
 if(co()==='Todas')return set(heading('DIRECCIÓN','Personal y haberes','Elegí una empresa (Obal o Villa Allende) para ver su personal.')+empty('Elegí una empresa arriba para ver las fichas.'));
 const list=companyRecords(db.staff);
 if(staffSel){const p=list.find(x=>x.id===staffSel);if(p)return set(staffDetail(p));staffSel=null}
 const last=id=>staffPaymentsOf(id).sort((a,b)=>String(b.paidOn||b.period).localeCompare(String(a.paidOn||a.period)))[0];
 set(heading('DIRECCIÓN','Personal y haberes','Ficha completa de cada persona, su carpeta de archivos y los pagos de haberes de '+esc(co())+'.',`<button class="primary" onclick="staffForm()">Agregar persona</button>`)
 +table(['PERSONA','PUESTO / SECTOR','ESTADO','ARCHIVOS','ÚLTIMO PAGO',''],list.map(p=>{const l=last(p.id);return `<tr><td>${esc(p.name)}<small>${esc(p.document||'DNI pendiente')}</small></td><td>${esc(p.position||'')}<small>${esc(p.area||'')}</small></td><td>${p.status==='Baja'?'<span class="pill red">Baja</span>':'<span class="pill green">Activo</span>'}</td><td>${staffFilesOf(p.id).length}</td><td>${l?esc(l.period)+' · '+money(l.amount):'<span class="muted">Sin pagos</span>'}</td><td><button data-id="${esc(p.id)}" onclick="staffOpen(this.dataset.id)">Abrir ficha</button></td></tr>`}))
 +`<h3>Pagos de haberes registrados · ${esc(co())}</h3>`+table(['PERSONA','MES','CONCEPTO','FECHA','FORMA','IMPORTE'],companyRecords(db.staffPayments).slice().sort((a,b)=>String(b.paidOn||b.period).localeCompare(String(a.paidOn||a.period))).map(x=>`<tr><td>${esc(db.staff.find(s=>s.id===x.staffId)?.name||'')}</td><td>${esc(x.period)}</td><td>${esc(x.concept)}</td><td>${esc(x.paidOn||'')}</td><td>${esc(x.method||'')}</td><td>${money(x.amount)}</td></tr>`))
 +`<div class="notice">Los pagos se registran como egresos de personal, separados de la deuda con proveedores. Este módulo guarda los importes ya liquidados: no calcula liquidaciones.</div>`);
};
