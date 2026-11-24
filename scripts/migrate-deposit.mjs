import {pool,root} from '../server/db.mjs';import {readFile} from 'node:fs/promises';
try{await pool.query('BEGIN');await pool.query(await readFile(root+'/db/006-deposit-role.sql','utf8'));await pool.query('COMMIT');console.log('Rol Depósito habilitado; no se modificaron usuarios.')}catch(e){await pool.query('ROLLBACK');throw e}finally{await pool.end()}
