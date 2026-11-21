import {execFileSync} from 'node:child_process';import {readFile,stat} from 'node:fs/promises';import {parseEnv} from 'node:util';
const secrets=[];for(const f of ['.env','.env.development','.env.qa','.env.restore'])try{for(const [key,value]of Object.entries(parseEnv(await readFile(f,'utf8'))))if(/DATABASE_URL|SECRET|TOKEN|BACKUP_KEY/.test(key)&&value.length>=12)secrets.push(value)}catch{}
try{const s=await readFile('private/ACCESO-SCALO.txt','utf8');const pass=s.match(/Contraseña: (.+)/)?.[1];if(pass)secrets.push(pass)}catch{}
try{secrets.push((await readFile('private/backup-key.txt','utf8')).trim())}catch{}
const files=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);const hits=[];for(const file of new Set(files)){try{if((await stat(file)).size>5e6)continue;const text=await readFile(file,'utf8');if(secrets.some(s=>text.includes(s)))hits.push(file)}catch{}}
if(hits.length){console.error('Credenciales detectadas en archivos publicables:',hits);process.exitCode=1}else console.log('PASS: no se encontraron las credenciales configuradas en archivos versionables.');
