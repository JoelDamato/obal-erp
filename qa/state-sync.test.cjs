const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('Sparse acknowledgements retain catalog, reject stale refresh, and do not advance full-state cursor',async()=>{
 const src=fs.readFileSync('dist/backend.js','utf8'),fn=src.slice(src.indexOf(' function accept('),src.indexOf('\n window.obalApi='));const calls=[];
 const ctx={revision:10,observedRevision:10,db:{company:'Obal',products:[{id:1,stock:5},{id:2,stock:8}]},co:()=> 'Obal',localFields:[],boot:{user:{companies:['Obal'],role:'Caja'}},request:path=>{calls.push(path);return new Promise(()=>{})},Map,Set,Array,Object,String};vm.createContext(ctx);vm.runInContext(fn,ctx);
 ctx.out={revision:12,partialProducts:true,payload:{products:[{id:1,stock:4}],sales:[{id:'V1'}]}};vm.runInContext('accept(out)',ctx);assert.equal(ctx.db.products.length,2);assert.equal(ctx.revision,10);assert.equal(ctx.observedRevision,12);
 ctx.out={revision:11,payload:{products:[{id:1,stock:5},{id:2,stock:7}]}};vm.runInContext('accept(out)',ctx);assert.equal(ctx.db.products[0].stock,4);
 ctx.out={revision:12,payload:{products:[{id:1,stock:4},{id:2,stock:6}]}};vm.runInContext('accept(out)',ctx);assert.equal(ctx.db.products[1].stock,6);assert.equal(ctx.revision,12);assert.equal(calls.length,0);ctx.out={revision:13,baseRevision:12,partialProducts:true,payload:{products:[{id:1,stock:3}]}};vm.runInContext('accept(out)',ctx);assert.equal(ctx.revision,13);assert.equal(ctx.db.products[1].stock,6);
});

test('Compact history acknowledgements preserve unrelated rows, dedupe replay and require a full refresh',()=>{
 const src=fs.readFileSync('dist/backend.js','utf8'),fn=src.slice(src.indexOf(' function accept('),src.indexOf('\n window.obalApi='));
 const ctx={revision:10,observedRevision:10,db:{company:'Obal',products:[{id:1,stock:5},{id:2,stock:8}],sales:[{id:'OLD'}],movements:[{reason:'OLD'}]},co:()=> 'Obal',localFields:[],boot:{user:{companies:['Obal'],role:'Caja'}},Map,Set,Array,Object,String};vm.createContext(ctx);vm.runInContext(fn,ctx);
 ctx.out={revision:11,baseRevision:10,partialProducts:true,partialState:true,payload:{company:'Obal',products:[{id:1,stock:4}],sales:[{id:'NEW'}]}};vm.runInContext('accept(out);accept(out)',ctx);assert.equal(ctx.db.products.length,2);assert.equal(ctx.db.sales.length,2);assert.equal(ctx.db.movements.length,1);assert.equal(ctx.revision,10);assert.equal(ctx.observedRevision,11);
});
