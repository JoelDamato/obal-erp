import {pool,root} from '../server/db.mjs';import {readFile} from 'node:fs/promises';
try{await pool.query(await readFile(root+'/db/003-hardening.sql','utf8'));console.log('Migración aditiva de seguridad y mantenimiento aplicada.')}finally{await pool.end()}
