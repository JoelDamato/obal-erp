// Qué de tesorería ve cada rol. Sólo Dirección y Administración ven el panel mensual:
// a los demás se les vacían los movimientos y saldos, y se les sacan del registro de
// actividad las líneas de tesorería (antes Coordinación y Compras veían importes ahí).
export const treasuryRoles=['Dirección','Administración'];
export function isTreasuryAudit(row){return /^Tesorería\b/.test(String(row?.action||''))}
export function hideTreasury(payload,role){
 if(!payload||treasuryRoles.includes(role))return payload;
 payload.treasuryEntries=[];payload.treasuryOpenings=[];
 if(Array.isArray(payload.audit))payload.audit=payload.audit.filter(r=>!isTreasuryAudit(r));
 return payload;
}
