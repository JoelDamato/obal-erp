> Antecedente histórico. Estado vigente y pendientes: [20/11/2026](docs/ESTADO-2026-11-20.txt).

# OBAL — Revisión de cobertura y circuitos

Revisión posterior a la implementación, 18/11/2026. Alcance: demo local y acuerdos de las reuniones del 10 y 11 de noviembre. Se contrastó con el registro de ambas reuniones, se revisó código, se ampliaron pruebas de negocio y se probaron recorridos en navegador. No se publicaron cambios.

## Cobertura de la reunión del 10/11

| Acuerdo | Resultado de revisión |
|---|---|
| Conservar artículos al cambiar cliente/condición/comprobante | Disponible. Las cantidades se conservan; el cliente recalcula precios según habilitación de reventa. Empresa conserva carrito libre; pedidos existentes mantienen su empresa. |
| CUIT, IVA, CAE y errores | Simulación identificada. No hay consulta CUIT real ni autorización ARCA. Reintentar conserva operación; vincular no repite movimientos. Impuestos reales e integración pendientes. |
| Pedido PDF y texto WhatsApp | Pedido imprimible para guardar PDF y texto copiable; no envía mensajes. |
| Total de revisión de reposición | Probado: 72 × $750 = $54.000; al editar a 24, baja a $18.000. Fórmula y selección por proveedor disponibles. |
| Productos contados y bajo control | Estado por empresa, independiente del saldo. Ubicación, fecha y responsable del conteo. |
| Venta con saldo negativo | Permitida con alerta; no se conserva el bloqueo general anterior. |
| Conteo y movimientos simultáneos | Aplica diferencia contra corte, preservando movimientos posteriores. Se agregó rechazo de conteos superpuestos cuando otro corte ya fue aplicado. Procedimiento físico del corte debe validarse. |
| Comisiones | Tasa manual y monto registrado por venta, sin alterar la tasa histórica al editar el banco. Tabla real por banco/medio pendiente. |
| Central y permisos | Consulta de Dirección. Se corrigieron acciones antiguas que todavía permitían mutaciones desde Central y aprobaciones fuera del rol. Perfiles siguen siendo simulados. |
| Enter / atajos | Navegación por Enter; se conservan atajos de vistas y menú. F1/F2 y prueba de equipos físicos pendientes. |
| Personal | Ficha y registro de conceptos ya liquidados. Excel y alcance de cálculo pendientes. |
| Calendario y hoja de trabajo | No se vuelven a pedir como documentos faltantes: Joel debe localizar/revisar lo ya entregado. |
| Precio especial adicional de bulto | Postergado en la reunión. No se incorpora como regla comprometida ahora. |

## Cobertura de la reunión del 11/11

| Acuerdo | Resultado de revisión |
|---|---|
| Compras recibe, administración paga | Roles separados en demo; reforzados en acciones antiguas. Administración controla comprobantes sin recibir mercadería otra vez. |
| Cuenta corriente / pagos parciales | Saldo por recepción/proveedor y pagos imputados. Condición y fecha prevista editables. Históricos sin imputación señalados. |
| Cheque cancela proveedor, pero deja obligación bancaria | Verificado: no suma dos veces la misma deuda. |
| Fecha prevista de fondos y vencimientos | Agenda de hoy/próximos y fechas pasadas no debitadas; orden cronológico y filtros. No se confunde con vencimiento legal para presentación. |
| Cubierto no significa debitado | Verificado en navegador y pruebas: cubrir conserva deuda. Solo el débito o reemplazo efectivamente pagado la cancela. |
| Reemplazo con historial | Original conservado; cheque nuevo conserva obligación. Transferencia/efectivo no duplican pago al proveedor. Se bloqueó usar una transferencia futura para quitar deuda hoy. |
| Banco / cheque físico / e-cheq | Registrados. Datos y tasas reales, impuestos y numeración/talonarios requieren validación. |
| Caja por terminal y usuario | Apertura, fondo y sesión; cajas configurables. Caja operativa no equivale a punto fiscal. |
| Retiros y cierre autorizados | Probado: solicitud, salida/bloqueo al pedir cierre, revisión por otro perfil, autorización y lote. Se evita aprobar una solicitud propia. |
| No recontar retiros | Arqueo usa fondo + efectivo − retiros; sobres se concilian sin otro egreso. |
| Corregir medio de cobro confirmado | Conserva venta/stock/comprobante. Ajustes posteriores no reescriben el arqueo aprobado. |
| Informe de caja / mixtos | Se muestra efectivo y no efectivo por separado. El segundo medio de cobros mixtos aún necesita definición más precisa. |
| Devoluciones de ticket cerrado | Quedaron para próxima reunión. Advertencia visible en Devoluciones; el circuito preliminar no representa devolución/reintegro completo. |

## Correcciones detectadas en esta revisión

- Protección de reenvío del mismo pago de proveedor, también para transferencias/efectivo.
- Conteos superpuestos: un segundo corte obsoleto no duplica ajuste.
- Cierre de acciones antiguas que podían escribir desde Central; permisos de revisión y empresa.
- Cada perfil conserva su propio borrador; no hereda el carrito del cajero anterior.
- Recepción rechaza fracciones de artículos contados por unidad.
- Carga masiva exige volver a revisar si el stock cambió desde su vista previa.
- Caja puede consultar sus sesiones; informe separa efectivo/no efectivo.
- Reemplazo por transferencia futura no elimina compromiso antes de pagarlo.
- Filtros de cheques pendientes, próximos/fecha pasada, sin cubrir e historial.

## Pendientes de Javier, Andrea o contador

1. **Andrea + contador:** comisiones e impuestos reales, gastos de cheques y reemplazos, configuración fiscal y tratamiento documental de correcciones. Datos y numeración por banco/talonario.
2. **Javier + Andrea:** usuarios y responsabilidades finales, horarios de cierre, tolerancias y mecanismo real de autorización. Definir segundo medio de cobros mixtos.
3. **Javier + Andrea:** canal y horario de avisos externos de cheques/cierre. Hoy los avisos se consultan dentro de la demo.
4. **Javier:** indicadores, períodos, redondeo y comisión de vendedora externa.
5. **Personal:** Excel y delimitación entre registro de importes y cálculo de liquidaciones.
6. **Migración:** exportaciones, nomenclaturas, listas y saldos iniciales validados.

## Pendientes propios o de próxima conversación

- Joel: revisar Flexxus y los materiales ya enviados (calendario/hoja de trabajo), validar sus columnas y no pedirlos duplicados.
- Relevar devoluciones, reintegros, saldo a favor, crédito a clientes, logística y traslados; cheques de terceros, endosos y rechazos si los usan.
- Desarrollo productivo: autenticación y permisos reales, almacenamiento compartido, respaldo automático, integración fiscal y API IA. No son cosas que queden resueltas por completar datos en esta demo.
- Validar contingencia sin internet y hardware. No se probó lector, impresora ni conexión bancaria/ARCA.

## Pruebas y límites

`node verify.cjs`: regresión de precios, reventa, reposición, compras parciales, stock, carga masiva, 5.000 productos, facturas y consolidado.

`node verify-operations.cjs`: venta negativa, fiscal simulado sin duplicación, pagos, cheque cubierto/vencido/reemplazado/debitado, sesiones y permisos, arqueo inmutable, conteo con corte y conteos superpuestos, reenvío de pago, empresa, borradores por usuario y persistencia. Casos inválidos incluidos.

Navegador local: cobertura y filtro de cheque, cierre con otro perfil y lote con diferencia cero, reposición y total al editar. Se preservaron datos anteriores y se usaron operaciones de demostración identificables. Estas pruebas no constituyen una certificación del sistema productivo ni cubren servicios externos inexistentes.
