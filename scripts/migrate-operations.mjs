import {pool,root} from '../server/db.mjs';
import {readFile} from 'node:fs/promises';
try{await pool.query(await readFile(root+'/db/005-operations.sql','utf8'));console.log('Migración aditiva: importaciones, monitoreo y adjuntos.')}finally{await pool.end()}
