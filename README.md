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
5. Venta: Saphirus Jazmín 6 + Cítrico 6 con Reventa surtida; confirmar.
6. Stock: conteo o ajuste. Compras solicita; Dirección aprueba desde Actividad.
7. Precios: filtrar proveedor/material, revisar y aprobar.
8. Demo y accesos: reiniciar datos al terminar las pruebas.

## Límites explícitos

- Facturas, pagos, retornos y API/IA son simulaciones sin conexión externa.
- Stock y movimientos se separan por empresa. La caja se resume por empresa; terminales identificadas en cada venta.
- Reposición usa parámetros de ejemplo editables; no calcula demanda histórica real. Calendarios y pedidos tardíos requieren definición final.
- Unidades de reventa Saphirus: mínimo ilustrativo de 12 combinadas, pendiente de validación comercial.
- Devolución total registra revisión y stock apto; reintegro queda pendiente de control, no afecta automáticamente caja.
- No hay sincronización entre dispositivos. Fotos y facturas se guardan en el navegador, máximo 1 MB por archivo.
- Funciones futuras descritas en documentos no se interpretan como integraciones de producción existentes.

Verificación: `node verify.cjs`. Se probó además en navegador recepción parcial, persistencia al recargar, venta surtida y ajuste de stock.
