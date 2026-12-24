# DTE: lo que pide la norma (versión 2.0)

Resumen de la verificación del 2026-12-24 (MS-52). Fuentes, publicadas en factura.gob.sv: **[N]** Normativa de Cumplimiento 2.0
(25/05/2026), **[M]** Manual Funcional del Sistema de Transmisión 2.0, **[E]** esquemas JSON (11/08/2026). **[D]** son conteos del
sistema anterior. **Sin leer:** Manual Tecnológico (direcciones, autenticación, reintentos, URL del QR), catálogos y anexos II a V.

## Numeración

- El consecutivo va centralizado o por establecimiento. Por punto de venta o por tipo, solo con resolución de Hacienda [N 7.1.2].
- Vuelve a 1 con el primer documento de cada ejercicio [N 7.1.2]. No se repite dentro de un año calendario [M XI]; entre años sí:
  hay 1,058 números repetidos entre 2024 y 2025, todos aceptados [D].
- Formato: `DTE-<tipo>-<establecimiento><punto de venta>-<15 dígitos>`, 31 caracteres. Establecimiento `M`, `B`, `S` o `P` + 3 dígitos;
  punto de venta `P` + 3 dígitos. Hasta el 10/07/2025 los datos usan códigos numéricos: aceptar ambos al importar [D].

## Rechazo y registro

- Un rechazo se corrige en 24 horas y se reenvía con el mismo código de generación, salvo que ese código sea la causa [N 10].
- El documento en estado transitorio se registra en contabilidad y en los libros de IVA con su fecha de generación [N 9.3, 10.2].

## Invalidación

| Documento | Plazo para transmitir |
|---|---|
| 03, 04, 05, 06, 07, 08, 09, 15, Retorno, Operaciones especiales | Décimo día hábil del mes siguiente al del sello |
| 01, 11, 14 | 3 meses desde el sello |
| 01 y 11 de medicamentos perecederos | 2 años desde el sello |

- Tipos: 1 error en la información, 2 rescindir la operación, 3 otro. Con 1 o 3 se emite primero el documento que reemplaza y su código
  va en `codigoGeneracionR` (no aplica a 05, 08 ni a los eventos). Con 2 va nulo. El sistema anterior usa siempre 2 (520 de 520) [D].
- Si cambió la operación de un CCF (precio, cantidad, devolución parcial), se corrige con nota de crédito o débito.
- Fuera de plazo no hay sello y el documento sigue vigente.

## Contingencia

1. Agotados los reintentos, emitir con modelo 2, transmisión 2 y tipo de contingencia (el 5 exige motivo). Se entrega sin sello.
2. Probar la conexión al menos cada 15 minutos.
3. Al volver, enviar el evento en 24 horas (1 a 1,000 documentos) y, con su sello, los documentos en 72 horas sin cambiarlos.
4. Si dura más de 3 días seguidos, presentar antes un Informe Técnico de Contingencia.

## Formatos

- Versiones: 01 v2 · 03 v4 · 04 v4 · 05 v4 · 06 v4 · 07 v2 · 08 v2 · 09 v2 · 11 v3 · 14 v2 · 15 v2 · Invalidación v3 · Contingencia v4 ·
  Retorno v1 · Operaciones especiales v1.
- Hasta 8 decimales en las líneas y 2 en el resumen, mitad hacia arriba, tolerancia 0.01. Hasta 2,000 líneas en 01, 03, 05, 11 y 14.
- El cliente recibe el JSON del documento con `firmaElectronica` y `selloRecibido`. El correo es solo para la entrega, sin publicidad.
- La impresión de prueba advierte que no tiene valor legal.
- Factura sin receptor: permitida por debajo de 25,000.00, y está prohibido exigir el documento del cliente (aviso de Hacienda del
  05/09/2024, art. 119-G del Código Tributario, publicado en factura.gob.sv). El monto está en Configuración de facturación.
- La fecha de entrada en vigor (1/12/2026 según proveedores) no aparece en un documento oficial.

## Para importar el historial

- 87 documentos tienen `FALLO` y 77 de ellos también sello: manda el sello. 10 facturas invalidadas ante Hacienda siguen vigentes en el
  sistema: el importador las lista.
- `UNIMEDIDA` está vacía en el 99 % (usar 59) e `IVARETLIN` en 63 de 64 notas con retención (calcularlo por línea).
- 15 documentos al crédito no tienen plazo; 53 notas se refieren a documentos en papel, sin código de generación.
