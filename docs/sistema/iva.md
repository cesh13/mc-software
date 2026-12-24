# IVA (`modules/tax`)

Reemplaza a IVA64: libros de compras y ventas, renta retenida, archivos para Hacienda y cierre del mes. Construido el 24/12/2026
según [business-rules.md](../legacy/iva64/business-rules.md) y [anexos-f07.md](../legacy/iva64/anexos-f07.md).
El contrato con los demás módulos está en [contratos.md §5](contratos.md).

## Cómo funciona

- Una sola tabla, `tax_entries`, con un renglón por documento y libro. Los montos son siempre positivos; el tipo de documento da el signo.
- Las tasas viven en el núcleo (`TAX_RATE_SETTINGS`), con vigencia por fecha: ventas y compras las usan aunque IVA esté apagado.
  Son una propuesta hasta que el contador las confirma en Configuración; mientras tanto, el resumen y los archivos lo avisan.
- Los renglones de otros módulos se corrigen en su origen; en IVA solo se completa la clasificación.
- Consumidor final se guarda por documento. El resumen diario y el IVA del mes se calculan al leer (una vez, sobre el total del mes).
- Lo escrito o subido no admite fecha futura ni compras de más de tres meses (esto último, salvo con el permiso `tax.entry.late`).
- Anular conserva el documento y pide el tipo: el error de digitación no se informa; el anulado y el extraviado van al anexo de anulados.

## Diferencias a propósito con IVA64

| Antes | Ahora |
|---|---|
| Transferir borraba y recargaba el mes | Cada documento se registra una vez y se actualiza en su lugar |
| Repetidos solo dentro del mes | Se buscan en todos los meses, por proveedor, tipo y número, o por código de generación |
| Percepción con la tasa de retención | Cada una con su tasa y su monto mínimo |
| Archivos `.XLS` con encabezado y formato antiguo | CSV con las columnas del manual vigente, y lista de errores antes de generar |
| JSON leído buscando texto, solo tipo 03 | Lectura real de 01, 03, 05, 06, 11 y 14, uno o muchos |
| Cierre que algunas pantallas ignoraban | Toda escritura exige el mes abierto; un mes presentado no se reabre |
| Cambiar NRC sin revisar | Muestra el efecto, valida el destino y respeta los meses cerrados |

## Lo que falta

- **Importador** de `COMPRAS`, `IVAFIS`, `ivafac` y `RENTAT`: necesita la copia completa (MS-16). La base ya admite el origen `importado`.
- **F930, F910 y archivo del F14:** no se construyeron porque no se pudo confirmar su formato vigente. La renta por persona y mes ya se ve en Renta por año.
- **Anexo 4**, COA y F987: no se migran salvo que alguien los pida.
- Probar un archivo de cada anexo en el portal de Hacienda antes de usarlos.
