> Antecedente histórico. Estado vigente y pendientes: [20/11/2026](docs/ESTADO-2026-11-20.txt).

# Revisión de cobertura — OBAL — reunión 5/11/2026

Auditoría de la demo local. Disponible no significa sistema productivo. Lo parcial distingue implementación faltante de insumos del cliente.

| Tema / minuto | Estado | Disponible | Pendiente / responsable |
|---|---|---|---|
| Portada y alertas (6:31–16:44) | Disponible | Alertas primero, acciones y métricas separadas de compras y ventas. | Javier: lista final de indicadores, períodos y umbrales. |
| Stock y ficha (16:46–23:02) | Disponible | Tabla, filtros, mínimos/máximos, color, variantes, descripción, foto y altas rápidas. | Cliente: catálogo real, marcas y límites por artículo. |
| Ajustes y evidencia (17:23–18:48) | Disponible / validar | Motivo, foto y registro de actividad disponibles. | Javier / Andrea: matriz final de permisos y aprobación. |
| Reposición (23:10–27:55) | Disponible / validar | Urgentes primero, filtros por proveedor habitual y rubro, proveedor y marca por pedido, cantidad editable y explicación. | Andrea: días de apertura, calendario real y datos de consumo para validar fórmula. |
| Faltantes del proveedor (28:00–28:48) | Disponible | Reducen lo confirmado en camino y reabren la necesidad. Pedido original y motivo conservados. | Sin definición bloqueante para la demo. |
| Historial del artículo (29:58–31:39) | Disponible | Ficha → Historial de compras: proveedor, marca, pedido, recibido y costo facturado cuando está registrado. | Importación de historia real de Flexxus pendiente. |
| Marcas equivalentes (32:49–34:56) | Disponible / validar | Un mismo artículo puede comprarse con distinta marca, conservada por orden y recepción. | Javier / Andrea: lista de equivalencias; cambios de material deben ser otro artículo. |
| Recepción y comprobantes (35:06–35:35) | Disponible / validar | Recepción parcial, costo real y comprobante. Vincular factura no debe duplicar stock. | Andrea: validar con una orden, recepción y factura reales. |
| Precio automático (51:35–53:14) | Disponible | Cantidad acumulada determina lista. Joel confirmó: 110 unidades a tarifa por 100. Caja no elige descuentos manuales. | Sin definición bloqueante para la demo. |
| Reventa (3:42–3:54 / 50:19–50:40) | Disponible | Mejor precio unitario de las cuatro listas, solo clientes habilitados por Dirección, según confirmación de Joel. | Cliente: padrón real de clientes habilitados. |
| Listas y exportación (22:35–23:02 / 50:04–50:40) | Disponible / validar | Tabla compacta y CSV con opción de incluir o excluir reventa. Foto en ficha disponible. | Lista visual con fotos: propuesta a validar; no hay PDF de catálogo implementado. |
| Caja y teclado (48:53–50:01) | Parcial | Código de producto + Enter, sin últimas ventas; perfil Caja sin menú lateral. | Javier: mapa F1/F2 y secuencia. Probar lector e impresora físicos; ticket pendiente de muestra. |
| Flujo de fondos (8:42–13:59) | Parcial / por desarrollar | Proyección mensual manual de 12 meses. No es flujo diario ni conciliación automática. | Javier / Andrea: ejemplos de cuentas, saldos, cheques, vencimientos y gastos recurrentes. Pendiente desarrollo: detalle diario y real versus proyectado. |
| Consulta consolidada (35:42–44:43) | Pendiente de definición | Todas las empresas permite consulta unificada por empresa; no equivale al desglose por circuito documental solicitado. | Contador / Dirección: definir registros y comprobantes trazables de todas las operaciones y desglose consolidado de consulta. |
| Hoja de trabajo (44:48–48:51) | Pendiente de insumos | No implementada. Requiere una sesión específica; no sustituida por la proyección manual. | Andrea / Valen / contador: planilla de ejemplo, fórmulas mensuales y anuales, criterios y datos. |
| Alertas presupuestarias (47:38–48:51) | Pendiente de validación | No hay límites presupuestarios, bloqueo ni autorización excepcional implementados. | Validar con contador / Dirección umbrales mencionados (10% / 5%), alcance del bloqueo y quién autoriza. |

Correcciones de esta revisión: historial de compras en ficha, marcas conservadas en recepción, descuento visible en carrito, exportación con/sin reventa, proveedores dados de alta visibles en calendario. Pruebas: node verify.cjs aprobado; panel de cobertura verificado en navegador sin errores de consola.
