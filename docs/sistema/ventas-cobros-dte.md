# Facturación, cuentas por cobrar y factura electrónica

Módulos `sales`, `accounts-receivable` y `dte`. Reemplazan la facturación de INV64, CXC64 y la solución .NET de factura electrónica.
Construidos el 24/12/2026. Van juntos a producción. Contratos: [contratos.md §4 y §6](contratos.md). Norma:
[normativa-v2.md](../legacy/dte/normativa-v2.md).

## Cómo funciona

- Grabar una venta hace todo en una transacción: número, salida de inventario, partida, cargo en cartera, documento electrónico y
  renglón en IVA. Si algo falla, no queda nada. Después se transmite, fuera de la transacción.
- Una partida por documento, con el costo incluido.
- Un documento emitido no se modifica: se anula (el inventario vuelve, el número queda) o se corrige con nota de crédito o débito.
- Las notas se hacen contra el documento original y no pueden pasar de lo que falta por devolver.
- El saldo no se guarda: es el documento menos sus aplicaciones. Un recibo puede pagar varios documentos y lo que sobra queda a favor.
- El ambiente por omisión es **simulado**: nada sale de la computadora y la copia impresa dice que no tiene validez fiscal.
- Una remesa de cobros contabiliza en la cuenta del banco. Bancos la muestra en "Movimientos sin documento" y se enlaza sin repetir la partida.
- Certificado y claves van cifrados; ninguna pantalla los devuelve.

## Diferencias a propósito con el sistema anterior

| Antes | Ahora |
|---|---|
| La nota de crédito llegaba a cartera al imprimirla | Llega al emitirla |
| Aplicar una nota la borraba y creaba otras, y perdía el resto | Se guardan aplicaciones; el resto sigue a favor |
| Modificar borraba y volvía a grabar | Anular y emitir otro |
| Anular borraba las líneas y dejaba el total en cero | Se conserva todo, con motivo |
| Partidas por rango de fechas que podían repetirse | Una por documento, al grabar |
| Datos de establecimiento fijos en el código | Establecimientos por empresa |
| El motivo del rechazo no se veía | Se muestra, con la hora límite para corregir |
| Anular no invalidaba en Hacienda | Es una sola operación, con plazo y tipo |

## Lo que falta

- Probar en el ambiente de pruebas de Hacienda con las credenciales de la empresa. Hasta hoy solo se probó con un servicio simulado.
- Comparar los esquemas empaquetados con el archivo oficial (ver `modules/dte/schemas/README.md`).
- Correo al cliente con PDF y JSON, y Evento de Retorno (devolución de factura de consumidor final).
- Importador de ventas, cartera e historial de documentos electrónicos. Necesita la copia completa.
- Crear solo el documento de Bancos al hacer la remesa, en vez de enlazarlo a mano.
- Sujeto excluido (14): lo emitirá Cuentas por pagar.
