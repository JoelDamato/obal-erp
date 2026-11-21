import {pool,root} from '../server/db.mjs';
import {readFile} from 'node:fs/promises';
try{await pool.query(await readFile(root+'/db/001-core.sql','utf8'));console.log('OBAL: esquema aplicado en Neon; credenciales omitidas.')}finally{await pool.end()}
