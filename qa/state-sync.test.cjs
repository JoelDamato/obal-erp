const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('Sparse acknowledgements retain catalog, reject stale refresh, and do not advance full-state cursor',async()=>{
 const src=fs.readFileSync('dist/backend.js','utf8'),fn=src.slice(src.indexOf(' function accept('),src.indexOf('\n window.obalApi='));const calls=[];
 const ctx={revision:10,observedRevision:10,db:{company:'Obal',products:[{id:1,stock:5},{id:2,stock:8}]},co:()=> 'Obal',localFields:[],boot:{user:{companies:['Obal'],role:'Caja'}},request:path=>{calls.push(path);return new Promise(()=>{})},Map,Object,String};vm.createContext(ctx);vm.runInContext(fn,ctx);
 ctx.out={revision:12,partialProducts:true,payload:{products:[{id:1,stock:4}],sales:[{id:'V1'}]}};vm.runInContext('accept(out)',ctx);assert.equal(ctx.db.products.length,2);assert.equal(ctx.revision,10);assert.equal(ctx.observedRevision,12);
 ctx.out={revision:11,payload:{products:[{id:1,stock:5},{id:2,stock:7}]}};vm.runInContext('accept(out)',ctx);assert.equal(ctx.db.products[0].stock,4);
 ctx.out={revision:12,payload:{products:[{id:1,stock:4},{id:2,stock:6}]}};vm.runInContext('accept(out)',ctx);assert.equal(ctx.db.products[1].stock,6);assert.equal(ctx.revision,12);assert.equal(calls.length,0);ctx.out={revision:13,baseRevision:12,partialProducts:true,payload:{products:[{id:1,stock:3}]}};vm.runInContext('accept(out)',ctx);assert.equal(ctx.revision,13);assert.equal(ctx.db.products[1].stock,6);
});
