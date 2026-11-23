import {tx} from './db.mjs';
import {persistPayload} from './persist.mjs';
import {validateState} from './store.mjs';
export function releaseExpired(payload,now=Date.now()){
 let count=0;for(const order of payload.customerOrders||[]){if(!order.reserved||order.saleId||!order.expiresAt||Date.parse(order.expiresAt)>now||!Number.isFinite(Date.parse(order.expiresAt)))continue;
  for(const line of order.lines||[]){const p=payload.products.find(p=>p.id===line.id);const qty=line.reservedQty||0;if(!p||!Number.isFinite(qty)||qty<0||(p.reserved?.[order.company]||0)<qty)throw Error('Reserva inconsistente: '+order.id);p.reserved[order.company]=Math.round(((p.reserved[order.company]||0)-qty)*100)/100;line.reservedQty=0;}
  order.reserved=false;order.reservationExpired=true;(order.history??=[]).push({at:new Date(now).toISOString(),by:'Sistema',action:'Reserva vencida'});count++;
 }
 return count;
}
let nextCheckAt=0,pending;
export async function maintain({force=false}={}){
 if(!force&&Date.now()<nextCheckAt)return {skipped:true};
 if(!force&&pending)return pending;
 const work=runMaintenance(force).then(({nextCheck,...result})=>{if(nextCheck)nextCheckAt=nextCheck;return result});
 if(force)return work;
 pending=work;try{return await work}finally{pending=null}
}
async function runMaintenance(force){return tx(async c=>{
 if(!(await c.query('SELECT pg_try_advisory_xact_lock(7311801) AS locked')).rows[0].locked)return {busy:true};
 const last=(await c.query("SELECT at FROM obal_maintenance WHERE id='reservations'")).rows[0];if(!force&&last&&Date.now()-Date.parse(last.at)<60000)return {skipped:true,nextCheck:Date.parse(last.at)+60000};
 const row=(await c.query("SELECT revision,payload FROM obal_state WHERE id='main' FOR UPDATE")).rows[0];let released=0;
 if(row){const after=structuredClone(row.payload);released=releaseExpired(after);const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const dateChanged=after.planning&&after.planning.date!==today;if(dateChanged)after.planning.date=today;if(released||dateChanged){validateState(after);await persistPayload(c,row.payload,after,row.revision+1);await c.query("INSERT INTO obal_access_audit(actor_id,action,detail) VALUES('system','reservations-expired',$1)",[{released}]);}}
 await c.query("INSERT INTO obal_maintenance(id,detail) VALUES('reservations',$1) ON CONFLICT(id) DO UPDATE SET at=now(),detail=excluded.detail",[{released}]);
 await c.query("DELETE FROM obal_rate_limits WHERE expires_at<now()-interval '1 day'");
 await c.query("DELETE FROM obal_snapshots WHERE created_at<now()-interval '30 days' AND revision NOT IN (SELECT revision FROM obal_snapshots ORDER BY revision DESC LIMIT 100)");
 await c.query("DELETE FROM obal_operational_events WHERE resolved_at IS NOT NULL AND at<now()-interval '30 days'");
 return {released,nextCheck:Date.now()+60000};
 });}
