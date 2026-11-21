import {getMigrations} from 'better-auth/db/migration';
import {auth,ensureBootstrap} from '../server/auth.mjs';
import {pool,root} from '../server/db.mjs';
import {readFile} from 'node:fs/promises';
try{await pool.query(await readFile(root+'/db/002-access.sql','utf8'));const migration=await getMigrations(auth.options);await migration.runMigrations();await ensureBootstrap();console.log('OBAL: usuarios, sesiones, permisos e invitación inicial preparados. Enlace privado: private/ACTIVAR-ADMIN.txt');}finally{await pool.end()}
