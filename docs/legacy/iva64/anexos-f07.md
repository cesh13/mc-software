# Anexos del F-07: columnas vigentes

Fuente: *Manual de anexos F-07 v14*, edición enero de 2025 (700-DGII-MN-2021-26031, copia en iscpelsalvador.org), contrastado con el
código y los datos (solo conteos) del sistema anterior el 24/12/2026. A esa fecha una búsqueda no encontró una edición posterior del
manual, pero el portal de Hacienda no se pudo consultar: **el contador debe confirmar la edición antes de presentar el primer archivo**.
El módulo construye los archivos según este documento, no según los `.XLS` anteriores.

Reglas comunes del manual: CSV separado por `;`, **sin encabezados**, nombre de hasta 25 caracteres, fechas `DD/MM/AAAA`, montos con punto, dos decimales, sin miles, `0.00` si no hay (nunca vacío), número de anexo en la última columna. Montos **siempre positivos**, también en notas de crédito (única excepción: documentos anulados en el anexo 2). Se llena **DUI o NIT/NRC, nunca los dos**. NIT, NRC y DUI sin guiones, y el NRC sin ceros agregados.

DTE (desde noviembre 2022): resolución = número de control sin guiones; serie = sello de recepción; número = código de generación sin guiones; control interno vacío. Antes de noviembre 2022, número de control y código de generación van intercambiados.

| Anexo | Columnas en orden |
|---|---|
| 1 Ventas a contribuyentes (20) | fecha, clase, tipo, resolución, serie, número, control interno, NIT/NRC, nombre, exentas, no sujetas, gravadas, débito, terceros no domiciliados, débito de terceros, total, DUI, tipo operación renta, tipo ingreso renta, `1` |
| 2 Consumidor final (23) | fecha, clase, tipo, resolución, serie, control del, control al, documento del, documento al, máquina registradora, exentas, internas exentas no sujetas a proporcionalidad, no sujetas, gravadas **con IVA incluido**, exportación dentro de C.A., fuera de C.A., exportación de servicios, zonas francas y DPA, terceros no domiciliados, total, tipo operación renta, tipo ingreso renta, `2` |
| 3 Compras (21) | fecha, clase, tipo, número, NIT/NRC, nombre, internas exentas, internaciones exentas, importaciones exentas, internas gravadas, internaciones gravadas, importaciones gravadas de bienes, importaciones gravadas de servicios, crédito fiscal, total, DUI, tipo operación, clasificación, sector, tipo costo/gasto, `3` |
| 5 Sujetos excluidos (13) | tipo de identificación, identificación, nombre, fecha, serie, número, monto, retención IVA 13 %, tipo operación, clasificación, sector, tipo costo/gasto, `5` |
| 6 Anticipo 2 % que nos hicieron (8) | NIT, fecha, serie, número, monto sujeto, anticipo, DUI, `6` |
| 7 Retención 1 % que nos hicieron (9) | NIT, fecha, tipo (05, 06, 07), serie, número, monto, retención, DUI, `7` |
| 8 Percepción 1 % que nos hicieron (9) | NIT, fecha, tipo (03, 05, 06, 12), serie, número, monto, percepción, DUI, `8` |
| 9 Percepción 1 % que hicimos (10) | NIT, fecha, tipo (03, 05, 06), **resolución**, serie, número, monto, percepción, DUI, `9` |
| 10 Retención 1 % que hicimos (10) | NIT, fecha, tipo (05, 06, 07), resolución, serie, número, monto, retención, DUI, `10` |
| 11 Anticipo 2 % que hicimos (9) | NIT, fecha, resolución, serie, número, monto, anticipo, DUI, `11` |
| 12 Retención 13 % que hicimos (10) | NIT, fecha, tipo, **serie, resolución** (en ese orden), número, monto, retención, DUI, `12` |
| Anulados y extraviados (10) | resolución, clase, desde preimpreso, hasta preimpreso, tipo, detalle (`A` anulado, `X` extraviado, `D` DTE invalidado), serie, desde, hasta, código de generación. **Sin** columna de anexo |

Las columnas de renta del 1 y del 2 valen `0` antes de enero 2025; las cuatro últimas del 3 y del 5, `0` antes de febrero 2024. Documentos emitidos: ya no se carga, Hacienda lo deriva.

**Catálogos del manual**
- Clase: 1 imprenta o tiquetes, 2 formulario único, 3 otros (solo tipos 12 y 13, solo compras), 4 DTE.
- Tipo: 01 factura, 02 venta simplificada, 03 CCF, 04 remisión, 05 nota de crédito, 06 nota de débito, 07 retención, 08 liquidación, 09 documento contable de liquidación, 10 tiquete, 11 exportación, 12 declaración de mercancías, 13 mandamiento de ingreso, 14 sujeto excluido. El anexo 2 solo admite 01, 02, 10 y 11.
- Tipo de operación en compras: 1 gravada, 2 no gravada, 3 excluida, 4 mixta. En ventas además 12 (ya retenido en F910) y 13 (sujetos excluidos del art. 6 LISR).
- Tipo de ingreso: 1 profesiones, 2 servicios, 3 comercio, 4 industria, 5 agropecuaria, 6 dividendos, 7 exportación de bienes, 8 servicios usados en El Salvador, 9 exportación de servicios, 10 otras, 12, 13.
- Clasificación: 1 costo, 2 gasto. Sector: 1 industria, 2 comercio, 3 agropecuaria, 4 servicios.
- Costo/gasto: 1 venta, 2 administración, 3 financieros, 4 costo importado, 5 costo interno, 6 indirectos de fabricación, 7 mano de obra.
- `8` = ya informado en otro anexo; `9` en las cuatro columnas = no deducible o institución pública.
- Identificación en excluidos: 1 NIT, 2 DUI, 3 otro.

**Pregunta 32 resuelta:** las listas de la pantalla anterior están en el mismo orden, así que sus números **son** los códigos del manual. Faltan solo 4, 8 y 9. En los datos, 3,190 de 4,156 compras desde febrero 2024 tienen 0: importar como "sin clasificar" y mostrarlas en una lista de pendientes antes de generar el anexo.

**Diferencias del archivo anterior**

| Anexo | Lo que hace el sistema anterior | Qué construir |
|---|---|---|
| Todos | Escribe `.XLS` con encabezado de campos; número de control y código de generación **con guiones** (así están guardados: 31 y 36 caracteres) | CSV y quitar guiones al exportar. Conservarlos en la base |
| 1 | Con DTE pone el número interno en control interno y agrega una columna 21 con el NRC | Vacío, y solo 20 columnas. Formato por renglón, no por archivo |
| 2 | Rellena `ncontrol` vacío y luego marca **todas** las filas como clase 4 con "N/A" | Clase 1 repite el número del documento en control del/al. Clase 4: "N/A" en resolución, serie y ambos controles; código del primer y del último DTE del día |
| 2 | Las notas `A6` salen como tipo 05 | El anexo no admite 05. Ver duda 1 |
| 3 | Total = `totalc` (incluye IVA, percepción) | Total = suma de exentas y gravadas, columnas G a M, **sin** el crédito fiscal |
| 3 | `clasedoc` sale tal cual; en 2021-2024 siempre es 0 | Obligatorio: 1, 2, 3 o 4. Importaciones, clase 3 |
| 3 | Pierde sin avisar las compras cuyo NRC no está en el maestro (**162 en los datos**); con solo exentas deja el tipo como `C0` (**91 en los datos**) | Sin unión excluyente. `C0` interno → 03 siempre |
| 3 | El NRC de respaldo sale con guion | Sin guion |
| 5 | Tipo de identificación fijo 2 | Según el documento |
| 6, 10, 11, 12 | No existen | Nuevos. El dato ya está en el libro |
| 9 | 9 columnas, sin resolución | 10 columnas |
| Anulados | Existe (botón "Documentos Anulados") y la especificación no lo menciona. Lee cartera con monto 0 | Tomarlo de los documentos anulados e invalidados de ventas |

La renta de sujetos excluidos no va en el anexo 5 (pregunta 24b resuelta). El positivo en notas de crédito es correcto (24c resuelta).
