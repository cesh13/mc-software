# Bancos y Cuentas por pagar (`modules/banking`, `modules/accounts-payable`)

Reemplazan a BANCOC. Construidos el 24/12/2026 según [business-rules.md](../legacy/bancoc/business-rules.md)
(MS-32 a MS-34, MS-36 a MS-42 y MS-10). Falta MS-35 (imprimir cheques): espera los formatos reales de cada banco.
Son dos módulos: se puede activar uno solo. Contratos: [contratos.md §1, §3, §4 y §5](contratos.md).

## Cómo funciona

- **Bancos:** cada cheque, remesa, nota o transferencia contabiliza su partida al grabar. La línea del banco la pone el programa;
  la persona escribe la contrapartida, o elige los comprobantes del proveedor que está pagando.
- **Saldos:** nunca se guardan. Saldo inicial más movimientos en Bancos; total más notas menos abonos en Cuentas por pagar.
- **Conciliación:** se marca lo que el banco ya registró. Cierra solo si la diferencia es cero; el mes siguiente arranca de ahí.
- **Movimientos sin documento:** líneas que contabilidad tiene en una cuenta del banco y Bancos no. Se enlazan sin duplicar la partida.
- **Compras:** el comprobante se captura una vez. Con sus módulos activos, en el mismo grabado entra la mercadería al inventario y el
  renglón al libro de compras. Si algo falla (por ejemplo, el mes de IVA está cerrado), no se graba nada.
- **Provisión:** una partida por comprobante o por lote. Una compra con mercadería contabiliza al grabar.
- **Quedan:** agrupa comprobantes de un proveedor con la fecha de pago. No contabiliza.
- **Anular:** nada se borra. Con el mes abierto se anula la partida; con el mes cerrado se hace una partida contraria en un mes abierto.

## Activarlos en una empresa

1. Encender los módulos en Configuración, reiniciar el servicio y activarlos en la empresa.
2. Bancos: bancos, tipos de movimiento (con su tipo de partida) y cuentas, con cuenta contable, saldo inicial y su fecha.
3. Cuentas por pagar › Configuración: tipo de partida y cuentas de proveedores, IVA crédito, retenido, percibido y renta. Los tipos de comprobante
   llevan el código de Hacienda (03, 05, 06, 14): de eso depende que vayan al libro de compras.
4. Para que la compra mueva inventario: elegir el tipo de movimiento de compra en esa misma Configuración.
5. Compras pendientes de pago al empezar: capturarlas como "saldo inicial", que no contabiliza.

## Diferencias a propósito con BANCOC

| Antes | Ahora |
|---|---|
| El sentido del movimiento salía de una bandera equivocada en las transferencias | Lo da el tipo de movimiento; al importar, la línea del banco en la partida |
| Editar la partida en Contabilidad dejaba a Bancos con otro monto | La partida se corrige desde su documento |
| Un número de cheque se podía repetir en otro mes | Único por cuenta, aunque se anule |
| Saldos guardados que no cuadraban | Calculados, con reporte contra la cuenta contable |
| Generar provisión podía contabilizar dos veces un comprobante | Un comprobante solo está en una partida viva |
| Antigüedad con el saldo de hoy | Saldo a la fecha de corte, con rangos configurables |
| Cancelación manual sin partida ni mes cerrado | Con motivo, contrapartida opcional y respetando los cierres |
| Eliminar borraba | Se anula, con motivo y bitácora |
| Reporte que omitía las notas | Estado de cuenta con compras, notas y abonos |

## Decisiones provisionales

Son la propuesta de [PREGUNTAS.md](../legacy/PREGUNTAS.md) o la conducta del sistema anterior, hasta que el contador responda.

| Tema | Quedó así | Referencia |
|---|---|---|
| Impuesto a operaciones financieras (LIOF) | Tasa, monto mínimo y tipos configurables | P22 |
| Provisión | Por lote; se puede cambiar a una por comprobante | P6 |
| Vencimiento | Recibido más los días de crédito, pasado al viernes; el viernes se puede apagar | BANCOC §10.3 |
| Retención y percepción | Tasas y mínimos de la configuración de IVA | P4, P5 |
| Antigüedad | Desde el vencimiento; rangos 30, 60, 90 y 120 | P28 |
| Compras con mercadería | Se capturan en Cuentas por pagar; Inventario conserva su entrada por compra para quien no use este módulo | D2 |

## Lo que falta

- Imprimir cheques y quedan con formatos reales (MS-35).
- Devolver mercadería al inventario desde una nota de crédito: hoy la nota solo ajusta la deuda.
- Leer el estado de cuenta del banco desde un archivo.
- Anticipos a proveedores: hoy se registran como cheque con contrapartida manual y se aplican con un abono sin Bancos.
- Borradores: un documento se graba completo o no se graba.

## Migración desde BANCOC

Código en `tools/legacy-import/src/banking/`. Corre después de Contabilidad y de Clientes y proveedores, con los módulos encendidos, desde
Administración › Migración o con `pnpm --filter @accounting/api legacy:import-banking`. **No crea partidas:** enlaza las que ya vinieron de CONTAC.

- **De quién es cada partida.** Pasa a Bancos o a Cuentas por pagar (y se anula desde ahí) solo si su documento es el único que la usa y los montos
  coinciden al centavo. Las compartidas o distintas quedan enlazadas y se siguen corrigiendo en Contabilidad.
- **Números** vacíos quedan `S/N-1`; repetidos llevan `/2`, `/3`.
- **Abonos** cuyo cheque no aparece quedan como abono sin Bancos, con el motivo.
- **Configuración** vacía de Cuentas por pagar se llena con las cuentas más usadas en las provisiones; hay que confirmarla.
- **Cuadre.** Cada cuenta bancaria contra su cuenta contable, con lo que explica la diferencia; cada comprobante contra su saldo anterior; cada proveedor
  contra su cuenta, si es solo suya. Los saldos guardados de las cuentas bancarias no se usan: ya se sabe que están mal.
- **Repetir.** *Reemplazar* borra lo importado y lo vuelve a cargar; se niega si ya hay trabajo hecho aquí. Reimportar Contabilidad
  quita también lo importado de Bancos y Cuentas por pagar, y avisa que hay que volver a traerlo.

### Prueba con la copia real (24/12/2026)

En una base desechable, con la copia anterior solo leída. Tarda menos de un segundo después de Contabilidad y Terceros.

- **Entró:** 2,690 de 2,691 movimientos (el otro está vacío), 204 de 204 comprobantes, 6 de 8 notas (2 son de proveedores que no existen),
  161 de 162 abonos. El sentido y el monto coinciden con la línea de la partida en todos los movimientos enlazados a una línea.
- **Las tres cuentas bancarias no cuadran con Contabilidad**, y la diferencia queda explicada al centavo. Lo principal: 1,066 líneas del
  banco sin movimiento. Las remesas con varios depósitos guardaron en Bancos solo uno (524 líneas en 215 partidas), y 314 partidas
  (441 líneas) se hicieron directo en Contabilidad. Cuadran cuando se decida cómo traer esas líneas.
- **193 de 204 comprobantes tienen el mismo saldo.** En 7 de los otros 11 el saldo anterior es mayor que el total: vale el calculado.
- **28 proveedores** no cuadran con su cuenta contable; lo revisa el contador.
- **Corregido:** compras tomadas por notas (`PROVISIO.ORIGEN` vale 0 en las dos), montos iguales a la suma de varias líneas marcados como
  distintos, la cuenta de un solo proveedor propuesta como cuenta general, y *Reemplazar* con todos los módulos ya importados.
