# OBAL ERP · Rendimiento del ingreso, paneles y POS
17 de diciembre de 2026 · Base de comparación b13927d · Cambios de auditoría locales

## Qué está publicado

En obal.scalo.tech se verificó el buscador editable sin selector adicional, Enter hacia cantidad, menú plegable, OBAL PV 00006 y bloqueo de emisión de Villa Allende. La medición puntual desde el clic de ingreso hasta databaseReady fue 4.352 ms en 5d681ad y 638 ms en b13927d. Son dos observaciones en producción, insuficientes para estimar un percentil o atribuir toda la diferencia al código. No se emitieron comprobantes reales.

La versión publicada descarga los scripts en paralelo y mantiene el orden de ejecución. El navegador precarga recursos con hash y reutiliza los archivos sin cambios. Se comprobó HTTP 200 y caché pública immutable de un año en pos-ui.js. El HTML, sesión y datos operativos mantienen no-store. El arranque pasó de consultar sesión y estado consecutivamente a una respuesta autorizada con ambos. Las lecturas concurrentes idénticas de controles y accesos se agrupan mientras están en vuelo. Los comandos conservan sus confirmaciones individuales.

## Diagnóstico y resultados locales

Los tiempos de panel son medianas de siete ejecuciones en Chromium con lectura de layout. El mismo escenario genera 5.000 productos ficticios sin stock en memoria, con nombres en orden no secuencial. Para Tesorería usa 5.000 movimientos de 60 meses y 100 cheques. Las medidas de CPU excluyen la red. La primera y segunda ronda de la auditoría corrieron en QA local contra Neon, con fiscalización simulada.

| Problema detectado | Archivo o endpoint | Causa | Solución aplicada | Impacto medido | Riesgo |
|---|---|---|---|---|---|
| 1. Resumen crece con cada faltante | dist/session-nov5.js | Una fila por producto sin stock | Páginas de 50 con anterior y siguiente. Totales sobre todo el catálogo | 95,9 → 3,4 ms. 25.139 → 394 elementos | Bajo |
| 2. Catálogo lento aunque ya está paginado | dist/stock-table.js y session-nov5.js | Comparación regional con opciones en cada par y normalización sin filtro | Un Intl.Collator español numérico y ruta directa para búsqueda vacía | 97,1 → 13,2 ms | Bajo |
| 3. Arrastre mensual costoso | dist/treasury-panel.js | Relectura de cheques y movimientos por mes | Agrupación temporal por mes y formateador argentino reutilizable. Se mantiene orden de redondeo, acreditaciones y saldos guardados | 147,2 → 1,2 ms. Mismo saldo de −$5.000 en Efectivo | Medio |
| 4. Resumen descarga un informe que no muestra | /api/operations/status | Se pedían percentiles, eventos y migraciones completos | summary=1 calcula conteos acotados por empresa y estado de respaldo. El detalle sigue disponible bajo demanda | 6 → 2 consultas incluyendo conciliación. 658 → 294 ms en dos observaciones | Medio |
| 5. Copia profunda de la lectura recién creada | server/commands.mjs e index.mjs | Duplicación del resultado privado de pg antes del filtrado | Proyección directa únicamente sobre lecturas nuevas. Los comandos conservan copia defensiva | 12,8 → 3,5 ms en la misma ejecución, 5.000 productos | Medio |
| 6. Lecturas de pestañas ocultas o lentas | dist/backend.js | Temporizador cada 5 segundos sin exclusión | Suspensión al ocultar, refresco al volver y un pedido a la vez. Se verifica si hay una operación pendiente al regresar la respuesta | 0 solicitudes en 12 ticks ocultos simulados. Una al volver | Bajo |
| 7. Caja descargaba controles y tesorería | bootstrap.js, index.html y build-public.mjs | Precarga igual para todos los roles | Selección tras identificar el rol, sin precarga general de tres archivos. Autorización permanece en servidor | Caja evita 3 scripts de 50.121 bytes sin comprimir | Bajo |
| 8. Doble armado de Tesorería | dist/treasury-panel.js | La vista mensual construía y descartaba la de proveedores | Se arma solo la pestaña seleccionada | Se evita una construcción completa. Sin mejora temporal concluyente con pocos proveedores | Bajo |
| 9. Salto del resumen al cargar | dist/operations-console.js | Marcador de una línea reemplazado por tarjeta completa | Reservar el espacio del título, acción y mensaje | CLS observado 0,042 → 0 en escritorio QA | Bajo |
| 10. Estado global en sesión y sincronización | /api/session?initial=1 y /api/state | Se consume la proyección completa al ingresar o cambiar la revisión | Se conserva el contrato mientras los comandos y pantallas dependan del estado completo. Se redujeron copias y consultas ociosas | Estado QA 98.802 bytes descomprimidos contra 34 si la revisión coincide | Alto si se fragmenta sin adaptar clientes |

Las comparaciones 1 a 3 y 9 corresponden a la corrida anterior a los cambios y la primera con los tres ajustes medidos. Se repitieron después de separar los scripts por rol. La mediana de búsqueda POS se mantuvo cerca de 1 ms. En las dos corridas de referencia, POS pasó de 4,5 a 4,7 ms y Tesorería con datos chicos de 3 a 3,7 ms. Esas diferencias pequeñas requieren más muestras para atribuir una regresión. El costo del arrastre se mide por separado.

## Ingreso y latencia

| Indicador en QA Dirección | Antes | Después de optimizar paneles |
|---|---:|---:|
| Clic hasta ERP operativo | 1.500 ms | 1.652 ms |
| TTFB del HTML local | 2,4 ms | 2,9 ms |
| FCP | 16 ms | 16 ms |
| LCP observado | 1.272 ms | 1.052 ms |
| Sesión con datos | 546 ms | 681 ms |
| Recursos del documento de aplicación | 45 | 45 |
| Transferencia de esos recursos locales | 1.320.859 B | 1.322.204 B |

En esta muestra local el ingreso total empeoró 152 ms y aumentaron 1.345 bytes. El servidor de desarrollo entrega recursos distintos al CDN. En las repeticiones varió especialmente el tiempo de sesión. No se acredita una mejora adicional del login con esta segunda tanda. Medir en el mismo dispositivo, red y condiciones de caché después de autorizar la publicación. El LCP observado se leyó a los 750 ms de quedar operativo y puede cambiar más tarde.

| Endpoint o recurso local | p50 | p95 empírico | Bytes de cuerpo leídos |
|---|---:|---:|---:|
| /api/session sin estado | 173 ms | 214 ms | 1.945 |
| /api/state con revisión vigente | 287 ms | 1.178 ms | 34 |
| /api/state completo | 310 ms | 405 ms | 98.802 |
| /pos-tools.js | 1 ms | 2 ms | 7.956 |

Quince lecturas por ruta mediante qa/performance.mjs. El p95 coincide con el máximo en esta muestra pequeña. No representa el tráfico de clientes. EXPLAIN ANALYZE en QA dio 0,035 ms para revisión, 0,035 ms para revisión y payload y 0,070 ms para los últimos 200 trabajos simulados. El escaneo secuencial de una tabla con una fila es razonable. Esos tiempos excluyen conexión, transmisión, descompresión de campos, autorización y serialización. No se demostró saturación del pool ni un N+1 SQL en el inicio. No se crearon índices ni se modificó el esquema.

## Recorrido técnico

- HTML y JavaScript clásico con DOM directo, sin React ni ORM. Vercel en gru1, Node, Better Auth, pg con máximo de cinco conexiones por instancia, Neon PostgreSQL y respaldos Vercel Blob. El motor de comandos evalúa reglas compartidas en VM. ARCA y padrón se usan en sus operaciones específicas.
- Login envía credenciales a Better Auth. Al ingresar, se comprueba sesión y membresía activa. Se consultan emisores habilitados en paralelo con mantenimiento y lectura de estado. Los bloques históricos se recuperan por lote. La respuesta se filtra por sucursal y rol. El navegador ejecuta las vistas en orden y habilita la interfaz al finalizar.
- Resumen usa datos locales más el nuevo resumen de controles para Dirección. Catálogo, conteos, reposición, compras, pedidos, precios, proveedores, devoluciones, finanzas, tesorería, caja, alertas y actividad utilizan el estado y reglas locales. El catálogo pagina 50 filas. El POS usa un índice por catálogo, muestra hasta 30 resultados y no consulta por tecla.
- Accesos consulta usuarios e invitaciones en paralelo. Facturación usa trabajos, estado del punto, padrón y documento según acción. Pendientes, conciliación, importación, sugerencias, inventario masivo y descarga de precios son bajo demanda. Se mantienen los permisos, las confirmaciones, reintentos y claves de idempotencia de comandos. Los cambios de precio y caja no se sirven desde caché compartida.
- La pantalla conserva el sondeo visible de cinco segundos. No se introdujeron librerías de caché, SSR o canales de eventos. Los scripts clásicos dependen de su orden y agregan comportamiento sobre vistas anteriores. Separar rutas adicionales exige probar el motor de comandos y cada rol.

## Límites y siguiente paso

No se midieron INP real de campo, tiempos de arranque en frío aislados, ocupación sostenida del pool, costo aislado de serialización, Brotli efectivo por región ni p95 de producción. El backend admite gzip sobre 64 KiB. La compilación incluye 469.124 bytes de JS antes de compresión para Dirección. Conviene medir la versión publicada con tráfico representativo antes de cambiar infraestructura.

La principal deuda es la instantánea completa cuando cambia la revisión. Si el historial crece, conviene migrar primero consultas históricas a páginas por sucursal, usuario y cursor de revisión, con pruebas de equivalencia. El servidor ya limita productos y stock en rutas específicas, aunque lee el estado antes de paginar. El mantenimiento periódico puede intercalar una transacción con la lectura. Hace falta instrumentación por fase antes de sacarlo del camino crítico. No se recomienda ampliar el plan de infraestructura a partir de estas muestras.

Publicar esta segunda tanda requiere autorización. No se ejecutaron migraciones ni se cambió el estado fiscal en producción.

## Validación de cierre

Con la compilación final servida a Chromium por Playwright sobre el servidor de QA, se midieron 5,6 ms en Resumen, 14,9 ms en Catálogo, 1,5 ms en arrastre, 4,3 ms en POS, 1,9 ms en búsqueda y 4,2 ms en Tesorería. La proyección de estado pasó de 14,6 a 5,0 ms en la misma prueba. El ingreso tardó 1.750 ms, con LCP de 1.140 ms y CLS cero. El tiempo de red de este ensayo no es comparable con el CDN. En producción se confirmó compresión Brotli en pos-ui.js mediante una lectura pública.

- Compilación, git diff --check y comprobación de sintaxis correctas. El proyecto no define lint. Se probó con Node 22.17.1 local, mientras el proyecto declara Node 24.
- Pasaron las 52 pruebas del servidor, incluidas seis de aislamiento por perfil, las cinco de sincronización y cola, las reglas de negocio y las pruebas adversariales. Se usó el archivo de entorno de QA de la carpeta demo-obal.
- Una comparación de conteos dio 2 contra 1 con pruebas concurrentes que modificaban la base. Con la suite detenida y sin cambiar la aserción, la comparación del resumen contra el detalle pasó. La prueba no garantiza lecturas idénticas si hay escrituras entre ambas solicitudes.
- En navegador se verificaron paginación, Caja sin recursos administrativos, cambio de sucursal, bloqueo con carrito, búsqueda, cantidad, pedidos, menú, ancho móvil y ambas pestañas de Tesorería. La matriz simulada cubrió consumidor final, monotributo, responsable inscripto, exento y notas de crédito. También se usó el simulador sin red para las reglas de emisión y recuperación.
- Para repetir, usar una base obal_qa aislada y sin otras pruebas concurrentes, OBAL_ENVIRONMENT=test y emisión real desactivada. Ejecutar node scripts/build-public.mjs y levantar server/index.mjs en localhost puerto 8787 con ese entorno. Correr qa/panel-performance.mjs con OBAL_TEST_PUBLIC=1 para servir los archivos compilados o sin esa variable para comparar dist. Usar qa/performance.mjs para las 15 lecturas por endpoint. El catálogo grande solo se genera en el navegador.
