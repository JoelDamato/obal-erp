import {cp,mkdir,readdir,rm} from 'node:fs/promises';
await rm('public',{recursive:true,force:true});await mkdir('public');
for(const name of await readdir('dist'))if(/\.(js|css|png|svg|ico)$/.test(name)||['index.html','login.html','backlog-24nov.html','pruebas-local.html','prompt-carga-ia.txt','fonts','licenses','pendientes-implementacion.txt'].includes(name))await cp('dist/'+name,'public/'+name,{recursive:true});

// Immutable URLs only for public assets. Never cache HTML, session or ERP data.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
await mkdir('public/assets');
const assets=new Map();
async function version(file){
 if(assets.has(file))return assets.get(file);
 let bytes=await readFile('dist/'+file);
 if(file.endsWith('.css')){
  let text=bytes.toString();
  for(const [,font] of text.matchAll(/url\((fonts\/[\w.-]+)\)/g)){
   text=text.replaceAll('url('+font+')','url('+await version(font)+')');
  }
  bytes=Buffer.from(text);
 }
 const url='/assets/'+createHash('sha256').update(bytes).digest('hex').slice(0,20)+'-'+file.split('/').pop();
 await writeFile('public'+url,bytes);
 assets.set(file,url);
 return url;
}
for(const page of ['index.html','login.html']){
 let html=await readFile('dist/'+page,'utf8');
 const preloads=[];
 for(const [tag,file] of html.matchAll(/(?:src|href)="([\w.-]+\.(?:css|js))\?v=[\d-]+"/g)){
  const url=await version(file);
  html=html.replace(tag,tag.slice(0,tag.indexOf('"')+1)+url+'"');
  if(html.includes('data-app-src="'+url+'">'))preloads.push('<link rel="preload" href="'+url+'" as="script" fetchpriority="low">');
 }
 await writeFile('public/'+page,html.replace('</head>',preloads.join('')+'</head>'));
}
