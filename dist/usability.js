/* Keep large reports usable without hiding rows or changing report totals. */
(function(){
 const tables=new Map();let serial=0;const original=table;
 table=function(head,rows){if(rows.length<=100)return original(head,rows);const id='report-'+(++serial);tables.set(id,{rows,page:0});if(tables.size>30)tables.delete(tables.keys().next().value);return `<div id="${id}" class="paged-report">${original(head,rows.slice(0,100))}<div class="stock-pagination"><span data-range>1–100 de ${num(rows.length)}</span><div><button data-prev disabled onclick="reportPage('${id}',-1)">Anterior</button><button data-next onclick="reportPage('${id}',1)">Siguiente</button></div></div></div>`};
 window.reportPage=(id,delta)=>{const t=tables.get(id),el=document.getElementById(id);if(!t||!el)return toast('Actualizá el informe para continuar');t.page=Math.max(0,Math.min(Math.ceil(t.rows.length/100)-1,t.page+delta));const start=t.page*100;el.querySelector('tbody').innerHTML=t.rows.slice(start,start+100).join('');el.querySelector('[data-range]').textContent=(start+1)+'–'+Math.min(start+100,t.rows.length)+' de '+num(t.rows.length);el.querySelector('[data-prev]').disabled=t.page===0;el.querySelector('[data-next]').disabled=start+100>=t.rows.length;el.querySelector('.table-wrap').scrollTop=0;};
 pendingNov5=function(){modal('Pendientes para completar el arranque',`<p>Autenticación, base compartida, cajas, cheques, reintentos y cierre excepcional ya están implementados. Continúa pendiente lo siguiente:</p>${table(['RESPONSABLE','DEFINICIÓN / INSUMO'],[
 ['Javier','Lista de indicadores del inicio y contacto del contador: prioridades para la próxima reunión.'],
 ['Javier y Andrea','Exportación Flexxus validada, equivalencias, listas, ubicaciones, fecha de corte y saldos de apertura conciliados.'],
 ['Javier y Andrea','Usuarios definitivos, autorizaciones, tolerancias y mapa de teclas. Las cuentas de prueba no reemplazan estas asignaciones.'],
 ['Javier y Andrea','Devoluciones/reintegros, señas canceladas o excedentes, cuenta corriente de clientes y segundo medio de cobros mixtos.'],
 ['Javier y Andrea','Traslados con recepción y diferencias, devoluciones al proveedor y gastos/comisiones reales.'],
 ['Andrea y contador','Hoja de trabajo, flujo diario, criterios de costos/resultados y alcance de personal. Revisar primero planillas ya enviadas.'],
 ['Contador + Scalo','Configuración por emisor y punto de venta; implementación y homologación fiscal real. La emisión actual sigue siendo simulada.'],
 ['Javier y Andrea + Scalo','Modelo y prueba física de lector/impresora, contingencia, capacitación y aceptación del corte.'],
 ['Javier y Andrea','Destinatarios, canal y horario de alertas externas. El monitoreo interno está en Usuarios → Estado operativo.']
 ].map(([owner,text])=>`<tr><td>${esc(owner)}</td><td>${esc(text)}</td></tr>`))}<p>Tres meses de implementación y tres posteriores de pulido, corrección de bugs y soporte. Las definiciones abiertas se validan con casos reales antes de implementarlas.</p>`)};
})();
