# Inventario: piloto de existencias

Fecha: 26/11/2026. Primer corte del módulo `inventory` para el cliente piloto, **sin facturación**:
el cliente sigue facturando en su sistema actual y aquí se registran entradas, salidas, ajustes y
transferencias. Este documento lleva tres listas que se actualizan mientras dure el piloto:
**diferencias con el sistema anterior (INV64)**, **decisiones provisionales** que hay que confirmar y
**pendientes**.

Referencias: [modulos-y-orden.md](modulos-y-orden.md) §1.3 y §2, [contratos.md](contratos.md) §3,
[inv64/README.md](../legacy/inv64/README.md), [inv64/open-questions.md](../legacy/inv64/open-questions.md).

## 1. Qué incluye

| Área | Qué hay | Pantalla |
|---|---|---|
| Catálogos | Bodegas, grupos (con cuentas de inventario y costo), tipos de movimiento (entrada, salida, transferencia; clase y contrapartida) | Inventario › Bodegas, Grupos, Tipos de movimiento |
| Productos | Código, descripción, grupo, unidad, código de barras, mínimo y máximo, lote sí/no, servicio sí/no, cuentas propias opcionales | Inventario › Productos |
| Movimientos | Documento con rejilla de líneas, que muestra la existencia en la bodega (o la del lote escrito); se aplica al grabar (existencia, costo y partida en una sola transacción); anulación con motivo | Inventario › Movimientos |
| Proveedores | Pantalla Terceros › Clientes y proveedores; en las entradas de clase compra se elige el proveedor (opcional) y se ve en el documento y en la lista | Terceros › Clientes y proveedores |
| Toma física | Conteo por bodega, fecha y grupo; lista imprimible (con o sin existencia); al aprobar, una entrada por sobrantes y una salida por faltantes con su partida. Lo que no se cuenta no se ajusta | Inventario › Toma física |
| Costo | Promedio móvil por producto (todas las bodegas), congelado en cada salida | — |
| Contabilidad | Una partida por documento, origen `inventario`, con el tipo de partida que se elija | Inventario › Configuración |
| Cierre | Cierre y reapertura del mes de inventario (con motivo y bitácora) | Inventario › Cierre de mes |
| Carga inicial | Productos e inventario inicial pegando filas desde Excel; revisión previa; todo o nada | Inventario › Importar |
| Reportes | Existencias a una fecha (por bodega y lote, con aviso bajo el mínimo), kárdex por producto, valorización por producto y por cuenta, con el saldo contable de cada cuenta y su diferencia | Reportes de inventario |
| Reportes de período y avisos | Kárdex resumido con resumen por tipo (`kardex3`, `inrmovi1`), advertencias de existencia: mínimo, máximo, cero, negativa y sin salidas (`inrexis1`), vencimientos por lote (`inrvence`). Mínimo y máximo se comparan contra la suma de todas las bodegas, como antes. Con impresión, PDF y Excel | Inventario › Reportes |
| Migración desde INV64 | Catálogos y todo el kárdex con su costo ya fijado, meses cerrados y reporte de diferencias contra los saldos guardados. Los documentos importados se consultan pero no se anulan (se corrigen con un ajuste) | Administración › Migración, o `pnpm --filter @accounting/api legacy:import-inventory` |
| Permisos | 18 permisos `inv.*`; **ver costos** (`inv.cost.view`) no viene en ningún paquete: solo el propietario o quien lo reciba | Usuarios |

### Cómo se activa para una empresa

1. Configuración › Módulos: **Activar** Inventario y reiniciar el servicio del servidor.
2. Configuración › Módulos de la empresa: **Activar** Inventario para la empresa del cliente.
3. Contabilidad › Tipos de partida: crear uno para inventario (p. ej. `IN`).
4. Inventario › Configuración: elegir ese tipo de partida (o desactivar la contabilización mientras se prueba).
5. Crear bodegas, grupos con sus cuentas y los tipos de movimiento. Sugeridos: `II` inventario inicial
   (entrada, contrapartida: cuenta de capital o de apertura), `EC` compra (entrada, contrapartida: proveedores),
   `SV` salida por venta (salida, sin contrapartida: usa la cuenta de costo del grupo), `SA` ajuste por faltante
   (salida, contrapartida: gasto), `EA` ajuste por sobrante (entrada, contrapartida: ingreso), `TR` transferencia.
6. Importar productos y el inventario inicial a la fecha de corte.
7. Para la toma física: Inventario › Configuración, elegir los tipos de movimiento de sobrantes (`EA`) y faltantes (`SA`).

## 2. Diferencias con INV64

| Tema | INV64 | Nuevo | Por qué |
|---|---|---|---|
| Existencia guardada | `ARTICULO.BODEGA1..15`, `EXIST_ACT`, `MESES`, `BODMES`, `SALDOLO` que el "posteo" reconstruye | No se guarda: siempre es la suma de los movimientos | Hoy las cifras guardadas no cuadran con los movimientos (INV 37, P12) |
| Costo de las salidas | Promedio que el posteo y el cierre vuelven a calcular; el costo de una venta puede cambiar después | Promedio vigente al grabar, **congelado** en el movimiento; no hay re-valuación | P10, INV 27 y 31 |
| Salida de toda la existencia | Puede dejar centavos de valor con existencia cero | Se lleva todo el valor restante | Cuadre exacto con la cuenta contable |
| Bodegas | Máximo 15 columnas; el total solo suma 1–10 | Sin límite | INV 38 |
| Conceptos | Códigos repetidos (`SV`, `ED`, `EC`, `II`) y clave compartida | Código único por empresa; la dirección no se puede cambiar | INV 33, 35 |
| Transferencias | Dos movimientos con conceptos de salida | Tipo propio; salida y entrada al mismo costo; no generan partida | INV 34 |
| Número de documento | Se digita | Correlativo automático por tipo de movimiento | INV 24 |
| Modificar un documento | Se edita encima | Se anula (movimientos inversos al mismo costo) y se graba otro | Rastro completo |
| Anular en mes cerrado | Se reabre el mes sin rastro | El reverso y la partida quedan con fecha de hoy; el mes cerrado no cambia | P7, INV 32 |
| Existencias negativas | Permitidas con advertencia (32 productos pasaron por negativo) | Bloqueadas; se permiten por empresa o, caso por caso, con el permiso `inv.stock.negative` | P11, INV 29 |
| Contabilización | Tres procesos por rango de fechas que pueden duplicar u omitir | Una partida por documento al grabar, enlazada al documento | P1, INV 44, 45 |
| Productos sin cuenta | La partida omite la línea en silencio | No deja grabar y dice qué producto y qué cuenta falta | INV 46 |
| Cuentas | Tres por producto (`CTA`, `CTAVENTA`, `CTACOSTO`) | Inventario y costo por grupo, con excepción por producto; la contrapartida va en el tipo de movimiento | Menos captura; la cuenta de ventas será de `sales` |
| Lotes | Lote en casi todos los productos y saldo por lote en tablas aparte | Lote y vencimiento solo si el producto lo maneja; existencia por lote calculada | INV 37 |
| Cambiar código de producto | Utilería que reescribe 6 tablas | Se cambia en la ficha; los movimientos usan un id estable | INV 40 |
| Toma física | Compara, pero no genera el ajuste | Al aprobar crea los documentos de ajuste con la fecha del conteo; los sobrantes entran al costo promedio vigente | INV 36 |
| Permisos | Por pantalla, leídos al iniciar sesión | Por acción; costos visibles solo con permiso | P9, INV 49 |

## 3. Decisiones provisionales (confirmar con el cliente o su contador)

| # | Decisión tomada para el piloto | A confirmar | Referencia |
|---|---|---|---|
| D1 | Costo promedio por producto para todas las bodegas | Que el contador lo acepte | P10, INV 27 |
| D2 | Las compras se registran en inventario con su contrapartida (proveedores) | Hecho (MS-10): con Cuentas por pagar activo, la compra se captura allí e ingresa la mercadería. Falta decidir si se bloquea la entrada por compra en Inventario, para no registrarla dos veces | P23, INV 41; modulos-y-orden §1.3 |
| D3 | Las salidas por venta se registran a mano (o importadas) porque la facturación sigue en el sistema del cliente | Cada cuánto las registra el cliente (diario, semanal) y si se importan desde su sistema | P1 |
| D4 | El IVA no entra al costo | Que el cliente sea contribuyente y no tenga importaciones | INV 43 |
| D5 | Salidas sin existencia: bloqueadas | Si el cliente necesita vender antes de registrar la compra | P11 |
| D6 | Una unidad de medida por producto | Si compra en una unidad y vende en otra | — |
| D7 | Ver costos solo con permiso | Quién del cliente debe verlos | P9 |
| D8 | En la toma física, los sobrantes entran al costo promedio y las líneas sin contar no se ajustan | Que el contador lo acepte | INV 36 |

## 4. Pendientes y cambios para fases siguientes

- **Datos del cliente:** rubro, cantidad de productos y bodegas, si usa lotes, qué sistema usa hoy y cómo
  exportar sus productos y existencias.
- **Importador desde INV64:** construido y probado contra la copia real (§5). Falta el botón *Aplicar* de la pantalla de
  Migración (MS-23); mientras tanto la carga definitiva es por línea de comandos.
- **Cuadre con fechas pasadas:** si se anula un documento cuyo mes de inventario está cerrado pero el mes contable
  sigue abierto, el inventario se reversa hoy y la partida se anula en su mes; la valorización a una fecha
  intermedia muestra esa diferencia. Conviene cerrar los dos meses juntos.
- **Contrato `stock`** para `sales`, compras y producción (contratos.md §3): ya lo usan las compras de
  Cuentas por pagar; faltan ventas y producción.
- **Varias unidades de medida**, listas de precio, órdenes de compra, importaciones (retaceo): fuera del piloto.
- **Residuo de valor:** si se anula una entrada cuyo producto ya tuvo salidas a otro promedio, puede quedar un
  valor con existencia cero. Se ve en la valorización; corregir con un ajuste. Revisar si conviene un ajuste
  automático.

## 5. Migración desde INV64

Código en `tools/legacy-import/src/inventory/`. Orden: Contabilidad, Clientes y proveedores, Inventario (para enlazar
cuentas y proveedores). No crea partidas: ya están en CONTAC. Se puede repetir: agrega solo los documentos nuevos;
con *Reemplazar* borra lo importado antes (no los catálogos) y lo vuelve a cargar. Se niega si la empresa ya tiene un
inventario inicial capturado aquí, porque la historia duplicaría las existencias.

### Correspondencia de conceptos

La tabla vive en `concepts.ts`. INV64 busca siempre la primera fila de un código, así que esa da el nombre y la clase.

| INV64 | Movimientos en la copia | Tipo nuevo | Clase | Estado |
|---|---|---|---|---|
| `II` (dos filas: INV.INICIAL / INICIAL) | 514 | `II` entrada | Inventario inicial | Confirmar que ambas significan lo mismo (MS-5) |
| `EC` (ENT. POR COMPRA / ENTRA X CAMBIO, con clave) | 1,104 | `EC` entrada | Compra | **Por confirmar** cuántas son cambios y no compras (MS-5) |
| `CO` | 4,528 | `CO` entrada | Compra | — |
| `SV` (dos filas VENTAS) | 159,376 | `SV` salida | Venta | Confirmar (MS-5) |
| `ED` (DEVOL./NC / DEVOLUCION) | 2,440 | `ED` entrada | Otro | Confirmar (MS-5) |
| `AI`, `EA` | 386 y 724 | `AI`, `EA` entrada | Ajuste | — |
| `SA` | 868 | `SA` salida | Ajuste | — |
| `SC`, `PD`, `NA` | 102, 575 y 1 | igual código | Otro | — |
| `$M` | 3,756 | `MM` salida | Otro | El código nuevo no admite `$` |
| Transferencias, con cualquier concepto | 86 pares | `TR` transferencia | Transferencia | INV 34 |
| Concepto usado al revés (`AI` de salida, `SA` de entrada) | 1 y 1 | `AIS`, `SAE` | Otro/Ajuste | — |
| `DE` (no está en el catálogo) | 1 | `DE` entrada | Otro | Decidir a cuál corresponde |

### Resultado con la copia real (24/12/2026)

645 productos, 60,370 documentos y 174,549 movimientos en unos 17 segundos. Contra las cifras guardadas:
**21 productos** con otra existencia (los mismos de data-model §3.3), **15** con otro costo promedio y 74 sin existencia
que conservan un valor (69 de ellos, menos de 1.00). No se corrigen: aparecen como hallazgos en la pantalla de Migración.
Los números repetidos del sistema anterior (1,120) llevan `/2`, `/3`…; los documentos nuevos empiezan en `000001` y
saltan los números ya usados.
