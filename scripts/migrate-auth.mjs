import {getMigrations} from 'better-auth/db/migration';
import {auth,ensureBootstrap} from '../server/auth.mjs';
import {pool,root} from '../server/db.mjs';
import {readFile} from 'node:fs/promises';
try{for(const f of ['002-access.sql','003-hardening.sql','007-invite-expiry.sql'])await pool.query(await readFile(root+'/db/'+f,'utf8'));const migration=await getMigrations(auth.options);await migration.runMigrations();await ensureBootstrap();console.log('OBAL: usuarios, sesiones, permisos e invitación inicial preparados. Enlace privado: private/ACTIVAR-ADMIN.txt');}finally{await pool.end()}
