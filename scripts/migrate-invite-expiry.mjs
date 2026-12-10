import {pool,root} from '../server/db.mjs';
import {readFile} from 'node:fs/promises';
try{
 await pool.query(await readFile(root+'/db/007-invite-expiry.sql','utf8'));
 console.log('OBAL: invitaciones de activación sin vencimiento habilitadas; recuperación conserva su vencimiento.');
}finally{await pool.end()}
