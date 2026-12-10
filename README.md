# OBAL ERP — estado vigente al 24/11/2026

Publicado: https://obal.scalo.tech. Acceso real restringido por usuario, rol y empresa.
Facturación fiscal real pendiente de configuración, implementación y homologación.

Estado, pruebas, backups y pendientes: [revisión del 24/11](docs/REVISION-BACKLOG-2026-11-24.txt).
Documento visual para el cliente: [cambios y validaciones](docs/CAMBIOS-2026-11-24.html).

Incluye Depósito con permisos limitados, precios portables, carga masiva revisada,
recepciones con evidencia, cierre autorizado de cajas y respaldo privado verificado.
Prueba aprobada con seis cajas, 5.000 productos y 20.000 ventas históricas de ensayo.
Usar Node.js 24 y `npm ci`. Solicitar credenciales de desarrollo/QA por canal privado;
la plantilla `.env.example` no incluye conexiones reales. Los accesos de los dueños
se gestionan desde el sistema, independientemente del acceso a este repositorio.

- `npm start`: localhost:8765 con base **obal_dev**, separada del sitio publicado.
- `npm test`: regresiones, recuperación local y backend contra **obal_qa**.
- `node --env-file=.env.qa server/index.mjs`: servidor QA en localhost:8787.
- `npm run test:browser`: navegador con servidor QA iniciado.
- `node --env-file=.env.qa qa/http.mjs`: límites HTTP y permisos.
- `OBAL_QA_5000=1 OBAL_QA_MULTIPROCESS=1 node --env-file=.env.qa --test server/multiuser.test.mjs`: carga aislada.
- Ejecutar suites que modifican QA de forma secuencial, no simultánea.
- `node scripts/backup.mjs`: respaldo cifrado de la base publicada.
- `node --env-file=.env.restore scripts/restore.mjs /ruta/respaldo.json.enc`: ensayo de restauración.

Los `.env*`, contraseñas, claves y backups no se versionan ni se publican.
El plan contratado permite cron diario; los vencimientos también se revisan al operar.
Backup diario cifrado en Blob privado, más una segunda copia programada en este Mac.

---
## Antecedentes históricos (pueden describir estados anteriores)

# Estado vigente: acceso real y cajas simultáneas

Solo **Scalo** habilitado. Ingreso: http://localhost:8765/login.html.
Credencial inicial privada: `private/ACCESO-SCALO.txt`. No publicarla.

Better Auth con sesiones en Neon, permisos del servidor y comandos transaccionales.
La API ya no permite reemplazar el estado desde el navegador. Prueba aprobada de
seis cajas concurrentes y catálogo de 5.000 productos. Facturación real pendiente.

Detalle actual: `docs/ACCESO-Y-CAJAS-2026-11-18.txt`.
Pruebas: `npm test`; acceso HTTP con servidor iniciado: `node scripts/verify-access.mjs`.
Prueba ampliada: `OBAL_QA_5000=1 node --test server/multiuser.test.mjs`.
Migraciones de acceso: `npm run db:migrate:auth` (incluye `007-invite-expiry.sql`). Para una instalación existente: `npm run db:migrate:invite-expiry`. Alta inicial idempotente: `npm run access:scalo`.

Las invitaciones nuevas vencen a las 72 horas por defecto. Dirección puede crear una activación de uso único sin fecha límite mediante `createInvite(actor, { …, expiresNever: true })`; se registra esa decisión en la auditoría. La recuperación de contraseña conserva su plazo de una hora. Los enlaces personales se comparten por privado; el grupo utiliza la dirección de ingreso habitual.
Solo localhost por ahora; equipos del local requieren configurar acceso común seguro.

---

## Registro histórico previo a esta actualización

# OBAL ERP — desarrollo conectado a Neon

Actualización 18/11/2026. Iniciar desde esta carpeta con `npm install` y `npm start`.
Abrir http://localhost:8765/. Ya no usar el servidor Python estático: la aplicación requiere API.

Base exclusiva **obal-erp-dev**, proyecto `autumn-dust-08247559`, región São Paulo.
La conexión real está en `.env`, documentada y excluida de Git. No compartir ese archivo.
Plantilla sin secretos: `.env.example`. No hace falta publicar la app para usar la base.

Comandos: `npm test`, `npm run db:check`, `npm run db:backup`.
Backups locales privados en `backups/`. Todavía no hay restauración automática validada.

Estado y límites: `docs/IMPLEMENTACION-2026-11-18.txt`.
Pedidos para dueños y contador: `docs/PEDIDOS-DE-INFORMACION.txt`.

**Desarrollo, no producción:** login de demostración, snapshot con revisión que rechaza
conflictos concurrentes, servidor solo local, emisión fiscal real bloqueada.
El adaptador de lectura ARCA requiere credenciales por empresa; la emisión probada
es simulada y sus copias no tienen validez fiscal. No reutiliza certificados de Acelerator.

---

## Documentación histórica de la demo (anterior a la base conectada)

# OBAL · Demo de gestión

Demo estática con datos ficticios y persistencia en localStorage. No requiere base de datos, dependencias ni credenciales. Los perfiles de demostración no son seguridad real.

## Abrir

Desde esta carpeta: `python3 -m http.server 8765 --directory dist` y abrir http://localhost:8765.
También se puede abrir `dist/index.html` directamente, aunque se recomienda el servidor local para un almacenamiento consistente.

## Recorrido de reunión

1. Entrar como Javier / Dirección.
2. Productos: revisar variantes, kilogramos y equivalencias.
3. Reposición: seleccionar vaso azul, revisar fórmula y crear orden.
4. Compras: recepción parcial; adjuntar factura. Editar el comprobante no duplica stock.
5. Venta: Saphirus Jazmín 6 + Cítrico 6 por unidad, con condición Reventa; confirmar.
6. Stock: conteo o ajuste. Compras solicita; Dirección aprueba desde Actividad.
7. Precios: filtrar proveedor/material, revisar y aprobar.
8. Demo y accesos: reiniciar datos al terminar las pruebas.

## Límites explícitos

- Facturas, pagos, retornos y API/IA son simulaciones sin conexión externa.
- Stock y movimientos se separan por empresa. La caja se resume por empresa; terminales identificadas en cada venta.
- Reposición usa parámetros de ejemplo editables; no calcula demanda histórica real. Calendarios y pedidos tardíos requieren definición final.
- Cuatro listas: unidad, intermedia 1 (ej. x10/x12), intermedia 2 (ej. x100) y bulto. Cantidades editables por producto. Reventa toma el menor precio por unidad equivalente entre las cuatro listas, sin mínimo automático.
- Devolución total registra revisión y stock apto; reintegro queda pendiente de control, no afecta automáticamente caja.
- No hay sincronización entre dispositivos. Fotos y facturas se guardan en el navegador, máximo 1 MB por archivo.
- Funciones futuras descritas en documentos no se interpretan como integraciones de producción existentes.

Las listas se pueden filtrar y exportar individualmente a CSV, con precio normal y reventa. La migración conserva los precios existentes y agrega la cuarta lista con un valor ilustrativo editable.

Verificación: `node verify.cjs`. Se probó además en navegador recepción parcial, persistencia al recargar, venta surtida y ajuste de stock.


## Actualización de relevamiento — 5 de noviembre de 2026

- Portada con alertas primero e indicadores de ventas/compras separados. Indicadores finales de Javier pendientes.
- Ficha con selectores y alta rápida de proveedor, material, rubro y marca; color, variante adicional, descripción, foto local y límites.
- Reposición filtra por proveedor habitual; proveedor y marca de cada compra se guardan en la orden, sin duplicar artículos equivalentes. La validación de equivalencias queda pendiente.
- Compras permite registrar faltantes confirmados: conserva cantidad original, reduce cantidades comprometidas y recalcula necesidad sin mover stock.
- Caja aplica la lista automáticamente por cantidad acumulada del artículo: 110 unidades usan la tarifa unitaria por 100. Reventa usa el mejor precio unitario solo para clientes habilitados por Dirección. Caja no modifica esa habilitación.
- Búsqueda por código compatible con lector que envía Enter. Atajos F1/F2, impresora y ticket pendientes.
- Listas de precios compactas, paginadas de 50 en 50.
- Proyección manual de 12 meses por empresa. No hay conciliación diaria ni automatización de saldos/deudas: requieren definiciones y datos del cliente.
- Pendientes consultables en portada y Demo y accesos. No se implementaron circuitos de ocultamiento de operaciones; los comprobantes y la hoja fiscal requieren validación contable.

Validación: `node verify.cjs` incluye umbrales, acumulación de cantidades, reventa habilitada, faltantes, trazabilidad, alta de producto, marca en compras y persistencia de proyección. Verificación visual de caja, ficha, portada y reposición; sin errores de consola observados.


## Estado documental de ventas

Selector global: consolidado / pendientes de facturar / facturadas. Confirmar venta registra stock y cobro una vez. Vincular referencia de factura simulada cambia el estado documental y registra auditoría; no ejecuta checkout ni mueve stock. Se rechaza repetir la vinculación y reutilizar un comprobante en otra venta de la misma empresa. Los pedidos ya vendidos no pueden cobrarse otra vez.

El selector filtra reportes de ventas y el registro documental; el desglose aparece en todas las pantallas. Inventario, reposición y caja operativa siempre usan el conjunto completo de operaciones confirmadas. Compras y gastos no reciben automáticamente el estado fiscal de una venta. No hay emisión fiscal real. Ventas históricas sin comprobante vinculado figuran pendientes.

Verificación: pruebas automatizadas de movimiento único, vinculación idempotente, filtros, consolidado y protección de pedidos. Prueba de navegador V-0001 por $280 vinculada a PRUEBA-0001, una unidad del vaso natural, en datos locales de demostración.

## Reuniones 10 y 11 de noviembre — implementación local del 18/11

La capa `dist/operations-nov11.js` incorpora los acuerdos operativos sobre la base existente sin borrar datos guardados. Ejecutar `node verify.cjs` y `node verify-operations.cjs`.

- Venta con stock negativo y alerta; conservación del carrito al cambiar cliente, condición fiscal, tipo de comprobante y empresa. Un pedido existente conserva su empresa.
- Conteos por página filtrada con corte, aprobación e indicador bajo control. Se aplica la diferencia respecto del corte y se preservan movimientos posteriores. El operador debe contar la existencia correspondiente al corte; no es un conteo físico automatizado.
- Total editable de revisión de reposición por proveedor y general. Compras → Detalle → Pedido para PDF / WhatsApp permite copiar texto o usar impresión del navegador para guardar PDF.
- Tesorería: pagos parciales imputados a una recepción, condiciones y fecha prevista, bancos/comisiones, cartera de cheques, cobertura independiente del débito, reemplazos trazables y avisos dentro de la demo. Los pagos históricos sin imputar se muestran pendientes de conciliación.
- Cajas: apertura por usuario y terminal; retiro/cierre solicitados y aprobados por otro perfil de Coordinación/Dirección; conciliación de sobres por Administración. El cierre solicita revisión y cierra la sesión de acceso del cajero. No se usa un código de aprobación fijo.
- Corrección administrativa del medio de cobro conserva venta y stock. Una corrección posterior al cierre aparece separada del arqueo original.
- Central es consulta reservada a Dirección. Perfiles nuevos Administración y Coordinación para simular responsabilidades. No son controles de seguridad de producción.
- Personal: ficha y registro de pagos liquidados, sin cálculo de nómina. Egresos separados de proveedores.
- Comisiones de venta usan tasa configurada como instantánea; valores desconocidos quedan pendientes. No se recalculan ventas históricas al editar la tasa.
- Comprobante fiscal con error/reintento simulado y vinculación idempotente. No hay consulta real de CUIT ni CAE; se valida longitud y se permite carga manual. Ejemplo de IVA 21%, nunca regla fiscal definitiva.

Recorrido nuevo: entrar a OBAL con Dirección; abrir una sesión desde Venta y caja; registrar venta; solicitar retiro/cierre; salir y entrar como Coordinadora para revisar. En Tesorería, agregar banco, pagar parcialmente una recepción con cheque, cubrir fondos, reemplazar o confirmar débito. Los montos se conservan entre recargas.

Los avisos se calculan al abrir la pantalla. No hay notificaciones externas ni integración bancaria. Sigue pendiente producción (base compartida, autenticación, backups automáticos, ARCA y endpoints reales), insumos del cliente, devolución completa y reglas aún no relevadas. Ver `ENTREGA-2026-11-18.md`. Los tres meses de pulido/corrección/soporte no se presentan como sustituto de estas tareas de implementación.
