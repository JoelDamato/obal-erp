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
  saleClient='final';saleProduct=null;saleUnits=1;
  switchBranch(value);
 };
 const normalize=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 function search(input){
  const form=input.form,field=input.closest('label');
  const qty=document.querySelector('[name=qty]'),product=document.querySelector('[name=product]');
  qty.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing){
    e.preventDefault();
    if(!e.repeat)qty.form.requestSubmit();
   }
  };
  field.firstChild.textContent='Buscar producto';
  input.placeholder='Nombre, variante o código de barras';
  input.setAttribute('aria-label','Buscar producto');
  input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
  input.setAttribute('aria-controls','pos-results');
  form.classList.add('pos-search');
  form.querySelector('button').textContent='Buscar';
  const results=document.createElement('div');
  results.id='pos-results';results.setAttribute('role','listbox');
  form.append(results);
  let items=[],index=0,arrow=false;
  function close(){
   results.hidden=true;input.setAttribute('aria-expanded','false');
   input.removeAttribute('aria-activedescendant');
  }
  close();
  function select(i){
   const chosen=items[i];if(!chosen||!input.isConnected)return;
   product.value=chosen.id;qty.value='1';saleQuoteUpdate();
   close();input.value='';qty.focus();qty.select();
  }
  function highlight(){
   [...results.children].forEach((row,i)=>row.setAttribute('aria-selected',String(i===index)));
   const row=results.children[index];
   if(row){input.setAttribute('aria-activedescendant',row.id);row.scrollIntoView({block:'nearest'})}
  }
  function update(){
   const term=normalize(input.value);
   if(!term){items=[];return close()}
   const words=term.split(/\s+/);
   const priority=[],others=[];
   for(const p of db.products){
    const text=normalize([p.name,p.variant,p.brand,p.code,p.barcode,...(p.barcodes||[])].join(' '));
    if(!words.every(w=>text.includes(w)))continue;
    if(text.startsWith(term)||normalize(p.code)===term)priority.push(p);
    else if(others.length<30)others.push(p);
    if(priority.length===30)break;
   }
   items=priority.concat(others).slice(0,30);index=0;arrow=false;
   results.innerHTML=items.map((p,i)=>'<div role="option" id="pos-item-'+i+'"><span><b>'+esc(p.name)+'</b><small>'+esc([p.variant,p.code].filter(Boolean).join(' · '))+'</small></span><strong>'+money(automaticPrice(p,1,clientSelected().resale).unit)+'</strong></div>').join('')||'<small>Sin coincidencias. Probá con otro nombre o código.</small>';
   results.hidden=false;input.setAttribute('aria-expanded','true');
   if(items.length)highlight();
  }
  input.oninput=update;
  input.onfocus=()=>{if(input.value)update()};
  input.onblur=close;
  results.onmousedown=e=>e.preventDefault();
  results.onclick=e=>{const row=e.target.closest('[role=option]');if(row)select([...results.children].indexOf(row))};
  input.onkeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();close();input.value='';items=[];return}
   if(!['ArrowUp','ArrowDown'].includes(e.key)||!items.length)return;
   e.preventDefault();arrow=true;
   index=(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;highlight();
  };
  form.onsubmit=e=>{
   e.preventDefault();
   if(!input.value.trim())return input.focus();
   if(!arrow&&barcodeMatches(input.value.trim()).length)return scanProduct(e);
   if(items.length)return select(index);
   input.focus();input.select();toast('No se encontró el producto.');
  };
 }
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
  if(checkoutForm&&window.OBAL_BOOT?.pv6Panel&&(info?.enabled||co()==='Villa Allende')){
   checkoutForm.querySelector('button.primary').textContent='Confirmar venta';
   checkoutForm.elements.voucher.closest('label').hidden=true;
   if(!info?.enabled)checkoutForm.querySelector('[data-registry]').nextElementSibling.textContent='El cobro registra la venta. La emisión de Villa Allende todavía no está habilitada.';
  }
  search(input);
 };
})();
