import {AppError} from './db.mjs';

// Server-owned routing. Never accept issuer, credentials or point from the browser.
export function profile(company){
 const env=process.env;
 if(company==='Obal')return {company,issuer:'30715204173',name:'OBAL S.R.L.',point:6,
  address:'Padre Mariani 191, Villa Allende, Córdoba',iibb:'281657640',
  credential:env.OBAL_ARCA_REGISTRY,setting:env.OBAL_WSFE_PV6,scope:'pv6'};
 if(company==='Villa Allende'){
  const raw=env.VILLA_ALLENDE_WSFE_POINT;
  const point=/^\d{1,5}$/.test(raw)&&Number(raw)===3?3:null;
  return {company,issuer:'30717588017',name:'Villa Allende Descartables S.A.S.',point,
   fiscalAddress:'Av. Goycoechea 2010, Villa Allende Parque, Villa Allende, Córdoba (5105)',
   iibb:'286923658',iibbRegime:'Local · Régimen mensual',
   credential:env.VILLA_ALLENDE_ARCA_REGISTRY,setting:'live',scope:'villa.wsfe'};
 }
 throw new AppError(403,'COMPANY','Seleccioná una sucursal autorizada.');
}
export function publicProfile(company){
 const {issuer,name,point,address,fiscalAddress,iibb,iibbRegime,credential}=profile(company);
 return {issuer,name,point,address,fiscalAddress,iibb,iibbRegime,registry:!!credential};
}
