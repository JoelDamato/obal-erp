import {cp,mkdir,readdir,rm} from 'node:fs/promises';
await rm('public',{recursive:true,force:true});await mkdir('public');
for(const name of await readdir('dist'))if(/\.(js|css|png|svg|ico)$/.test(name)||['index.html','login.html','backlog-24nov.html','pruebas-local.html','prompt-carga-ia.txt','fonts','licenses','pendientes-implementacion.txt'].includes(name))await cp('dist/'+name,'public/'+name,{recursive:true});
