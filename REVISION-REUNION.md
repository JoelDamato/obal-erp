> Antecedente histórico. Estado vigente y pendientes: [20/11/2026](docs/ESTADO-2026-11-20.txt).

# Revisión funcional contra la sesión de compras y stock

Se mantiene trabajo exclusivamente local.

## Completado para presentar

- Promedio transparente: unidades / (días operativos - días sin stock), con muestra editable.
- Entrega prevista y días de apertura hasta recepción; cobertura y seguridad separadas.
- Pedidos vencidos excluidos del cálculo; riesgo de quiebre previo a la entrega.
- Necesidad cero no genera automáticamente una compra mínima.
- Calendario comercial interno editable, sin sincronización externa.
- Comparación noviembre/diciembre por rubro, marcada como ejemplo ficticio.
- Orden de compra editable, recepción parcial, stock una sola vez y factura adjunta editable.
- Costo facturado diferente al pedido, revisión ocasional/definitiva y precios conservados.
- Control administrativo de cada comprobante por Dirección.
- Consulta de fotos archivadas en ajustes y solicitudes.
- Resumen por turno basado en operaciones de la demo, corte ilustrativo a las 14 h.
- Cuatro listas, reventa por unidad equivalente y variantes surtidas.

## Límites para explicar

- No hay importación real de Flexxus ni reconstrucción real de días sin stock.
- Lunes a sábado, fecha de simulación 04/11/2026: configuración de ejemplo, no política aprobada.
- La fórmula usa días completos; días parcialmente sin stock y entregas intradía se validan después.
- La valorización contable sigue pendiente; actualizar referencia comercial no implementa un método contable.
- Google Calendar, facturación fiscal e IA no se conectan.
- Conteos aleatorios fueron diferidos explícitamente en la sesión.
- “Llevá 16 pagá 12” fue un ejemplo, no una regla comercial completa; no se automatiza.
- Faltan responsables y fecha del conteo inicial, permisos definitivos y tratamiento exacto de descuentos de pronto pago.

## Pruebas

`node verify.cjs`: migración de listas, precio equivalente mínimo, venta combinada y stock por variante; días sin stock, domingos cerrados, órdenes vencidas y necesidad cero.
Prueba de navegador: recepción de 10 unidades a costo 700 contra pedido de 650; revisión comercial muestra los tres valores y mantiene la orden original.
