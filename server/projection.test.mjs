import test from 'node:test';
import assert from 'node:assert/strict';
import {projectState,projectFreshState} from './commands.mjs';
for(const role of ['Dirección','Caja','Administración','Depósito','Coordinación','Compras y stock']){
 test('Fresh snapshot preserves branch and role redaction for '+role,()=>{
  const actor={id:'me',role,companies:['Obal']};
  const state={revision:7,payload:{company:'Villa Allende',__history:{chunks:{}},
   products:[{id:1,stock:{Obal:8,'Villa Allende':42},reserved:{Obal:1,'Villa Allende':2}}],
   treasuryEntries:[{company:'Obal'}],sales:[{company:'Obal',userId:'me'},{company:'Obal',userId:'other'},{company:'Villa Allende',userId:'me'}]}};
  const original=structuredClone(state),expected=projectState(state,actor);
  assert.deepEqual(state,original);
  const actual=projectFreshState(state,actor);
  assert.deepEqual(actual,expected);
  assert.equal(actual.payload.products[0].stock['Villa Allende'],undefined);
  assert.ok(actual.payload.sales.every(s=>s.company==='Obal'));
  if(role==='Caja')assert.equal(actual.payload.sales.length,1);
  if(!['Administración','Dirección'].includes(role))assert.deepEqual(actual.payload.treasuryEntries,[]);
 });
}
