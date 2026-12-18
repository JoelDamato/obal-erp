function branchLists(){
 return (db.priceLists||[]).filter(r=>r.company===co());
}
function managePriceList(e){
 const f=values(e);
 if(user.role!=='Dirección'||!guard()||f.company!==co()||!['Obal','Villa Allende'].includes(co()))return toast('Revisá la sucursal');
 const lists=branchLists(),current=lists.find(r=>r.id===f.id);
 if((f.id||f.operation!=='save')&&!current)return toast('La lista ya no existe en esta sucursal');
 if(f.operation==='save'){
  const name=String(f.name||'').trim(),markup=commercialNumber(f.markup),automatic=f.automatic==='on';
  const minimum=automatic?commercialNumber(f.minimum):null;
  if(!name||name.length>60||/[<>\x00-\x1f]/.test(name))return toast('Ingresá un nombre válido de hasta 60 caracteres');
  if(lists.some(r=>r!==current&&r.name.toLowerCase()===name.toLowerCase()))return toast('Ya hay una lista con ese nombre');
  if(!Number.isFinite(markup)||markup<0||markup>10000||roundPrice(markup)!==markup)return toast('Revisá el recargo sobre costo');
  if(automatic&&(!Number.isFinite(minimum)||minimum<1||minimum>1e8||!Number.isInteger(minimum)))return toast('Ingresá una cantidad mínima entera desde 1');
  if(automatic&&lists.some(r=>r!==current&&r.automatic&&r.minimum===minimum))return toast('Otra lista ya usa esa cantidad mínima');
  const row={id:current?.id||crypto.randomUUID(),company:co(),name,markup,automatic,minimum};
  if(!automatic&&current?.token)row.token=current.token;
  if(current)db.priceLists[db.priceLists.indexOf(current)]=row;
  else (db.priceLists??=[]).push(row);
 }else if(f.operation==='remove'){
  db.priceLists=db.priceLists.filter(r=>r!==current);
 }else if(f.operation==='publish'&&!current.automatic&&!current.token){
  if(!db.products.some(p=>globalThis.obalListPrice(p,current.markup)))return toast('Confirmá el costo neto y el IVA de al menos un producto');
  current.token=crypto.randomUUID();
 }else if(f.operation==='revoke'&&current.token)delete current.token;
 else return toast('Acción de lista inválida');
 log('Listas de precios',f.operation+' · '+(current?.name||f.name));
 finish('Listas de precios actualizadas');
}
function listProductsWithPrice(markup){
 return db.products.map(p=>({p,price:globalThis.obalListPrice(p,markup)})).filter(x=>x.price!==null);
}
function priceListsPanel(editable){
 if(co()==='Todas')return '<div class="notice">Elegí una sucursal para ver sus listas.</div>';
 if(user.role!=='Dirección')return '';
 const ready=listProductsWithPrice(0).length;
 const rows=branchLists().sort((a,b)=>(b.minimum||0)-(a.minimum||0)).map(r=>{
  const id="'"+r.id+"'";
  const link=r.token?location.origin+'/api/listas/'+r.token:'';
  return `<tr><td><strong>${esc(r.name)}</strong><small>${esc(co())}</small></td><td>+${num(r.markup)}%</td>
   <td>${r.automatic?'Desde '+num(r.minimum)+' por artículo':link?'Enlace público activo':'Privada'}</td>
   <td><div class="actions"><button onclick="previewBranchList(${id})">Ver precios</button>
   ${link?`<a href="${link}" target="_blank" rel="noreferrer">Abrir</a><button onclick="copyPriceLink(${id})">Copiar enlace</button>`:''}
   ${editable?`<button onclick="editBranchList(${id})">Editar</button>
    ${r.automatic?'':`<button onclick="confirmListAction(${id},'${link?'revoke':'publish'}')">${link?'Desactivar enlace':'Crear enlace público'}</button>`}
    <button onclick="confirmListAction(${id},'remove')">Eliminar</button>`:''}</div></td></tr>`;
 });
 return `<section class="card"><div class="actions"><h3>Listas de ${esc(co())}</h3>
 ${editable?'<button class="primary" onclick="editBranchList()">+ Nueva lista</button>':''}</div>
 <p>Se calcula por unidad o kg sobre el costo sin IVA, con el recargo de la lista y el IVA del producto.</p>
 <p class="muted">${ready} de ${db.products.length} productos con costo neto e IVA confirmados. Los demás conservan sus precios base y quedan fuera del enlace.</p>
 ${rows.length?table(['LISTA','MARKUP','APLICACIÓN',''],rows):'<p>Creá una lista automática por cantidad o una lista para compartir con clientes.</p>'}
 </section>`;
}
function listFields(id,operation){
 return `<input type="hidden" name="company" value="${esc(co())}"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="operation" value="${operation}">`;
}
function editBranchList(id=''){
 const r=branchLists().find(x=>x.id===id)||{};
 modal(id?'Editar lista':'Nueva lista',`<form onsubmit="managePriceList(event)" oninput="updateListSample(this)">
 ${listFields(id,'save')}
 <label class="field">Nombre de la lista<input required maxlength="60" name="name" placeholder="Mayorista" value="${esc(r.name)}"></label>
 <label class="field">Markup sobre costo (%)<input required type="number" name="markup" min="0" max="10000" step="0.01" placeholder="30" value="${r.markup??''}"></label>
 <p class="notice" id="list-sample"></p>
 <label><input type="checkbox" name="automatic" ${r.automatic?'checked':''}> Aplicar automáticamente por cantidad</label>
 <label class="field" id="list-threshold">Cantidad mínima por artículo (unidades o kg)<input type="number" min="1" max="100000000" name="minimum" required value="${r.minimum??1}"></label>
 <p id="list-effect"></p><button class="primary">Guardar lista</button></form>`);
 updateListSample(document.querySelector('#list-sample').closest('form'));
}
function updateListSample(form){
 const fields=form.elements,auto=fields.automatic.checked,rate=commercialNumber(fields.markup.value);
 fields.minimum.disabled=!auto;
 document.querySelector('#list-threshold').style.display=auto?'':'none';
 const shared=branchLists().find(x=>x.id===fields.id.value)?.token;
 document.querySelector('#list-effect').textContent=auto?
  'En el POS gana el mínimo más alto alcanzado. Reventa conserva su precio especial.'+(shared?' Al guardar se desactivará el enlace público.':''):
  shared?'El enlace público se actualizará al guardar.':'Después de guardar podés generar un enlace público. Esta lista no cambia el POS.';
 const price=globalThis.obalListPrice({cost:100,netCostConfirmedValue:100,vatRate:21},rate);
 document.querySelector('#list-sample').textContent=price?'Ejemplo con $100 de costo e IVA del 21% → '+money(price)+' final.':'Ingresá el porcentaje de recargo para ver un ejemplo.';
}
function previewBranchList(id){
 const r=branchLists().find(x=>x.id===id);
 const rows=listProductsWithPrice(r.markup).map(({p,price})=>`<tr><td>${esc(p.name)}<small>${esc(p.variant)} · ${esc(p.code)}</small></td><td>${esc(p.unit)}</td><td>${money(price)}</td></tr>`);
 modal(esc(r.name),rows.length?table(['PRODUCTO','UNIDAD','PRECIO FINAL'],rows):'<p>Confirmá el costo sin IVA y el IVA en Precios base para ver los importes.</p>');
}
function confirmListAction(id,operation){
 const r=branchLists().find(x=>x.id===id);
 const text={publish:'Cualquier persona con el enlace podrá ver los productos y precios finales de esta lista. Se actualizan al cambiar el costo, el IVA o el recargo.',revoke:'El enlace actual dejará de funcionar.',remove:'Se eliminará la lista y dejará de aplicarse. Los enlaces que tenga quedarán desactivados.'};
 modal(esc(r.name),`<form onsubmit="managePriceList(event)">${listFields(id,operation)}<p>${text[operation]}</p><button class="primary">Confirmar</button></form>`);
}
async function copyPriceLink(id){
 const r=branchLists().find(x=>x.id===id);
 if(!r?.token)return;
 const url=location.origin+'/api/listas/'+r.token;
 try{await navigator.clipboard.writeText(url);toast('Enlace copiado')}catch{prompt('Copiá el enlace',url)}
}
