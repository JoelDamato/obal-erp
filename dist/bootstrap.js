(async()=>{
 const root=document.querySelector('#app'),loading=document.querySelector('#obal-loading');
 const message=loading.querySelector('p');
 window.OBAL_LOADING=true;
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),30000);
 try{
  const response=await fetch('/api/session?initial=1',{cache:'no-store',signal:controller.signal});
  if(response.status===401){location.replace('/login.html');return}
  if(!response.ok)throw Error('Sesión no disponible');
  const {initial:state,...session}=await response.json();
  if(!state?.payload)throw Error('Base vacía');
  localStorage.removeItem('obal-before-auth');
  localStorage.removeItem('obal-demo-v1');
  sessionStorage.setItem('obal-user',JSON.stringify(session.user));
  window.OBAL_BOOT={...session,revision:state.revision,payload:state.payload};
  message.textContent='Preparando los paneles…';
  // Download concurrently, execute classic scripts in document order.
  const scripts=[...document.querySelectorAll('script[data-app-src]')].filter(item=>
   !item.dataset.roles||item.dataset.roles.split(',').includes(session.user.role));
  await Promise.all(scripts.map(item=>new Promise((ok,bad)=>{
   const s=document.createElement('script');
   s.async=false;s.src=item.dataset.appSrc;s.onload=ok;s.onerror=bad;
   controller.signal.addEventListener('abort',bad,{once:true});
   document.body.appendChild(s);
  })));
  root.inert=false;window.OBAL_LOADING=false;
  render();
 }catch{
  window.OBAL_LOADING=true;
  root.innerHTML='<section class="boot-error" role="alert"><h1>No se pudo cargar OBAL</h1><p>Revisá tu conexión e intentá de nuevo.</p><button onclick="location.reload()">Reintentar</button></section>';
 }finally{
  clearTimeout(timeout);
  loading.remove();root.inert=false;root.removeAttribute('aria-busy');
 }
})();
