const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const nodes=new Map(),storage=new Map(),sessions=new Map();const stub=()=>({innerHTML:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},remove(){},setAttribute(){},getAttribute(){return ''},insertAdjacentHTML(){},showModal(){},close(){},focus(){},addEventListener(){},querySelector(){return stub()},querySelectorAll(){return []}});
const ctx={console,Intl,Date,Math,JSON,Number,String,Object,Array,Set,Blob,URL,structuredClone,setTimeout(){},document:{addEventListener(){},querySelector(s){if(!nodes.has(s))nodes.set(s,stub());return nodes.get(s)},querySelectorAll(){return []},body:{classList:{toggle(){}}},createElement(){return {click(){}}}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},sessionStorage:{getItem:k=>sessions.get(k)||null,setItem:(k,v)=>sessions.set(k,v),removeItem:k=>sessions.delete(k)},FormData:class{constructor(f){return Object.entries(f)}},assert};ctx.window=ctx;vm.createContext(ctx);
const scripts=[...fs.readFileSync('dist/index.html','utf8').matchAll(/src="([^?]+)\?/g)].map(m=>m[1]).filter(s=>!['table-viewport.js','sidebar-icons.js','example-operations.js','backend.js','bootstrap.js'].includes(s));
for(const s of scripts){if(s==='operations-nov11.js')vm.runInContext('render=()=>{};',ctx);vm.runInContext(fs.readFileSync('dist/'+s,'utf8'),ctx,{filename:s})}

vm.runInContext(`
render=()=>{};const ev=f=>({preventDefault(){},target:f});
function resetQA(){db=seed();user=profiles.direccion;documentView='invoiced';documentRendering=false;page='products';cart=[];}
let failures=0;function check(name,fn){resetQA();try{fn();console.log('PASS '+name)}catch(e){failures++;console.error('FAIL '+name+': '+e.message)}}
check('Central cannot edit stock limits',()=>{documentView='all';const before=pby(1).minStock;saveStockLimits(ev({minStock:'9',maxStock:'99'}),1);assert.equal(pby(1).minStock,before)});
check('Cashier cannot edit stock limits',()=>{user=profiles.caja;const before=pby(1).minStock;saveStockLimits(ev({minStock:'9',maxStock:'99'}),1);assert.equal(pby(1).minStock,before)});
check('Negative reservation rejected',()=>{const n=db.customerOrders.length;saveCustomerOrder(ev({product:'1',qty:'-10',hours:'24',client:'QA'}));assert.equal(db.customerOrders.length,n)});
check('Repeated mass price approval applies once',()=>{previewMass(ev({supplier:pby(1).supplier,material:'Todos',percent:'10'}));applyMass();const first=pby(1).prices[0];applyMass();assert.equal(pby(1).prices[0],first)});
check('Stale price preview rejected',()=>{previewMass(ev({supplier:pby(1).supplier,material:'Todos',percent:'10'}));pby(1).prices[0]=999;applyMass();assert.equal(pby(1).prices[0],999)});
check('Negative purchase quantity rejected',()=>{window.orderDraft=[{id:1}];const n=db.orders.length;saveOrder(ev({supplier:'QA',date:'2026-11-20',q0:'-2',c0:'20'}));assert.equal(db.orders.length,n)});
check('Repeated purchase submit applies once',()=>{orderForm([{id:1,qty:2,cost:20}]);const f={supplier:'QA',date:'2026-11-20',q0:'2',c0:'20'};saveOrder(ev(f));const n=db.orders.length;saveOrder(ev(f));assert.equal(db.orders.length,n)});
check('Other company reservation cannot be released',()=>{db.customerOrders.push({id:'QA',company:'Villa Allende',reserved:true,product:1,qty:3});pby(1).reserved['Villa Allende']=3;releaseOrder('QA');assert.equal(pby(1).reserved['Villa Allende'],3)});
check('Other company sale cannot be returned',()=>{db.sales.push({id:'QA',company:'Villa Allende',total:10,lines:[]});saveReturn(ev({reason:'QA'}),'QA');assert.ok(!db.sales.at(-1).returned)});
check('Other company order cannot be edited',()=>{db.customerOrders.push({id:'QA',company:'Villa Allende',prepared:false});updateOrder('QA','prepared',true);assert.equal(db.customerOrders.at(-1).prepared,false)});
if(failures)throw Error(failures+' adversarial cases failed');
`,ctx);

(async()=>{ctx.FileReader=class{readAsDataURL(){ctx.pendingReader=this}};await vm.runInContext(`(async()=>{resetQA();const before=JSON.stringify(pby(1).stock);const request=saveAdjustment(ev({id:'1',delta:'2',reason:'QA',note:'photo',photo:{size:5}}));db.company='Villa Allende';pendingReader.result='data:image/png;base64,QA';pendingReader.onload();await request;assert.equal(JSON.stringify(pby(1).stock),before);console.log('PASS async stock adjustment rejects a changed company');})()`,ctx)})().catch(e=>{console.error(e);process.exitCode=1});
