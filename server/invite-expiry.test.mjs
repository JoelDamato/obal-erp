import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pool,root} from './db.mjs';
import {auth,createInvite,hashToken} from './auth.mjs';
import {activate,recoveryLink,revokeInvite} from './access.mjs';
import {collectBackup,encryptBackup,decryptBackup} from './backup.mjs';

const prefix='invite-expiry-'+randomUUID();
const admin={id:prefix,role:'Dirección',companies:['Obal','Villa Allende']};
const password=randomBytes(24).toString('hex');
const emailFor=suffix=>prefix+'-'+suffix+'@example.test';
const getToken=url=>new URLSearchParams(new URL(url).hash.slice(1)).get('activate');
let permanentToken,permanentEmail;

test.before(async()=>{
 const migration=await readFile(root+'/db/007-invite-expiry.sql','utf8');
 await pool.query(migration);
 await pool.query(migration); // Reapplying the migration must be harmless.
 await pool.query("INSERT INTO obal_members(user_id,role,companies) VALUES($1,'Dirección',$2)",[admin.id,JSON.stringify(admin.companies)]);
});

test('Permanent activation is explicitly authorized, bound to email, atomic and single-use',async()=>{
 permanentEmail=emailFor('permanent');
 const input={email:permanentEmail,role:'Dirección',companies:admin.companies,expiresNever:true};
 await assert.rejects(createInvite({...admin,role:'Caja'},input),e=>e.status===403);
 await assert.rejects(createInvite(admin,{...input,expiresNever:'true'}),e=>e.status===422);
 const invite=await createInvite(admin,input);
 permanentToken=getToken(invite.url);
 assert.equal(invite.expiresNever,true);
 await pool.query("UPDATE obal_invites SET created_at=now()-interval '10 years' WHERE token_hash=$1",[hashToken(permanentToken)]);
 const row=(await pool.query('SELECT expires_at FROM obal_invites WHERE token_hash=$1',[hashToken(permanentToken)])).rows[0];
 assert.equal(row.expires_at,null);
 await assert.rejects(activate({token:permanentToken,email:emailFor('other'),password,name:'QA'}),e=>e.code==='INVALID_INVITE');
 const payload={token:permanentToken,email:permanentEmail,password,name:'QA permanent'};
 const results=await Promise.all([activate(payload),activate(payload)]);
 assert.ok(results.every(r=>r.created));
 assert.equal((await pool.query('SELECT count(*)::int n FROM "user" WHERE email=$1',[permanentEmail])).rows[0].n,1);
 await assert.rejects(activate({...payload,password:password+'changed'}),e=>e.code==='INVALID_INVITE');
 assert.equal((await activate(payload)).replayed,true);
 assert.ok((await auth.api.signInEmail({body:{email:permanentEmail,password}})).token);
 await assert.rejects(createInvite(admin,input),e=>e.code==='ACCOUNT_EXISTS');
});

test('Default invitation stays 72 hours; expired and revoked invitations are rejected',async()=>{
 const email=emailFor('default');
 const invite=await createInvite(admin,{email,role:'Caja',companies:['Obal']});
 assert.equal(invite.expiresNever,false);
 const token=getToken(invite.url),hash=hashToken(token);
 const row=(await pool.query('SELECT extract(epoch FROM(expires_at-created_at))::int seconds FROM obal_invites WHERE token_hash=$1',[hash])).rows[0];
 assert.equal(row.seconds,72*3600);
 await pool.query("UPDATE obal_invites SET expires_at=now()-interval '1 second' WHERE token_hash=$1",[hash]);
 await assert.rejects(activate({token,email,password,name:'QA expired'}),e=>e.code==='INVALID_INVITE');
 const revokedEmail=emailFor('revoked');
 const permanent=await createInvite(admin,{email:revokedEmail,role:'Caja',companies:['Obal'],expiresNever:true});
 const revokedToken=getToken(permanent.url);
 await revokeInvite(admin,{id:hashToken(revokedToken)});
 await assert.rejects(activate({token:revokedToken,email:revokedEmail,password,name:'QA revoked'}),e=>e.code==='INVALID_INVITE');
});

test('Recovery remains expiring, invalidates sessions, and cannot become permanent',async()=>{
 const user=(await pool.query('SELECT id FROM "user" WHERE email=$1',[permanentEmail])).rows[0];
 const recovery=await recoveryLink(admin,{id:user.id});
 const token=new URLSearchParams(new URL(recovery.url).hash.slice(1)).get('reset');
 const hash=hashToken(token);
 const row=(await pool.query('SELECT extract(epoch FROM(expires_at-created_at))::int seconds FROM obal_invites WHERE token_hash=$1',[hash])).rows[0];
 assert.equal(row.seconds,3600);
 await assert.rejects(pool.query('UPDATE obal_invites SET expires_at=NULL WHERE token_hash=$1',[hash]),e=>e.code==='23514');
 const newPassword=password+'reset';
 await activate({token,email:permanentEmail,password:newPassword,kind:'reset'});
 assert.equal((await pool.query('SELECT count(*)::int n FROM "session" WHERE "userId"=$1',[user.id])).rows[0].n,0);
 await assert.rejects(auth.api.signInEmail({body:{email:permanentEmail,password}}));
 assert.ok((await auth.api.signInEmail({body:{email:permanentEmail,password:newPassword}})).token);
 await assert.rejects(activate({token:permanentToken,email:permanentEmail,password,name:'QA'}),e=>e.code==='INVALID_INVITE');
});

test('Permanent invitation survives backup encryption and the restore SQL representation',async()=>{
 const client=await pool.connect();
 try{
  const data=await collectBackup(client),key=randomBytes(32).toString('hex');
  const decoded=decryptBackup(encryptBackup(data,key),key);
  const row=decoded.tables.obal_invites.find(i=>i.token_hash===hashToken(permanentToken));
  assert.equal(row.expires_at,null);
  // Use restoreBackup's json_populate_recordset path without replacing the shared QA database.
  await client.query('CREATE TEMP TABLE invite_expiry_restore (LIKE obal_invites INCLUDING ALL)');
  await client.query('INSERT INTO invite_expiry_restore SELECT * FROM json_populate_recordset(NULL::obal_invites,$1::json)',[JSON.stringify([row])]);
  assert.equal((await client.query('SELECT expires_at FROM invite_expiry_restore')).rows[0].expires_at,null);
 }finally{
  await client.query('DROP TABLE IF EXISTS invite_expiry_restore');
  client.release();
 }
});

test.after(async()=>{
 const ids=(await pool.query('SELECT id FROM "user" WHERE email LIKE $1',[prefix+'-%@example.test'])).rows.map(r=>r.id);
 await pool.query('DELETE FROM "session" WHERE "userId"=ANY($1)',[ids]);
 await pool.query('DELETE FROM account WHERE "userId"=ANY($1)',[ids]);
 await pool.query('DELETE FROM obal_members WHERE user_id=ANY($1)',[[...ids,admin.id]]);
 await pool.query('DELETE FROM obal_access_audit WHERE actor_id=ANY($1)',[[...ids,admin.id]]);
 await pool.query('DELETE FROM obal_invites WHERE created_by=$1',[admin.id]);
 await pool.query('DELETE FROM "user" WHERE id=ANY($1)',[ids]);
 await pool.end();
});
