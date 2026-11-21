(async()=>{const root=document.querySelector('#app');root.innerHTML='<div style="padding:48px;font:18px system-ui">OBAL · Cargando tu espacio…</div>';try{
 const response=await fetch('/api/session');if(response.status===401){location.replace('/login.html');return}if(!response.ok)throw Error();const session=await response.json();const r=await fetch('/api/state');if(!r.ok)throw Error();const state=await r.json();if(!state.payload)throw Error('Base vacía');
 localStorage.removeItem('obal-before-auth');
 localStorage.setItem('obal-demo-v1',JSON.stringify(state.payload));sessionStorage.setItem('obal-user',JSON.stringify(session.user));window.OBAL_BOOT={...session,revision:state.revision};
 for(const item of document.querySelectorAll('script[data-app-src]'))await new Promise((ok,bad)=>{const s=document.createElement('script');s.src=item.dataset.appSrc;s.onload=ok;s.onerror=bad;document.body.appendChild(s)});
 }catch{root.innerHTML='<div style="padding:48px;font:18px system-ui"><h1>No se pudo cargar OBAL</h1><p>Verificá la conexión. No se habilitaron operaciones sin los datos del servidor.</p><button onclick="location.reload()">Reintentar</button></div>'}})();
