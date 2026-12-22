(()=>{
 const root=document.documentElement, key='obal:hide-nav';
 if(!root?.classList||!window.OBAL_BOOT)return;
 root.classList.toggle('nav-hidden',localStorage.getItem(key)==='1');
 const renderApp=render;
 render=function(){
  renderApp();
  const bar=document.querySelector('.topbar'),side=document.querySelector('.sidebar');
  if(!bar||!side||bar.querySelector('.nav-toggle'))return;
  side.id='main-nav';
  const btn=document.createElement('button');
  btn.className='nav-toggle';
  btn.setAttribute('aria-controls',side.id);
  btn.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M9 4v16m-4-11h1m-1 3h1m-1 3h1"/></svg>';
  const sync=()=>{
   const hidden=root.classList.contains('nav-hidden');
   btn.title=hidden?'Mostrar menú':'Ocultar menú';
   btn.setAttribute('aria-label',btn.title);
   btn.setAttribute('aria-expanded',String(!hidden));
  };
  btn.onclick=()=>{localStorage.setItem(key,root.classList.toggle('nav-hidden')?'1':'0');sync()};
  sync();bar.prepend(btn);
  const logo=side.querySelector('.logo');
  if(logo)logo.innerHTML='<span>OBAL</span><small>DESCARTABLES</small>';
 };
 const switchBranch=changeCompany;
 changeCompany=function(value){
  if(value===co())return;
  if(cart.length||activeOrder){
   const sel=document.querySelector('.topbar select[aria-label="Empresa"]');
   if(sel)sel.value=co();
   return toast('Terminá o vaciá la venta antes de cambiar de sucursal.');
  }
  fiscalDraft={cuit:'',condition:'Consumidor final',type:'Ticket demo',vat:21};
  saleClient='final';saleReference='';saleProduct=null;saleUnits=1;
  switchBranch(value);
 };
 const normalize=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 // Tolerate a single typo, omitted letter or transposition, never approximate numbers.
 function near(a,b){
  if(a.length<4||Math.abs(a.length-b.length)>1||/\d/.test(a+b))return false;
  if(a.length>b.length)return near(b,a);
  let i=0;while(i<a.length&&a[i]===b[i])i++;
  if(a.length!==b.length)return a.slice(i)===b.slice(i+1);
  return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
 }
 let source,entries;
 function matches(term){
  if(source!==db.products){
   source=db.products;
   entries=source.map(p=>{
    const name=normalize(p.name),code=normalize(p.code);
    const text=normalize([name,p.variant,p.brand,code,p.barcode,...(p.barcodes||[])].join(' '));
    return {p,name,code,text,codes:productCodes(p),words:text.split(' ')};
   });
  }
  const query=term.split(' '),hits=[],numeric=/^\d+$/.test(term);
  for(const row of entries){
   if(numeric){
    let score=0;
    for(const code of row.codes){
     if(code===term){score=100;break}
     if(term.length===5&&code.endsWith(term))score=Math.max(score,90);
     else if(code.startsWith(term))score=Math.max(score,70);
     else if(code.includes(term))score=Math.max(score,50);
    }
    if(score){hits.push({p:row.p,score});continue}
   }
   let score=row.code===term||row.name===term?100:row.name.startsWith(term)?35:0;
   let valid=true;
   for(const q of query){
    if(row.words.includes(q))score+=12;
    else if(row.words.some(w=>w.startsWith(q)))score+=8;
    else if(row.text.includes(q))score+=4;
    else if(q.length>=4&&row.words.some(w=>near(q,w)))score-=50;
    else{valid=false;break}
   }
   if(valid)hits.push({p:row.p,score:numeric?1:score});
  }
  return hits.sort((a,b)=>b.score-a.score).slice(0,30).map(hit=>hit.p);
 }
 function search(input,box=false){
  const form=input.form,field=input.closest('label');
  const qty=document.querySelector(box?'#order-qty':'[name=qty]'),product=document.querySelector(box?'#order-product':'[name=product]');
  const add=box?form.querySelector('[onclick="addOrderLine()"]'):qty.form.querySelector('button.primary');
  const quote=box?null:document.querySelector('#sale-quote');
  const container=box?field:form;
  const find=box?form.querySelector('[onclick="scanBoxProduct()"]'):form.querySelector('button');
  field.firstChild.textContent='Buscar producto';
  input.placeholder='Nombre, código de barras o últimos 5 dígitos';
  input.setAttribute('aria-label','Buscar producto');
  input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
  container.classList.add('pos-search');
  find.remove();
  const results=document.createElement('div');
  results.className='pos-results';results.id=box?'order-results':'pos-results';results.setAttribute('role','listbox');
  input.setAttribute('aria-controls',results.id);
  container.append(results);
  let items=[],index=0,arrow=false;
  function close(){
   results.hidden=true;input.setAttribute('aria-expanded','false');
   input.removeAttribute('aria-activedescendant');
  }
  function reset(){
   product.value='';qty.disabled=true;add.disabled=true;
   if(quote)quote.hidden=true;
   items=[];close();
  }
  reset();
  function select(chosen){
   if(!chosen||!input.isConnected)return;
   product.value=chosen.id;qty.value='1';qty.disabled=false;add.disabled=false;
   if(quote){quote.hidden=false;saleQuoteUpdate()}
   close();input.value=[chosen.name,chosen.variant,chosen.code].filter(Boolean).join(' · ');
   qty.focus();qty.select();
  }
  function highlight(){
   [...results.children].forEach((row,i)=>row.setAttribute('aria-selected',String(i===index)));
   const row=results.children[index];
   if(row){input.setAttribute('aria-activedescendant',row.id);row.scrollIntoView({block:'nearest'})}
  }
  function update(){
   reset();
   const term=normalize(input.value);
   if(!term)return;
   items=matches(term);index=0;arrow=false;
   results.innerHTML=items.map((p,i)=>'<div role="option" id="'+results.id+'-'+i+'"><span><b>'+esc(p.name)+'</b><small>'+esc([p.variant,p.code,...productCodes(p).filter(c=>c!==String(p.code)&&c.includes(term))].filter(Boolean).join(' · '))+'</small></span><strong>'+money(automaticPrice(p,1,box?false:clientSelected().resale).unit)+'</strong></div>').join('')||'<small>Sin coincidencias. Probá con otro nombre o código.</small>';
   results.hidden=false;input.setAttribute('aria-expanded','true');
   if(items.length)highlight();
  }
  function choose(){
   if(product.value){qty.focus();qty.select();return}
   const exact=barcodeMatches(input.value.trim());
   const digits=input.value.trim();
   if(!arrow&&/^\d{5}$/.test(digits)&&items.filter(p=>productCodes(p).some(c=>c.endsWith(digits))).length>1){
    toast('Hay varios productos con esa terminación. Elegí uno con las flechas o hacé clic.');
    return;
   }
   if(!arrow&&exact.length){
    if(exact.length===1&&exact[0].unit==='kg')return select(exact[0]);
    if(box){scanBoxProduct();if(!input.value)reset();return}
    return scanProduct({preventDefault(){}});
   }
   if(!arrow&&/^\d{6,}$/.test(digits)&&!items.some(p=>productCodes(p).some(c=>c.includes(digits)))){
    input.select();toast('Código no registrado. Revisá el artículo.');return;
   }
   if(items.length)return select(items[index]);
   input.focus();input.select();toast('No se encontró el producto.');
  }
  qty.onkeydown=e=>{
   if(e.key!=='Enter'||e.isComposing)return;
   e.preventDefault();
   if(!e.repeat){if(box)add.click();else qty.form.requestSubmit()}
  };
  if(box){
   add.onclick=()=>{
    const p=pby(product.value),n=Number(qty.value);
    if(!p||!Number.isFinite(n)||n<=0||p.unit==='un'&&!Number.isInteger(n))return toast('Cantidad inválida');
    addOrderLine();input.value='';qty.value='1';reset();input.focus();
   };
  }else form.onsubmit=e=>{e.preventDefault();choose()};
  input.oninput=update;
  input.onfocus=()=>{if(product.value)input.select();else if(input.value)update()};
  input.onblur=close;
  results.onmousedown=e=>e.preventDefault();
  results.onclick=e=>{const row=e.target.closest('[role=option]');if(row)select(items[[...results.children].indexOf(row)])};
  input.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(!e.repeat)choose();return}
   if(e.key==='Escape'){e.preventDefault();input.value='';reset();return}
   if(!['ArrowUp','ArrowDown'].includes(e.key)||!items.length||results.hidden)return;
   e.preventDefault();arrow=true;
   index=(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;highlight();
  };
 }
 const order=customerOrderForm;
 customerOrderForm=function(){
  order();
  const input=document.querySelector('#box-barcode');
  if(input){search(input,true);input.focus()}
 };
 const sales=views.sales;
 views.sales=function(){
  sales();
  const input=document.querySelector('#content input[name=barcode]');
  if(!input)return;
  const info=window.OBAL_BOOT?.issuers?.[co()];
  const content=document.querySelector('#content'),heading=content.querySelector('.heading');
  const session=content.querySelector(':scope > .notice');
  const branch=info?info.name:co();
  const state=info?.enabled?'ARCA · PV '+String(info.point).padStart(5,'0'):'Sin emisión fiscal';
  if(heading){
   heading.querySelector('h1').textContent='Punto de venta';
   heading.querySelector('.eyebrow').textContent=branch;
   heading.querySelector('.muted').textContent=info?'CUIT '+info.issuer.replace(/^(..)(........)(.)$/,'$1-$2-$3')+'   ·   '+state:'Seleccioná una sucursal para operar';
   const cash=heading.querySelector('[onclick="cashForm()"]');
   if(cash)cash.textContent=myCashSession()?'Mi sesión':'Abrir mi caja';
   session?.remove();
  }
  const add=document.querySelector('form[onsubmit="addCart(event)"]');
  const tip=add?.nextElementSibling;
  if(tip?.matches('.muted'))tip.textContent='↑ ↓ Elegir producto   ·   Enter Cantidad   ·   Enter Agregar   ·   Esc Limpiar búsqueda';
  const checkoutForm=document.querySelector('form[onsubmit="checkout(event)"]');
  const customer=document.querySelector('#content .pos-customer');
  if(checkoutForm){
   const select=checkoutForm.elements.payment;
   select.name='collectionChoice';
   select.setAttribute('aria-label','Medio de cobro y cuenta');
   select.replaceChildren(new Option('Efectivo','Efectivo'));
   const add=(label,method,bankId='')=>{
    const option=new Option(label,bankId?bankId+'|'+method:method);
    option.dataset.bank=bankId;option.dataset.method=method;select.add(option);
   };
   for(const bank of companyRecords(db.bankAccounts)){
    if(bank.company===co())for(const m of bankMethods(bank))add(bank.name+' · '+m,m,bank.id);
   }
   for(const m of collectionOptions)add(m+' · Destino pendiente',m);
   select.insertAdjacentHTML('afterend','<input type="hidden" name="payment"><input type="hidden" name="bankId">');
   select.onchange=()=>{
    const option=select.selectedOptions[0];
    checkoutForm.elements.payment.value=option.dataset.method||'Efectivo';
    checkoutForm.elements.bankId.value=option.dataset.bank||'';
    checkoutForm.elements.cashPart.closest('label').style.display=option.dataset.method==='Mixto'?'':'none';
   };
   select.onchange();
  }
  if(checkoutForm&&customer)checkoutForm.prepend(customer);
  if(checkoutForm&&window.OBAL_BOOT?.pv6Panel&&(info?.enabled||(co()==='Villa Allende'&&!info?.point))){
   checkoutForm.querySelector('button.primary').textContent='Confirmar venta';
   checkoutForm.elements.voucher.closest('label').hidden=true;
   if(!info?.enabled)checkoutForm.querySelector('[data-registry]').nextElementSibling.textContent='El cobro registra la venta. La emisión de Villa Allende todavía no está habilitada.';
  }
  search(input);
  syncPosView();
 };
})();

function syncPosView(){
 const history=document.querySelector('#pos-history');
 if(!history)return;
 const central=documentView==='all',panel=document.querySelector('#pos-checkout')?.closest('.two');
 if(!panel)return;
 const details=history.closest('details');
 if(central){
  if(panel.contains(document.activeElement))panel.posFocus=document.activeElement;
  if(document.querySelector('#modal[open]'))closeModal();
  if(!document.querySelector('#central-pos'))panel.insertAdjacentHTML('beforebegin',
   `<section id="central-pos" class="card"><h2>Central · Solo consulta</h2><p>Historial conjunto de ventas de Demo y ARCA. Para vender, elegí una vista operativa.</p><div class="actions"><button onclick="changeDocumentView('invoiced')">OBAL · ⌥ 1</button><button onclick="changeDocumentView('pending')">Facturas 2 · ⌥ 2</button></div></section>`);
 }else document.querySelector('#central-pos')?.remove();
 panel.inert=central;
 panel.classList.toggle('pos-consultation',central);
 if(details)details.open=central;
 history.querySelector('h3').textContent=central?'Ventas y comprobantes · Demo y ARCA':'Ventas confirmadas · comprobantes y correcciones';
 if(!central&&panel.posFocus){panel.posFocus.focus({preventScroll:true});panel.posFocus=null}
}
