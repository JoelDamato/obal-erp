(()=>{
 if(!window.OBAL_BOOT)return;
 const indicator=document.querySelector('#panel-loading');
 if(!indicator)return;
 const label=indicator.querySelector('span');
 const active=new Map();
 function refresh(){
  const pending=[...active.values()].filter(item=>item.host?.isConnected);
  indicator.hidden=!pending.length;
  label.textContent=pending.at(-1)?.text||'';
 }
 function start(text){
  const id=Symbol();
  active.set(id,{host:document.querySelector('#content')||document.body,text});
  refresh();
  return ()=>{active.delete(id);refresh()};
 }
 // Only signal foreground navigation. Background sync never covers the POS.
 document.addEventListener('click',event=>{
  const button=event.target.closest('.nav button');
  if(!button)return;
  const text='Cargando '+button.textContent.trim()+'…';
  queueMicrotask(()=>{
   const end=start(text);
   requestAnimationFrame(()=>requestAnimationFrame(end));
  });
 },true);
 const renderPage=render;
 render=function(){try{return renderPage()}finally{refresh()}};
 const request=window.obalApi;
 const pending=new Map();
 window.obalApi=async(path,method='GET',data)=>{
  const read=method==='GET'||(path==='/api/fiscal/pv6'&&['status','settings','check'].includes(data?.action));
  if(!read)return request(path,method,data);
  const end=start(path.startsWith('/api/fiscal/')?'Consultando facturación…':'Cargando datos…');
  // Coalesce identical in-flight panel reads only. Never cache responses or mutations.
  const key=method==='GET'&&['/api/operations/status','/api/operations/status?summary=1','/api/access/users','/api/access/invites'].includes(path)?path:null;
  try{
   if(!key)return await request(path,method,data);
   if(!pending.has(key))pending.set(key,request(path,method,data).finally(()=>pending.delete(key)));
   return await pending.get(key);
  }finally{end()}
 };
})();
