/* Durable per-user outbox. Never discard an uncertain operation or replace its ID. */
(function(root){
 function create(storage,userId){const prefix='obal-outbox:'+userId+':';return {
  put(command){const value=JSON.stringify(command);storage.setItem(prefix+command.requestId,value);if(storage.getItem(prefix+command.requestId)!==value)throw Error('No se pudo conservar la operación. No fue enviada.');},
  remove(id){storage.removeItem(prefix+id);},
  get(id){const raw=storage.getItem(prefix+id);return raw?JSON.parse(raw):null;},
  list(){const items=[];for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k.startsWith(prefix)){const command=JSON.parse(storage.getItem(k));if(!command?.requestId||!command.action)throw Error('Hay una operación guardada dañada. Pedí asistencia antes de continuar.');items.push(command)}}return items;}
 };}
 root.ObalOutbox={create};
 if(typeof module!=='undefined')module.exports={create};
})(typeof window==='undefined'?globalThis:window);
