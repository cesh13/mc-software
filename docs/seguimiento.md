# Seguimiento del proyecto

Este archivo guarda **solo el estado que no está escrito en otro documento**. Todo lo demás (pasos de la fase 0,
módulos, preguntas, lo que falta conseguir, documentos y versiones) se lee de los documentos del repositorio.

Para ver el tablero: `pnpm tracker` y abrir [seguimiento.html](seguimiento.html).

Reglas:

- Una pregunta se da por respondida cuando su línea en `open-questions.md` lleva ✅ o dice "decidido", "decidida",
  "resuelta" o "respondida". Para las que viven en una tabla (P1–P30, M1–M3) o para corregir lo que se detecta, use
  la tabla **Respuestas**.
- Estados válidos. Preguntas: `abierta`, `parcial`, `respondida`. Módulos y tareas: `pendiente`, `en curso`, `hecho`,
  `bloqueado`, `retirado`. Por conseguir: `por conseguir`, `pedido`, `conseguido`.
- La columna **Pregunta** usa el número de PREGUNTAS.md (`P3`, `M1`) o `<MÓDULO> <n>` como en la columna Fuente
  (`INV 44`, `PLAN 3.1`, `CONTAC 7`).

## Respuestas

| Pregunta | Estado | Fecha | Nota |
|---|---|---|---|
| P3 | parcial | 2026-11-12 | El programa es `factura-electronica-mc` (ver dte/). Falta confirmar desde qué fecha cada cliente está en producción. |

## Módulos

Sobrescribe el estado que se deduce de `modulos-y-orden.md` ("(hecho)") y de `fase-0.md`.

| Módulo | Estado | Nota |
|---|---|---|
| parties | hecho | Fase 0, paso 9. Pantalla Terceros › Clientes y proveedores (MS-2). |
| reports | retirado | Deja de ser un módulo (modulos-y-orden §1.4). |
| tax | en curso | Libros, renta retenida, archivos del F07, cierre y pantallas construidos (24/12/2026). Faltan el importador, F930/F910 y la confirmación del contador. Ver sistema/iva.md. |
| inventory | en curso | Piloto de existencias sin facturación (26/11/2026). Ver sistema/inventario-piloto.md. |
| banking | en curso | Construido con importador (MS-32 a 34, 36 a 38). Falta imprimir cheques (MS-35, espera formatos) y probar el importador con la copia real. Ver sistema/bancos-cxp.md. |
| accounts-payable | en curso | Construido con importador (MS-39 a 42) y compra con mercadería en un solo paso (MS-10). Falta probar el importador con la copia real. Ver sistema/bancos-cxp.md. |
| fixed-assets | en curso | Activos, depreciación, reportes e importador (MS-44, 45, 47, 48). Faltan bajas y ventas (MS-46, P25) y una copia más nueva de los datos. Ver sistema/activo-fijo.md. |
| payroll | en curso | Construido con valores de ley sin confirmar (MS-54). Falta importador y confirmar con el contador. Ver sistema/planilla.md. |
| sales | en curso | Facturación construida (MS-51, 24/12/2026). Falta importador. Sale junto con CxC y DTE. Ver sistema/ventas-cobros-dte.md. |
| accounts-receivable | en curso | Cuentas por cobrar construido (MS-50, 24/12/2026). Falta importador. |
| dte | en curso | Factura electrónica construida contra un Hacienda simulado (MS-52). Falta certificar en el ambiente de pruebas, correo y PDF. |

## Por conseguir

La columna **Ítem** es un texto que aparece en el punto de PREGUNTAS.md §2.

| Ítem | Estado | Fecha | Nota |
|---|---|---|---|
| programa externo de factura electrónica | conseguido | 2026-11-12 | Es `factura-electronica-mc`, documentado en docs/legacy/dte/. |

## Tareas

Tareas que no salen de ningún otro documento.

| Tarea | Estado | Módulo | Nota |
|---|---|---|---|
| Revisar P1–P30 con el contador | pendiente | | Una sola ronda; "de acuerdo" es una respuesta válida. |
| Confirmar decisiones D1–D8 del piloto de inventario con el cliente | pendiente | inventory | sistema/inventario-piloto.md §3. |
